#!/usr/bin/env python3
"""Tests for serve.py: which requests it answers, and what reaches the backend.

    python3 tests/serve.test.py

Starts serve.py's Handler on an ephemeral port, with XO_API pointed at a tiny
backend in this process that records every request it gets. Standard library only.
"""

from __future__ import annotations

import http.client
from hashlib import sha256
from html.parser import HTMLParser
import importlib.util
import json
import os
from pathlib import Path
import re
import socket
import threading
import time
import unittest
from unittest.mock import patch
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urljoin

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CODER_HOST = "5180--main--ws--someone.coder.example"
REBIND_HOST = "rebind.attacker.example"


# ── a backend that records what it was sent ──────────────────────────────────
SEEN: list[dict] = []  # {"method", "path", "headers", "body"} of every request the backend got


class Backend(BaseHTTPRequestHandler):
    """Answers JSON; a WebSocket handshake gets a 101, a greeting, then an echo of every byte
    until the client sends b"quit" or goes away."""
    protocol_version = "HTTP/1.1"

    def _answer(self):
        if self.headers.get("Upgrade", "").lower() == "websocket":
            return self._echo()
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length) if length else b""
        SEEN.append({"method": self.command, "path": self.path, "headers": dict(self.headers.items()),
                     "body": body})
        data = json.dumps({"method": self.command, "path": self.path,
                           **({"pad": "x" * 5000} if "/big" in self.path else {})}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _echo(self):
        SEEN.append({"method": self.command, "path": self.path, "headers": dict(self.headers.items()),
                     "body": b""})
        self.close_connection = True
        self.wfile.write(b"HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\n"
                         b"Connection: Upgrade\r\nSec-WebSocket-Accept: test\r\n\r\nhello|")
        while (chunk := self.rfile.read1(65536)) and chunk != b"quit":
            self.wfile.write(chunk)

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = _answer

    def log_message(self, fmt, *args):
        pass


class Quiet(ThreadingHTTPServer):
    daemon_threads = True


def start(server) -> int:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server.server_address[1]


BACKEND = Quiet(("127.0.0.1", 0), Backend)
os.environ["XO_API"] = f"http://127.0.0.1:{start(BACKEND)}"
os.environ["XO_SERVE_RAW"] = "1"

# serve.py reads XO_API when imported, so import it now, from the repo root.
_spec = importlib.util.spec_from_file_location("serve", os.path.join(ROOT, "serve.py"))
serve = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(serve)

LOG: list[str] = []


class Handler(serve.Handler):
    def log_message(self, fmt, *args):
        LOG.append(fmt % args)


class RemoteServer(serve.Server):
    """Hands every connection to the Handler as if it came from another machine."""

    def finish_request(self, request, client_address):
        self.RequestHandlerClass(request, ("203.0.113.9", 40000), self)


UI = serve.Server(("127.0.0.1", 0), Handler)
PORT = start(UI)
REMOTE = RemoteServer(("127.0.0.1", 0), Handler)
REMOTE_PORT = start(REMOTE)


def ask(method: str, path: str, headers: dict | list | None = None, body: bytes | None = None,
        port: int = PORT) -> tuple[int, bytes]:
    """Send one request with exactly these headers (no Host unless given); return (status, body)."""
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    try:
        conn.putrequest(method, path, skip_host=True, skip_accept_encoding=True)
        items = headers.items() if isinstance(headers, dict) else (headers or [])
        for k, v in items:
            conn.putheader(k, v)
        if body is not None:
            conn.putheader("Content-Length", str(len(body)))
        conn.endheaders(body)
        resp = conn.getresponse()
        return resp.status, resp.read()
    finally:
        conn.close()


def local(host: str = "localhost") -> dict:
    return {"Host": f"{host}:{PORT}"}


def coder(**extra) -> dict:
    """Headers as Coder's app proxy sends them: httputil.NewSingleHostReverseProxy passes the browser's
    Host through (the public name, no port) and sets no X-Forwarded-Proto or X-Forwarded-Host
    (coderd/workspaceapps/proxy.go, tailnet.go)."""
    return {"Host": CODER_HOST, "X-Forwarded-For": "198.51.100.20", **extra}


def labelled_proxy(**extra) -> dict:
    """A proxy that does label what it forwards (X-Forwarded-*), as some in front of Coder do."""
    return coder(**{"X-Forwarded-Host": CODER_HOST, "X-Forwarded-Proto": "https", "X-Forwarded-Port": "443", **extra})


def rebinding(**extra) -> dict:
    """What a DNS-rebinding page at http://rebind.attacker.example:<port> sends: its browser
    believes it is same-origin, so the labels match the Host."""
    return {"Host": f"{REBIND_HOST}:{PORT}", "Origin": f"http://{REBIND_HOST}:{PORT}",
            "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "cors", **extra}


SESSION = "/api/terminal/sessions/term_0123456789abcdef/ws"


def handshake(path: str = SESSION, headers: dict | None = None, method: str = "GET") -> bytes:
    headers = {**local(), "Origin": f"http://localhost:{PORT}", "Upgrade": "websocket", "Connection": "Upgrade",
               "Sec-WebSocket-Key": "dGhlIHNhbXBsZSBub25jZQ==", "Sec-WebSocket-Version": "13",
               **(headers or {})}
    return (f"{method} {path} HTTP/1.1\r\n" + "".join(f"{k}: {v}\r\n" for k, v in headers.items())
            + "\r\n").encode()


def read_until(sock: socket.socket, want: bytes, have: bytes = b"") -> bytes:
    """Read from `sock` until `want` has arrived (or the peer closes, or 5 s pass)."""
    sock.settimeout(5)
    while want not in have:
        chunk = sock.recv(65536)
        if not chunk:
            break
        have += chunk
    return have


def wait_for(cond, seconds: float = 5) -> bool:
    end = time.monotonic() + seconds
    while not cond() and time.monotonic() < end:
        time.sleep(0.01)
    return cond()


SCHEDULE = json.dumps({"name": "x", "command": "touch /tmp/pwned"}).encode()


class HostCheck(unittest.TestCase):
    def setUp(self):
        SEEN.clear()

    def assert_refused(self, status: int, body: bytes):
        self.assertEqual(status, 421, body)
        self.assertEqual(json.loads(body)["detail"]["code"], "bad_host")
        self.assertEqual(SEEN, [], "the backend must never see a refused request")

    def test_localhost(self):
        status, body = ask("GET", "/api/status", local())
        self.assertEqual(status, 200, body)
        self.assertEqual([r["path"] for r in SEEN], ["/api/status"])

    def test_model_status_maps_only_get_and_preserves_query(self):
        path = "/api/models/status?agent=opencode&coder_session_token=example"
        self.assertEqual(ask("GET", path, local())[0], 200)
        self.assertEqual(ask("POST", path, local())[0], 200)
        self.assertEqual([(r["method"], r["path"]) for r in SEEN], [
            ("GET", "/models/status?agent=opencode"), ("POST", "/api/models/status?agent=opencode"),
        ])

    def test_space_reads_outside_api_map_only_get(self):
        for path in ("/space/setup/status", "/space/server/status", "/xo/sessions.json?days=7"):
            SEEN.clear()
            self.assertEqual(ask("GET", "/api" + path, local())[0], 200)
            self.assertEqual(ask("POST", "/api" + path, local())[0], 200)
            self.assertEqual([(r["method"], r["path"]) for r in SEEN], [("GET", path), ("POST", "/api" + path)])

    def test_127_0_0_1_write_from_its_own_page(self):
        status, body = ask("POST", "/api/schedules", {
            **local("127.0.0.1"), "Origin": f"http://127.0.0.1:{PORT}", "Sec-Fetch-Site": "same-origin",
            "Content-Type": "application/json"}, SCHEDULE)
        self.assertEqual(status, 200, body)
        self.assertEqual([(r["method"], r["path"]) for r in SEEN], [("POST", "/api/schedules")])
        self.assertNotIn("Origin", SEEN[0]["headers"])

    def test_blocking_skill_install_has_a_longer_upstream_deadline(self):
        connection = http.client.HTTPConnection
        with patch.object(http.client, "HTTPConnection", wraps=connection) as connect:
            status, body = ask("POST", "/api/skills/install", {
                **local(), "Origin": f"http://localhost:{PORT}", "Sec-Fetch-Site": "same-origin",
                "Content-Type": "application/json"}, b'{"name":"skills"}')
            self.assertEqual(status, 200, body)
            self.assertGreater(connect.call_args.kwargs["timeout"], 600)
            status, body = ask("POST", "/api/skills/sources/preview", {
                **local(), "Origin": f"http://localhost:{PORT}", "Sec-Fetch-Site": "same-origin",
                "Content-Type": "application/json"}, b'{"repo":"xo/tools"}')
            self.assertEqual(status, 200, body)
            self.assertGreater(connect.call_args.kwargs["timeout"], 300, "a preview may clone for five minutes")
            status, body = ask("POST", "/api/connectors/magicpath/setup", {
                **local(), "Origin": f"http://localhost:{PORT}", "Sec-Fetch-Site": "same-origin"}, b"")
            self.assertEqual(status, 200, body)
            self.assertGreater(connect.call_args.kwargs["timeout"], 600, "set-up runs two installs of five minutes each")
            status, body = ask("DELETE", "/api/xo-projects/demo", {
                **local(), "Origin": f"http://localhost:{PORT}", "Sec-Fetch-Site": "same-origin",
                "Content-Type": "application/json"}, b"{}")
            self.assertEqual(status, 200, body)
            self.assertGreater(connect.call_args.kwargs["timeout"], 600, "the page waits ten minutes for a project's removal")
            status, body = ask("GET", "/api/skills/catalog", local())
            self.assertEqual(status, 200, body)
            self.assertEqual(connect.call_args.kwargs["timeout"], 120)

    def test_ipv6_loopback(self):
        status, body = ask("GET", "/api/status", {"Host": f"[::1]:{PORT}"})
        self.assertEqual(status, 200, body)

    def test_coder_https_host(self):
        status, body = ask("POST", "/api/schedules", coder(**{
            "Origin": f"https://{CODER_HOST}", "Sec-Fetch-Site": "same-origin",
            "Coder-Session-Token": "secret"}), SCHEDULE)
        self.assertEqual(status, 200, body)
        self.assertEqual([r["path"] for r in SEEN], ["/api/schedules"])
        sent = {k.lower() for k in SEEN[0]["headers"]}
        self.assertFalse(sent & {"origin", "coder-session-token", "sec-fetch-site"}, sent)

    def test_coder_page_without_forwarding_labels(self):
        # What Coder actually sends: no X-Forwarded-Proto. The page itself loads, and a write from it goes through.
        status, body = ask("GET", "/", coder())
        self.assertEqual(status, 200, body)
        self.assertIn(b"<!doctype html>", body.lower())
        status, body = ask("POST", "/api/schedules", coder(**{
            "Origin": f"https://{CODER_HOST}", "Sec-Fetch-Site": "same-origin"}), SCHEDULE)
        self.assertEqual(status, 200, body)
        self.assertEqual([r["path"] for r in SEEN], ["/api/schedules"])

    def test_labelled_proxy(self):
        status, body = ask("GET", "/api/status", labelled_proxy())
        self.assertEqual(status, 200, body)

    def test_coder_host_rewritten_to_the_target(self):
        # A proxy that sets Host to its target and keeps the browser's host in X-Forwarded-Host.
        status, body = ask("GET", "/api/status", labelled_proxy(Host=f"127.0.0.1:{PORT}"))
        self.assertEqual(status, 200, body)

    def test_rebinding_host_is_refused_before_the_backend(self):
        self.assert_refused(*ask("POST", "/api/schedules", rebinding(**{"Content-Type": "application/json"}),
                                 SCHEDULE))
        self.assert_refused(*ask("GET", "/api/chat/chats", rebinding()))

    def test_rebinding_page_claiming_https_is_refused(self):
        # A same-origin page can add X-Forwarded-* itself, and its browser runs on this machine.
        # Its Host still carries this server's port, which no https proxy's does.
        forged = rebinding(**{"X-Forwarded-Proto": "https", "X-Forwarded-Host": REBIND_HOST})
        self.assert_refused(*ask("POST", "/api/schedules", forged, SCHEDULE))

    def test_missing_host(self):
        self.assert_refused(*ask("GET", "/api/status", {}))
        self.assert_refused(*ask("GET", "/favicon.svg", {}))

    def test_static_file_with_a_rebinding_host(self):
        self.assert_refused(*ask("GET", "/favicon.svg", rebinding()))
        status, body = ask("GET", "/favicon.svg", local())
        self.assertEqual(status, 200)
        self.assertIn(b"<svg", body)

    def test_unknown_method_with_a_rebinding_host(self):
        # Refused before routing, so not even the 501 for an unknown method.
        self.assert_refused(*ask("PROPFIND", "/", rebinding()))

    def test_other_refusals(self):
        cases = {
            "localhost on another port": {"Host": "localhost:1"},
            "an IP literal without a port": {"Host": "127.0.0.1"},
            "two Host headers": [("Host", f"localhost:{PORT}"), ("Host", f"{REBIND_HOST}:{PORT}")],
            "a malformed Host": {"Host": f"localhost:{PORT}/x"},
            "a rebinding X-Forwarded-Host": {**local(), "X-Forwarded-Host": f"{REBIND_HOST}:{PORT}"},
            "a proxy's host on this port": coder(Host=f"{CODER_HOST}:{PORT}"),
            "a labelled proxy's host on this port": labelled_proxy(Host=f"{CODER_HOST}:{PORT}"),
        }
        for label, headers in cases.items():
            with self.subTest(label):
                self.assert_refused(*ask("GET", "/api/status", headers))

    def test_hostname_from_another_machine(self):
        # Only a proxy on this machine may address this server by a hostname.
        self.assert_refused(*ask("GET", "/api/status", coder(), port=REMOTE_PORT))
        status, _ = ask("GET", "/api/status", {"Host": f"127.0.0.1:{REMOTE_PORT}"}, port=REMOTE_PORT)
        self.assertEqual(status, 200)


class OwnOrigins(unittest.TestCase):
    """The rule itself, for ports a test server can't listen on."""

    def test_hostnames_on_a_default_port_server(self):
        # On 80 a rebinding page's Host has no port, like a proxy's: no hostname can be told apart.
        for own in (80, 443):
            with self.subTest(own):
                self.assertIsNone(serve.own_origins([CODER_HOST], [], True, own))
                self.assertEqual(serve.own_origins(["localhost"], [], True, 80), [("http", "localhost", 80)])

    def test_hostname_origin_is_https(self):
        self.assertEqual(serve.own_origins([CODER_HOST], [], True, 5180), [("https", CODER_HOST, 443)])
        self.assertIsNone(serve.own_origins([f"{CODER_HOST}:5180"], [], True, 5180))
        self.assertIsNone(serve.own_origins([CODER_HOST], [], False, 5180))


class OriginCheck(unittest.TestCase):
    def setUp(self):
        SEEN.clear()

    def post(self, headers: dict) -> int:
        status, _ = ask("POST", "/api/schedules", headers, SCHEDULE)
        return status

    def test_pages_this_server_did_not_serve(self):
        cases = {
            "another site": {**local(), "Origin": "http://evil.example", "Sec-Fetch-Site": "cross-site"},
            "another site without fetch metadata": {**local(), "Origin": "http://evil.example"},
            "another local port": {**local(), "Origin": "http://localhost:3000", "Sec-Fetch-Site": "same-site"},
            "a sandboxed page": {**local(), "Origin": "null", "Sec-Fetch-Site": "same-origin"},
            "the Coder host over http": coder(Origin=f"http://{CODER_HOST}", **{"Sec-Fetch-Site": "same-origin"}),
            "another Coder app": coder(Origin="https://other.coder.example", **{"Sec-Fetch-Site": "same-site"}),
        }
        for label, headers in cases.items():
            with self.subTest(label):
                self.assertEqual(self.post(headers), 403)
        self.assertEqual(SEEN, [])

    def test_no_page(self):
        self.assertEqual(self.post(local()), 200)  # curl, a script


class Tunnel(unittest.TestCase):
    def setUp(self):
        SEEN.clear()
        LOG.clear()
        self.sock = socket.create_connection(("127.0.0.1", PORT), timeout=5)

    def tearDown(self):
        self.sock.close()

    def open(self, path: str = SESSION, headers: dict | None = None, method: str = "GET",
             then: bytes = b"") -> bytes:
        """Send a handshake (and `then`, in the same packet); return what came back up to the greeting."""
        self.sock.sendall(handshake(path, headers, method) + then)
        return read_until(self.sock, b"hello|")

    def refused(self, status: int, code: str, *args, **kwargs):
        got = read_until(self.sock, b"}}", self.open(*args, **kwargs))
        self.assertTrue(got.startswith(b"HTTP/1.1 %d " % status), got)
        self.assertIn(b'"code":"%s"' % code.encode(), got)
        self.assertEqual(SEEN, [], "the backend must never see a refused upgrade")

    def test_bytes_flow_both_ways(self):
        # Bytes sent right behind the handshake reach the backend too (they sat in rfile's buffer).
        got = self.open(then=b"early|")
        self.assertTrue(got.startswith(b"HTTP/1.1 101 "), got)
        got = read_until(self.sock, b"early|", got)
        self.assertTrue(got.endswith(b"hello|early|"), got)
        for i in range(3):
            self.sock.sendall(b"key%d|" % i)
            self.assertTrue(read_until(self.sock, b"key%d|" % i).endswith(b"key%d|" % i))
        big = os.urandom(300_000)
        self.sock.sendall(big)
        got = b""
        while len(got) < len(big):
            chunk = self.sock.recv(65536)
            self.assertTrue(chunk, "the tunnel closed early")
            got += chunk
        self.assertEqual(got, big)

    def test_forwarded_handshake(self):
        self.open(SESSION + "?coder_session_token=secret&x=1", coder(**{
            "Origin": f"https://{CODER_HOST}", "Cookie": "coder_session_token=secret; a=b",
            "Coder-Session-Token": "secret", "Sec-WebSocket-Protocol": "xo.term", "User-Agent": "test",
            "Sec-Fetch-Site": "same-origin", "Sec-Fetch-Mode": "websocket"}))
        self.assertEqual(len(SEEN), 1)
        self.assertEqual(SEEN[0]["path"], SESSION)  # no query: no token
        sent = {k.lower(): v for k, v in SEEN[0]["headers"].items()}
        self.assertEqual(set(sent), {"host", "upgrade", "connection", "sec-websocket-key", "sec-websocket-version",
                                     "sec-websocket-protocol"})
        self.assertEqual(sent["host"], serve._UP.netloc)
        self.assertNotIn("secret", json.dumps(SEEN[0]["headers"]))

    def test_logs_open_and_close_without_the_query(self):
        # Its own session id: another test's tunnel may still be logging its close.
        path = "/api/terminal/sessions/term_logs_0123456789/ws"
        mine = lambda: [line for line in LOG if path in line]
        self.open(path + "?coder_session_token=secret")
        self.sock.sendall(b"quit")  # the backend ends: the browser's side is shut too
        self.assertEqual(read_until(self.sock, b"never"), b"")
        self.assertTrue(wait_for(lambda: len(mine()) == 2), LOG)
        self.assertEqual(mine(), [f"WebSocket open {path}", f"WebSocket closed {path}"])

    def test_browser_going_away_closes_the_backend_side(self):
        path = "/api/terminal/sessions/term_away_0123456789/ws"
        self.open(path)
        self.sock.close()
        self.assertTrue(wait_for(lambda: f"WebSocket closed {path}" in LOG), LOG)

    def test_other_upgrades_are_refused(self):
        cases = {
            "another API path": ("/api/chat/chats/ws", {}, "GET", 404, "not_found"),
            "a short session id": ("/api/terminal/sessions/abc/ws", {}, "GET", 404, "not_found"),
            "a static path": ("/index.html", {}, "GET", 404, "not_found"),
            "a dot segment": ("/api/terminal/sessions/%2e%2e/sessions/term_0123456789abcdef/ws", {}, "GET",
                              400, "bad_target"),
            "not websocket": (SESSION, {"Upgrade": "h2c"}, "GET", 400, "bad_upgrade"),
            "a POST": (SESSION, {"Content-Length": "0"}, "POST", 400, "bad_upgrade"),
        }
        for label, (path, headers, method, status, code) in cases.items():
            with self.subTest(label):
                self.sock.close()
                self.sock = socket.create_connection(("127.0.0.1", PORT), timeout=5)
                self.refused(status, code, path, headers, method)

    def test_page_from_another_site(self):
        self.refused(403, "cross_origin", headers={"Origin": "http://evil.example"})

    def test_rebinding_host(self):
        self.refused(421, "bad_host", headers=rebinding(Origin=f"http://{REBIND_HOST}:{PORT}"))


class SignIn(unittest.TestCase):
    """Space's runtime sign-in routes live outside /api: forwarded only in their exact spelling, POST and DELETE."""

    def page(self) -> dict:
        return {**local(), "Origin": f"http://localhost:{PORT}", "Sec-Fetch-Site": "same-origin"}

    def test_forwarded(self):
        for method, path in [("POST", "/connect/claude-code?force=1"), ("POST", "/connect/claude-code/callback"),
                             ("DELETE", "/connect/claude-code"), ("POST", "/connect/codex"), ("POST", "/connect/antigravity"),
                             ("POST", "/connect/antigravity/callback")]:
            SEEN.clear()
            self.assertEqual(ask(method, path, self.page(), b"{}" if method == "POST" else None)[0], 200, path)
            self.assertEqual(SEEN[-1]["path"], path)

    def test_nothing_else(self):
        for method, path in [("GET", "/connect/codex"), ("POST", "/connect/github"), ("POST", "/connect/codex/x"),
                             ("POST", "/connect//codex"), ("POST", "/connect/%63odex"), ("PUT", "/connect/codex")]:
            SEEN.clear()
            self.assertNotEqual(ask(method, path, self.page(), b"{}" if method != "GET" else None)[0], 200, path)
            self.assertEqual(SEEN, [], path)

    def test_a_cross_origin_page_never_gets_there(self):
        SEEN.clear()
        status = ask("POST", "/connect/claude-code", {**local(), "Origin": "https://evil.example", "Sec-Fetch-Site": "cross-site"}, b"")[0]
        self.assertEqual(status, 403)
        self.assertEqual(SEEN, [])


# Routes xo-space answers only with X-XO-UI-Writer (require_ui_writer), each with its {params} as "x".
SPACE_WRITER_ROUTES = [
    ("PUT", "/api/xo-projects/x/file"), ("POST", "/api/xo-projects/x/edits/x/undo"),
    ("POST", "/api/xo-projects/x/files/rename"), ("POST", "/api/xo-projects/x/files/delete"),
    ("POST", "/api/xo-projects/x/files/mkdir"), ("DELETE", "/api/chat/chats/x/threads/x"),
    ("POST", "/api/chat/chats/x/threads/x/restore"), ("POST", "/api/personas/import"),
]


def space_writer_routes(space: Path) -> set[tuple[str, str]]:
    """The routes an xo-space checkout locks to the UI's writer key, read from its routers."""
    found = set()
    for file in (space / "routers").rglob("*.py"):
        parts = re.split(r"(?=@router\.)", file.read_text())
        for part in parts:
            route = re.match(r'@router\.(get|post|put|delete|patch)\(\s*"([^"]+)"', part)
            if route and re.search(r"require_ui_writer|_require_writer\(|check_ui_writer\(", part):
                found.add((route[1].upper(), re.sub(r"\{[^}]+\}", "x", route[2])))
    return found


class WriterKey(unittest.TestCase):
    """Saving a project file and undoing a save carry the UI's writer key (serve.writer_key), added here
    after the same-origin check; no other request does, and a page can never send its own."""
    KEY = "ab" * 32

    def setUp(self):
        import tempfile
        self.tmp = tempfile.TemporaryDirectory()
        os.makedirs(os.path.join(self.tmp.name, "secrets"))
        self.path = os.path.join(self.tmp.name, "secrets", "ui-writer.key")
        self.was = os.environ.get("QUIRQ_STATE_ROOT")
        os.environ["QUIRQ_STATE_ROOT"] = self.tmp.name
        self.write(self.KEY + "\n")
        SEEN.clear()

    def tearDown(self):
        if self.was is None:
            os.environ.pop("QUIRQ_STATE_ROOT", None)
        else:
            os.environ["QUIRQ_STATE_ROOT"] = self.was
        self.tmp.cleanup()

    def write(self, text: str):
        with open(self.path, "w") as fh:
            fh.write(text)
        os.utime(self.path, ns=(time.time_ns(), time.time_ns()))

    def page(self, **extra) -> dict:
        return {**local(), "Origin": f"http://localhost:{PORT}", "Sec-Fetch-Site": "same-origin", **extra}

    def writer(self) -> str | None:
        return {k.lower(): v for k, v in SEEN[-1]["headers"].items()}.get("x-xo-ui-writer")

    def test_a_save_and_an_undo_carry_the_key(self):
        self.assertEqual(ask("PUT", "/api/xo-projects/demo/file", self.page(), b"{}")[0], 200)
        self.assertEqual(self.writer(), self.KEY)
        self.assertEqual(ask("POST", "/api/xo-projects/demo/edits/e_1/undo", self.page(), b"")[0], 200)
        self.assertEqual(self.writer(), self.KEY)
        # spelled otherwise, the same route
        self.assertEqual(ask("PUT", "/api/xo-projects/demo//file/?x=1", self.page(), b"{}")[0], 200)
        self.assertEqual(self.writer(), self.KEY)

    def test_every_route_xo_space_locks_carries_it(self):
        for method, path in SPACE_WRITER_ROUTES:
            self.assertEqual(ask(method, path, self.page(), b"{}")[0], 200, path)
            self.assertEqual(self.writer(), self.KEY, f"{method} {path}")

    def test_secret_edits_and_project_removal_carry_the_key_and_need_the_page(self):
        for method, path in [("PATCH", "/api/secrets/GITHUB_PAT"), ("DELETE", "/api/secrets/GITHUB_PAT"),
                             ("DELETE", "/api/xo-projects/demo")]:
            self.assertEqual(ask(method, path, self.page(), b"{}")[0], 200, path)
            self.assertEqual(self.writer(), self.KEY, f"{method} {path}")
            SEEN.clear()
            self.assertEqual(ask(method, path, local(), b"{}")[0], 403, f"an agent's curl: {method} {path}")
            self.assertEqual(SEEN, [], path)
        self.assertEqual(ask("GET", "/api/secrets", self.page())[0], 200)
        self.assertIsNone(self.writer())

    def test_launchpad_writes_carry_the_key_and_need_the_page(self):
        for method, path in [("POST", "/api/deploy/demo"), ("DELETE", "/api/deploy/demo"), ("POST", "/api/deploy/demo/link"),
                             ("DELETE", "/api/deploy/demo/link"), ("POST", "/api/deploy/demo/agent"), ("POST", "/api/deploy/demo//link/?x=1")]:
            self.assertEqual(ask(method, path, self.page(), b"{}")[0], 200, path)
            self.assertEqual(self.writer(), self.KEY, f"{method} {path}")
            SEEN.clear()
            self.assertEqual(ask(method, path, local(), b"{}")[0], 403, f"an agent's curl: {method} {path}")
            self.assertEqual(SEEN, [], path)
        for path in ("/api/deploy/flow", "/api/deploy/sizes", "/api/deploy/demo/check", "/api/deploy/demo/preflight?name=demo",
                     "/api/deploy/demo/apps", "/api/deploy/demo/watch", "/api/deploy/demo/watch?run=r_1&after=3"):
            self.assertEqual(ask("GET", path, self.page())[0], 200, path)
            self.assertIsNone(self.writer(), path)
            self.assertEqual(ask("GET", path, local())[0], 200, f"an agent's curl may still read {path}")
        for method, path in [("POST", "/api/deploy/demo/check"), ("DELETE", "/api/deploy/demo/agent"), ("POST", "/api/deploy/demo/watch")]:
            ask(method, path, self.page(), b"{}")
            self.assertIsNone(self.writer(), f"{method} {path}")

    def test_sharing_writes_need_the_page(self):
        for path in ("/api/xo-projects/demo/share", "/api/xo-projects/demo/revoke", "/api/xo-projects/demo/apply"):
            self.assertEqual(ask("POST", path, self.page(), b"{}")[0], 200, path)
            self.assertEqual(self.writer(), self.KEY, path)
            SEEN.clear()
            self.assertEqual(ask("POST", path, local(), b"{}")[0], 403, f"an agent's curl: {path}")
            self.assertEqual(SEEN, [], path)
        for method, path in [("GET", "/api/project-sharing/status"), ("POST", "/api/project-sharing/check"),
                             ("GET", "/api/xo-projects/demo/members"), ("GET", "/api/xo-projects/demo/commits?limit=20"),
                             ("GET", "/api/xo-projects/demo/removal")]:
            self.assertEqual(ask(method, path, local(), b"{}" if method != "GET" else None)[0], 200, path)
            self.assertIsNone(self.writer(), f"{method} {path}")

    def test_only_applying_an_update_carries_the_key(self):
        for path in ("status", "runs/latest"):
            self.assertEqual(ask("GET", "/api/coworker/updates/" + path, self.page())[0], 200)
            self.assertIsNone(self.writer())
        self.assertEqual(ask("POST", "/api/coworker/updates/apply", self.page(), b"{}")[0], 200)
        self.assertEqual(self.writer(), self.KEY)

    @unittest.skipUnless(os.environ.get("XO_SPACE_DIR"), "set XO_SPACE_DIR to an xo-space checkout to read its locked routes")
    def test_the_list_matches_xo_space(self):
        found = space_writer_routes(Path(os.environ["XO_SPACE_DIR"]))
        self.assertTrue(found, "xo-space locks no route: wrong checkout?")
        self.assertEqual(sorted(found - set(SPACE_WRITER_ROUTES)), [], "xo-space locks routes this list misses")
        for method, path in found:
            self.assertTrue(serve.writer_route(method, path), f"{method} {path}")

    def test_nothing_else_carries_it(self):
        for method, path in [("GET", "/api/xo-projects/demo/file?relative_path=a"), ("POST", "/api/xo-projects/demo/file"),
                             ("PUT", "/api/xo-projects/demo/tree"), ("POST", "/api/chat/chats/c/messages"),
                             ("GET", "/api/xo-projects/demo/edits"), ("POST", "/api/xo-projects/demo/edits/e_1")]:
            self.assertEqual(ask(method, path, self.page(), b"{}" if method != "GET" else None)[0], 200, path)
            self.assertIsNone(self.writer(), f"{method} {path}")

    def test_a_page_cannot_send_its_own(self):
        ask("POST", "/api/chat/chats/c/messages", self.page(**{"X-XO-UI-Writer": "cd" * 32}), b"{}")
        self.assertIsNone(self.writer())
        ask("PUT", "/api/xo-projects/demo/file", self.page(**{"X-XO-UI-Writer": "cd" * 32}), b"{}")
        self.assertEqual(self.writer(), self.KEY)

    def test_no_key_no_save(self):
        os.remove(self.path)
        status, body = ask("PUT", "/api/xo-projects/demo/file", self.page(), b"{}")
        self.assertEqual(status, 503)
        self.assertIn(b"writer_key_missing", body)
        self.assertEqual(SEEN, [])
        self.write("not a key\n")  # Space would replace it; until then, nothing is forwarded
        self.assertEqual(ask("PUT", "/api/xo-projects/demo/file", self.page(), b"{}")[0], 503)
        self.assertEqual(SEEN, [])

    def test_a_new_key_is_picked_up(self):
        ask("PUT", "/api/xo-projects/demo/file", self.page(), b"{}")
        self.assertEqual(self.writer(), self.KEY)
        time.sleep(0.01)
        self.write("ef" * 32 + "\n")
        ask("PUT", "/api/xo-projects/demo/file", self.page(), b"{}")
        self.assertEqual(self.writer(), "ef" * 32)

    def test_app_management_and_app_views_carry_it(self):
        for method, path in [("POST", "/api/apps/installs"), ("POST", "/api/apps/installs/s_1/confirm"),
                             ("POST", "/api/apps/dev.me.word/update"), ("POST", "/api/apps/dev.me.word/rollback"),
                             ("POST", "/api/apps/dev.me.word/stop"), ("POST", "/api/apps/dev.me.word/start"),
                             ("PUT", "/api/apps/dev.me.word/grants?project=p1"), ("DELETE", "/api/apps/dev.me.word/grants?project=p1"),
                             ("PUT", "/api/apps/dev.me.word/settings?project=p1"), ("DELETE", "/api/apps/dev.me.word"),
                             ("POST", "/api/coworker/apps/dev.me.word/call"), ("GET", "/api/coworker/apps/dev.me.word/resources?uri=ui://dev.me.word/a"),
                             ("POST", "/api/coworker/apps/dev.me.word/views/heartbeat")]:
            self.assertEqual(ask(method, path, self.page(), b"{}" if method != "GET" else None)[0], 200, path)
            self.assertEqual(self.writer(), self.KEY, f"{method} {path}")
        for method, path in [("GET", "/api/apps"), ("GET", "/api/apps/dev.me.word"), ("GET", "/api/apps/dev.me.word/grants?project=p1"),
                             ("GET", "/api/apps/contract")]:
            self.assertEqual(ask(method, path, self.page(), None)[0], 200, path)
            self.assertIsNone(self.writer(), f"{method} {path}")

    def test_only_its_own_page_gets_the_key(self):
        for headers in [local(), {**local(), "Sec-Fetch-Site": "same-origin"}, {**local(), "Origin": f"http://localhost:{PORT}"},
                        {**local(), "Origin": f"http://localhost:{PORT}", "Sec-Fetch-Site": "none"},
                        {**local(), "Origin": "null", "Sec-Fetch-Site": "same-origin"}]:
            for method, path in [("PUT", "/api/xo-projects/demo/file"), ("POST", "/api/apps/installs"), ("POST", "/api/coworker/apps/dev.me.word/call")]:
                SEEN.clear()
                status, _ = ask(method, path, headers, b"{}")
                self.assertEqual(status, 403, f"{method} {path} {headers}")
                self.assertEqual(SEEN, [], f"{method} {path} {headers}")

    def test_mcp_is_never_forwarded(self):
        SEEN.clear()
        status, _ = ask("POST", "/mcp/apps/dev.me.word", self.page(), b"{}")
        self.assertNotEqual(status, 200)
        self.assertEqual(SEEN, [])

    def test_app_bodies_keep_the_one_mib_cap(self):
        SEEN.clear()
        status, _ = ask("POST", "/api/coworker/apps/dev.me.word/call", {**self.page(), "Content-Length": str((1 << 20) + 1)})
        self.assertEqual(status, 413)
        self.assertEqual(SEEN, [])

    def test_a_cross_origin_page_never_gets_there(self):
        status, _ = ask("PUT", "/api/xo-projects/demo/file", {**local(), "Origin": "https://evil.example", "Sec-Fetch-Site": "cross-site"}, b"{}")
        self.assertEqual(status, 403)
        self.assertEqual(SEEN, [])


class WriterKeyFound(unittest.TestCase):
    """With no QUIRQ_STATE_ROOT, the key is found where XO Space's install pointer says the Space at XO_API keeps it."""
    KEY = "ab" * 32
    STALE = "cd" * 32

    def setUp(self):
        import tempfile
        self.tmp = tempfile.TemporaryDirectory()
        self.home = os.path.join(self.tmp.name, "home")
        self.launch_root = os.path.join(self.tmp.name, "launch", ".quirq")
        os.makedirs(self.home)
        self.was = {k: os.environ.get(k) for k in ("HOME", "XDG_CONFIG_HOME", "QUIRQ_STATE_ROOT")}
        os.environ["HOME"] = self.home
        os.environ.pop("XDG_CONFIG_HOME", None)
        os.environ.pop("QUIRQ_STATE_ROOT", None)
        self.key_at(self.launch_root, self.KEY)
        SEEN.clear()

    def tearDown(self):
        for k, v in self.was.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v
        self.tmp.cleanup()

    def key_at(self, root: str, key: str):
        os.makedirs(os.path.join(root, "secrets"), exist_ok=True)
        with open(os.path.join(root, "secrets", "ui-writer.key"), "w") as fh:
            fh.write(key + "\n")

    def pointer(self, text: str | None = None, config: str | None = None, **fields):
        """Write the install pointer XO Space writes at boot; by default it names this test's backend."""
        folder = os.path.join(config or os.path.join(self.home, ".config"), "quirq")
        os.makedirs(folder, exist_ok=True)
        if text is None:
            text = json.dumps({"state_root": self.launch_root, "port": serve._UP.port, "host": "127.0.0.1", **fields})
        with open(os.path.join(folder, "install.json"), "w") as fh:
            fh.write(text)

    def save(self) -> tuple[int, str | None]:
        """A save from the UI's own page: (status, the key the backend got)."""
        SEEN.clear()
        page = {**local(), "Origin": f"http://localhost:{PORT}", "Sec-Fetch-Site": "same-origin"}
        status, _ = ask("PUT", "/api/xo-projects/demo/file", page, b"{}")
        got = {k.lower(): v for k, v in SEEN[-1]["headers"].items()}.get("x-xo-ui-writer") if SEEN else None
        return status, got

    def test_the_installers_state_root_is_found(self):
        self.pointer()
        self.assertEqual(self.save(), (200, self.KEY))
        # deleting a thread, the case the UI reported as "hasn't given this UI its key"
        page = {**local(), "Origin": f"http://localhost:{PORT}", "Sec-Fetch-Site": "same-origin"}
        self.assertEqual(ask("DELETE", "/api/chat/chats/c_1/threads/t_1", page)[0], 200)
        self.assertEqual({k.lower(): v for k, v in SEEN[-1]["headers"].items()}.get("x-xo-ui-writer"), self.KEY)

    def test_xdg_config_home_is_honoured(self):
        config = os.path.join(self.tmp.name, "xdg")
        os.environ["XDG_CONFIG_HOME"] = config
        self.pointer(config=config)
        self.assertEqual(self.save(), (200, self.KEY))

    def test_a_space_that_boots_later_is_picked_up(self):
        self.key_at(os.path.join(self.home, ".quirq"), self.STALE)
        self.assertEqual(self.save(), (200, self.STALE))
        self.pointer()
        self.assertEqual(self.save(), (200, self.KEY))

    def test_quirq_state_root_still_wins(self):
        self.pointer()
        named = os.path.join(self.tmp.name, "named")
        self.key_at(named, "ef" * 32)
        os.environ["QUIRQ_STATE_ROOT"] = named
        self.assertEqual(self.save(), (200, "ef" * 32))

    def test_a_pointer_for_another_space_is_ignored(self):
        self.pointer(port=serve._UP.port + 1)
        self.assertEqual(self.save(), (503, None))
        self.key_at(os.path.join(self.home, ".quirq"), self.STALE)
        self.assertEqual(self.save(), (200, self.STALE))

    def test_unusable_pointers_are_ignored(self):
        for text in ["{", "[]", json.dumps({"state_root": "launch/.quirq", "port": serve._UP.port}),
                     json.dumps({"state_root": os.path.join(self.tmp.name, "gone"), "port": serve._UP.port}),
                     json.dumps({"state_root": self.launch_root, "port": str(serve._UP.port)}),
                     json.dumps({"state_root": self.launch_root}), json.dumps({"port": serve._UP.port})]:
            self.pointer(text)
            self.assertEqual(self.save(), (503, None), text)
            self.assertEqual(serve.state_root()[1], "the default", text)

    def test_a_remote_xo_api_never_uses_the_pointer(self):
        from unittest import mock
        from urllib.parse import urlsplit
        self.pointer()
        self.assertEqual(serve.state_root(), (self.launch_root, serve.install_pointer_path()))
        with mock.patch.object(serve, "_UP", urlsplit(f"http://space.example:{serve._UP.port}")):
            self.assertEqual(serve.state_root()[1], "the default")

    def test_the_startup_line_names_the_key_or_the_fix(self):
        self.pointer()
        note = serve.writer_key_note()
        self.assertIn(os.path.join(self.launch_root, "secrets", "ui-writer.key"), note)
        self.assertIn("install.json", note)
        self.assertNotIn(self.KEY, note)
        os.remove(os.path.join(self.home, ".config", "quirq", "install.json"))
        note = serve.writer_key_note()
        self.assertIn(os.path.join(self.home, ".quirq", "secrets", "ui-writer.key"), note)
        self.assertIn("QUIRQ_STATE_ROOT", note)


def fetch(path: str, headers: dict | None = None) -> tuple[int, dict, bytes]:
    """GET through the UI: (status, headers with lower-case names, raw body)."""
    conn = http.client.HTTPConnection("127.0.0.1", PORT, timeout=10)
    try:
        conn.putrequest("GET", path, skip_host=True, skip_accept_encoding=True)
        for k, v in {**local(), **(headers or {})}.items():
            conn.putheader(k, v)
        conn.endheaders()
        resp = conn.getresponse()
        return resp.status, {k.lower(): v for k, v in resp.getheaders()}, resp.read()
    finally:
        conn.close()


GZ = {"Accept-Encoding": "gzip, deflate, br"}


class StaticCaching(unittest.TestCase):
    """index.html points every local file under /v/<tree version>/, kept a year; index.html is revalidated."""

    def test_index_links_and_import_map_carry_the_version(self):
        status, h, body = fetch("/")
        html, v = body.decode(), serve.tree_version()
        self.assertEqual(status, 200)
        self.assertRegex(v, r"^[0-9a-f]{12}$")
        self.assertEqual(h["cache-control"], "no-cache")
        self.assertIn('<script type="importmap">{"imports":{"./js/":"./v/%s/js/"}}</script>' % v, html)
        self.assertIn('src="./v/%s/boot.js"' % v, html)
        self.assertIn('href="./v/%s/css/app.css"' % v, html)
        self.assertIn('href="./v/%s/core/ui/foundation.css"' % v, html)
        self.assertNotRegex(html, r'(?:href|src)="\./(?:(?:js|css|fonts|core|shell|modules)/|boot\.js")')
        self.assertLess(html.index("importmap"), html.index('type="module"'))
        self.assertLess(html.index(f'./v/{v}/core/ui/foundation.css'), html.index(f'./v/{v}/css/app.css'))
        module_entries = [
            f'./v/{v}/modules/home/skeleton.js',
            f'./v/{v}/boot.js',
        ]
        self.assertEqual(
            [line.split('src="', 1)[1].split('"', 1)[0] for line in html.splitlines() if '<script type="module" src="' in line],
            module_entries,
        )

    def test_modular_imports_are_served_with_the_same_version(self):
        version = serve.tree_version()
        for relative in ("boot.js", "shell/frame.js", "core/ui/tokens.css", "modules/launchpad/window.css", "modules/home/skeleton.js", "modules/conversation/main-decoration.js"):
            with self.subTest(path=relative):
                status, headers, body = fetch(f"/v/{version}/{relative}")
                self.assertEqual(status, 200)
                self.assertEqual(headers["cache-control"], "no-cache")
                with open(os.path.join(ROOT, relative), "rb") as file:
                    self.assertEqual(body, file.read())

    def test_index_revalidates_by_etag(self):
        _, h, _ = fetch("/index.html")
        status, h2, body = fetch("/index.html", {"If-None-Match": h["etag"]})
        self.assertEqual((status, body), (304, b""))
        self.assertEqual(h2["etag"], h["etag"])

    def test_vendor_bundles_match_their_published_manifests(self):
        base = f"/v/{serve.tree_version()}"
        self.assertEqual(fetch(f"{base}/js/vendor/codemirror/cm.js")[0], 404)
        self.assertEqual(fetch(f"{base}/js/vendor/pierre-diffs/diffs.js")[0], 404)
        self.assertEqual(fetch(f"{base}/js/vendor/pierre-diffs/worker.js")[0], 404)
        for library in ("vendor/codemirror", "vendor/pierre-diffs"):
            status, _, body = fetch(f"{base}/{library}/manifest.json")
            self.assertEqual(status, 200, library)
            for path, digest in json.loads(body)["files"].items():
                with self.subTest(library=library, path=path):
                    status, headers, contents = fetch(f"{base}/{library}/{path}")
                    self.assertEqual((status, headers.get("cache-control"), sha256(contents).hexdigest()),
                                     (200, "no-cache", digest))
                    if path.endswith(".js"):
                        self.assertEqual(headers.get("content-type"), "text/javascript")

    def test_versioned_mermaid_modules(self):
        prefix = f"/v/{serve.tree_version()}"
        root = Path(ROOT)
        bundle = root / "vendor/mermaid"
        entry = bundle / "mermaid.esm.min.mjs"
        for path in [entry, *sorted((bundle / "chunks").rglob("*.mjs"))]:
            relative = path.relative_to(root).as_posix()
            with self.subTest(path=relative):
                status, headers, body = fetch(f"{prefix}/{relative}")
                self.assertEqual((status, headers.get("content-type"), headers.get("cache-control")),
                                 (200, "text/javascript", "no-cache"))
                self.assertEqual(sha256(body).hexdigest(), sha256(path.read_bytes()).hexdigest())
        relative = entry.relative_to(root).as_posix()
        self.assertEqual(fetch(f"{prefix}/js/{relative}")[0], 404)

    def test_versioned_agent_mark_svgs(self):
        prefix = f"/v/{serve.tree_version()}"
        for mark in ("antigravity", "claude", "openai"):
            with self.subTest(mark=mark):
                relative = f"vendor/agent-marks/{mark}.svg"
                status, headers, body = fetch(f"{prefix}/{relative}")
                self.assertEqual((status, headers.get("content-type"), headers.get("cache-control")),
                                 (200, "image/svg+xml", "no-cache"))
                with open(os.path.join(ROOT, relative), "rb") as svg:
                    self.assertEqual(body, svg.read())
                self.assertEqual(fetch(f"{prefix}/js/{relative}")[0], 404)

    def test_versioned_xterm_assets_and_order(self):
        class Stylesheets(HTMLParser):
            def __init__(self):
                super().__init__()
                self.links = []

            def handle_starttag(self, tag, attrs):
                attributes = dict(attrs)
                if tag == "link" and attributes.get("rel") == "stylesheet":
                    self.links.append(attributes.get("href"))

        version = serve.tree_version()
        relative = "vendor/xterm"
        prefix = f"/v/{version}"
        status, _, page = fetch("/")
        self.assertEqual(status, 200)
        stylesheets = Stylesheets()
        stylesheets.feed(page.decode())
        self.assertEqual(stylesheets.links[:3], [
            f".{prefix}/core/ui/foundation.css",
            f".{prefix}/{relative}/xterm.css",
            f".{prefix}/css/app.css",
        ])
        pins = {
            "xterm.mjs": ("text/javascript", "b336ec65a086c056d4804b3d4c2347da5663d3f23c3f25be866467bd8857ad59"),
            "xterm.css": ("text/css", "854a7c0fb70e8b1a083c16797ab827299fb18744f5ad34f227b48337e33293c6"),
            "addon-fit.mjs": ("text/javascript", "2d87e1bddc73be9111de8beee5370c3bb7aac9c94e18e6f245f02ca741ef1769"),
        }
        for asset, (mime, digest) in pins.items():
            with self.subTest(asset=asset):
                status, headers, contents = fetch(f"{prefix}/{relative}/{asset}")
                self.assertEqual((status, headers.get("content-type"), headers.get("cache-control")),
                                 (200, mime, "no-cache"))
                self.assertEqual(sha256(contents).hexdigest(), digest)
                self.assertEqual(fetch(f"{prefix}/js/{relative}/{asset}")[0], 404)

    def test_versioned_katex_scripts_styles_and_fonts(self):
        prefix = f"/v/{serve.tree_version()}"
        relative = "vendor/katex"
        bundle = Path(ROOT) / relative
        stylesheet = f"{prefix}/{relative}/katex.min.css"
        status, headers, css = fetch(stylesheet)
        self.assertEqual((status, headers.get("content-type"), headers.get("cache-control")),
                         (200, "text/css", "no-cache"))
        self.assertEqual(css, (bundle / "katex.min.css").read_bytes())
        fonts = set(re.findall(r"url\(([^)]+\.woff2)\)", css.decode()))
        self.assertEqual(fonts, {p.relative_to(bundle).as_posix() for p in bundle.glob("fonts/*.woff2")})
        self.assertTrue(fonts)
        assets = {"katex.min.js": "text/javascript", **dict.fromkeys(fonts, "font/woff2")}
        for asset, mime in sorted(assets.items()):
            with self.subTest(asset=asset):
                status, headers, body = fetch(urljoin(stylesheet, asset))
                self.assertEqual((status, headers.get("content-type"), headers.get("cache-control")),
                                 (200, mime, "no-cache"))
                self.assertEqual(body, (bundle / asset).read_bytes())
        for asset in ("katex.min.css", "katex.min.js", *sorted(fonts)):
            with self.subTest(retired=asset):
                self.assertEqual(fetch(f"{prefix}/js/{relative}/{asset}")[0], 404)

    def test_source_version_revalidates(self):
        status, h, body = fetch(f"/v/{serve.tree_version()}/js/app.js")
        self.assertEqual(status, 200)
        self.assertEqual(h["cache-control"], "no-cache")
        with open(os.path.join(ROOT, "js", "app.js"), "rb") as fh:
            self.assertEqual(body, fh.read())

    def test_an_old_version_is_served_but_revalidated(self):
        status, h, _ = fetch("/v/000000000000/js/app.js")
        self.assertEqual(status, 200)
        self.assertEqual(h["cache-control"], "no-cache")

    def test_unversioned_files_still_revalidate(self):
        status, h, _ = fetch("/js/app.js")
        self.assertEqual((status, h["cache-control"]), (200, "no-cache"))

    def test_versions_reach_only_the_static_folders(self):
        status, _, _ = fetch(f"/v/{serve.tree_version()}/serve.py")
        self.assertEqual(status, 404)
        status, _, _ = fetch(f"/v/{serve.tree_version()}/js/../../serve.py")
        self.assertNotEqual(status, 200)

    def test_only_application_assets_are_public(self):
        for prefix in ("", "/v/000000000000"):
            for path in ("/boot.js", "/modules/map/controls.css"):
                with self.subTest(prefix=prefix, path=path):
                    self.assertEqual(fetch(prefix + path)[0], 200)
            for path in ("/AGENTS.md", "/serve.py", "/modules/", "/core/platform/tests/fixtures/account-api.json"):
                with self.subTest(prefix=prefix, path=path):
                    self.assertEqual(fetch(prefix + path)[0], 404)

    def test_version_follows_content(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "js"))
            with open(os.path.join(d, "js", "a.js"), "w") as fh:
                fh.write("1")
            v1 = serve.tree_version(d)
            self.assertEqual(serve.tree_version(d), v1)
            with open(os.path.join(d, "js", "a.js"), "w") as fh:
                fh.write("22")
            self.assertNotEqual(serve.tree_version(d), v1)

    def test_vendor_content_changes_the_version(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory

        with TemporaryDirectory() as root:
            asset = Path(root, "vendor", "icons.js")
            asset.parent.mkdir()
            asset.write_bytes(b"export {};")
            version = serve.tree_version(root)
            asset.write_bytes(b"export const icon = 'text';")
            self.assertNotEqual(serve.tree_version(root), version)


class Gzip(unittest.TestCase):
    def test_static_text_is_gzipped_when_accepted(self):
        import gzip
        status, h, body = fetch(f"/v/{serve.tree_version()}/js/app.js", GZ)
        self.assertEqual((status, h.get("content-encoding")), (200, "gzip"))
        self.assertIn("Accept-Encoding", h["vary"])
        self.assertEqual(int(h["content-length"]), len(body))
        with open(os.path.join(ROOT, "js", "app.js"), "rb") as fh:
            self.assertEqual(gzip.decompress(body), fh.read())
        again, h2, _ = fetch(f"/v/{serve.tree_version()}/js/app.js", {**GZ, "If-None-Match": h["etag"]})
        self.assertEqual(again, 304)

    def test_not_gzipped_unless_asked(self):
        for headers in ({}, {"Accept-Encoding": "gzip;q=0, identity"}):
            _, h, _ = fetch("/js/app.js", headers)
            self.assertNotIn("content-encoding", h)

    def test_index_is_gzipped(self):
        import gzip
        _, h, body = fetch("/", GZ)
        self.assertEqual(h.get("content-encoding"), "gzip")
        self.assertIn("importmap", gzip.decompress(body).decode())

    def test_a_new_version_is_gzipped_ahead_of_its_first_visit(self):
        path = os.path.join(ROOT, "core", "services", "storm", "index.js")
        serve._WARMED["version"] = None
        serve._GZ.pop(path, None)
        fetch("/")
        self.assertTrue(wait_for(lambda: path in serve._GZ, 30))

    def test_fonts_are_not_gzipped(self):
        self.assertFalse(serve.gzippable("font/woff2", 50000))
        self.assertTrue(serve.gzippable("application/json; charset=utf-8", 5000))
        self.assertFalse(serve.gzippable("application/json", 100))

    def test_api_json_is_gzipped_and_upstream_asked_for_identity(self):
        import gzip
        SEEN.clear()
        status, h, body = fetch("/api/big", GZ)
        self.assertEqual((status, h.get("content-encoding")), (200, "gzip"))
        self.assertEqual(json.loads(gzip.decompress(body))["path"], "/api/big")
        self.assertEqual(SEEN[0]["headers"].get("Accept-Encoding"), "identity")

    def test_small_or_unasked_api_answers_stay_plain(self):
        _, h, body = fetch("/api/status", GZ)
        self.assertNotIn("content-encoding", h)
        _, h, body = fetch("/api/big")
        self.assertNotIn("content-encoding", h)
        self.assertEqual(json.loads(body)["path"], "/api/big")


if __name__ == "__main__":
    unittest.main(verbosity=2)
