(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const { xi } = await import('/core/ui/icons/icon.js');
  const M = window.MOCK; const html = M.html(xi);
  const byText = (sel, t) => [...document.querySelectorAll(sel)].find(e => e.textContent.trim() === t);
  const setIcon = (el, name) => { const s = el.querySelector('svg'); if (s && name) s.outerHTML = xi(name); };
  const setLabel = (el, label) => { const walker = [...el.childNodes].reverse().find(n => n.nodeType === 3 && n.textContent.trim()); if (walker) walker.textContent = label; else { const sp = [...el.querySelectorAll('span')].reverse().find(s => !s.querySelector('svg') && s.textContent.trim()); if (sp) sp.textContent = label; } };
  if (M.kind === 'settings') {
    [...document.querySelectorAll('button')].find(b => /settings/i.test(b.getAttribute('aria-label') || b.title || ''))?.click(); await sleep(900);
    const nav = document.querySelector('.set-nav'), pages = nav.parentElement;
    M.rename = [['accounts', 'Connectors', 'plug']]; M.tabs = [{ id: 'workspace', label: 'Workspace', icon: 'grid', after: 'general' }, { id: 'secrets', label: 'Secrets', icon: 'key', after: 'accounts' }, { id: 'updates', label: 'Updates & server', icon: 'server', after: 'keys' }];
    for (const [id, label, icon] of (M.rename || [])) { const t = nav.querySelector(`[data-set="${id}"]`); setLabel(t, label); if (icon) setIcon(t, icon); }
    for (const t of (M.tabs || [])) {
      const after = nav.querySelector(`[data-set="${t.after}"]`), c = after.cloneNode(true);
      c.dataset.set = t.id; c.id = 'set-t-' + t.id; setLabel(c, t.label); setIcon(c, t.icon); c.classList.add('mock-new'); after.after(c);
    }
    if (M.live) { nav.querySelector(`[data-set="${M.page}"]`).click(); await sleep(2500); }
    for (const p of pages.querySelectorAll('.set-page')) p.hidden = true;
    for (const b of nav.querySelectorAll('[data-set]')) b.setAttribute('aria-selected', b.dataset.set === M.page ? 'true' : 'false');
    let pg = pages.querySelector(`#set-p-${M.page}`);
    if (!pg) { pg = document.createElement('div'); pg.className = 'set-page'; pg.id = 'set-p-' + M.page; pg.dataset.page = M.page; pages.append(pg); }
    pg.hidden = false;
    if (M.append) { pg.querySelector('.set-live').insertAdjacentHTML('beforeend', html); await sleep(200); pg.querySelector('.mock-anchor')?.scrollIntoView({ block: 'start' }); }
    else pg.innerHTML = `<header class="set-ph"><h2>${M.title}</h2>${M.intro ? `<p class="set-intro">${M.intro}</p>` : ''}</header><div class="set-live">${html}</div>`;
    pages.scrollTop = 0; if (M.append) pg.querySelector('.mock-anchor')?.scrollIntoView({ block: 'start' });
  } else if (M.kind === 'ps') {
    byText('a,button,[role=link],li', 'xo-coworker') || 0;
    const proj = [...document.querySelectorAll('a,button,[role=link],li')].find(e => e.textContent.trim().startsWith('xo-coworker')); proj?.click(); await sleep(4500);
    [...document.querySelectorAll('button')].find(b => /project settings/i.test((b.getAttribute('aria-label')||'') + (b.title||'')))?.click(); await sleep(2000);
    const d = document.querySelector('dialog[open].ps'), side = d.querySelector('.ps-side');
    const last = [...side.querySelectorAll('[data-ps-page]')].pop();
    for (const t of M.tabs) { const c = last.cloneNode(true); c.dataset.psPage = t.id; setLabel(c, t.label); setIcon(c, t.icon); side.append(c); }
    for (const b of side.querySelectorAll('[data-ps-page]')) { const on = b.dataset.psPage === M.page; b.classList.toggle('is-on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
    const pb = d.querySelector('.ps-body'); pb.style.display = 'none'; const mine = document.createElement('div'); mine.className = 'ps-body'; pb.after(mine); mine.innerHTML = `<div class="set-page ps-page"><header class="set-ph"><h2>${M.title}</h2><p class="set-intro">${M.intro}</p></header>${html}</div>`;
    { const on = side.querySelector(`[data-ps-page="${M.page}"]`), off = side.querySelector('[data-ps-page="threads"]'); const cs = getComputedStyle(on), co = getComputedStyle(off); const st = document.createElement('style'); st.textContent = `.ps-side .nrow[data-ps-page]{background:${co.backgroundColor} !important;color:${co.color} !important} .ps-side .nrow[data-ps-page="${M.page}"]{background:${cs.backgroundColor} !important;color:${cs.color} !important}`; document.head.append(st); }
    await sleep(1200); for (const b of side.querySelectorAll('[data-ps-page]')) { const on = b.dataset.psPage === M.page; b.classList.toggle('is-on', on); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
    if (M.scroll) { const body = d.querySelectorAll('.ps-body'); const mine2 = body[body.length - 1]; if (M.scroll === 'bottom') mine2.scrollTop = 1e6; else mine2.querySelector(M.scroll)?.scrollIntoView({ block: 'end' }); await sleep(300); }
  } else if (M.kind === 'main') {
    if (M.rail) {
      const chats = byText('a, button', 'Chats') || [...document.querySelectorAll('a,button')].find(e => e.textContent.trim().startsWith('Chats'));
      if (M.go) { byText('a, button', M.go)?.click(); await sleep(3000); }
      const c = chats.cloneNode(true); setLabel(c, M.rail.label); setIcon(c, M.rail.icon);
      c.querySelectorAll('.nr-live').forEach(x => x.remove()); c.removeAttribute('id'); c.setAttribute('aria-label', M.rail.label);
      if (M.rail.badge) c.insertAdjacentHTML('beforeend', `<span class="mock-badge" style="margin-left:auto;margin-right:var(--sp-2,8px);min-width:18px;height:18px;border-radius:9px;padding:0 5px;background:var(--accent);color:var(--accent-ink);font-size:11px;font-weight:600;display:inline-flex;align-items:center;justify-content:center">${M.rail.badge}</span>`);
      (M.rail.before === 'Chats' ? chats : chats).before(c);
      if (M.rail.active) { document.querySelectorAll('[aria-current="page"]').forEach(e => e.removeAttribute('aria-current')); for (const e of document.querySelectorAll('.is-on, .is-active')) if (e.closest('nav, .rail, aside')) e.classList.remove('is-on', 'is-active'); c.setAttribute('aria-current', 'page'); c.classList.add('is-on'); }
    } else if (M.go) { byText('a, button', M.go)?.click(); await sleep(3000); }
    const put = () => { const target = document.querySelector(M.target); if (!target) return; if (M.replace) target.outerHTML = html; else target.innerHTML = html + '<i data-mockmark hidden></i>'; };
    const gone = () => { const t = document.querySelector(M.target); return !t || (!M.replace && !t.querySelector('[data-mockmark]')); };
    put(); if (!M.replace) { let busy = false; new MutationObserver(() => { const lost = M.afterMark && !document.querySelector(M.afterMark); if (busy || (!gone() && !lost)) return; busy = true; if (gone()) put(); if (lost && M.after) M.after(xi, sleep); busy = false; }).observe(document.body, { childList: true, subtree: true }); }
    for (let i = 0; i < 6; i++) { await sleep(700); if (gone()) put(); }
  }
  if (M.after) await M.after(xi, sleep);
  document.activeElement?.blur(); await sleep(400);
  return 'ok';
})()
