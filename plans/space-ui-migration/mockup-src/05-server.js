window.MOCK = { kind: 'settings', page: 'updates', title: 'Updates & server', tabs: [{ id: 'updates', label: 'Updates & server', icon: 'server', after: 'keys' }],
  intro: 'Keep XO current, restart its server, and check this machine is healthy.',
  html: (xi) => {
    const b = (t, pri, ic) => `<button type="button" class="btn${pri ? ' btn-pri' : ''}">${ic ? xi(ic) : ''}${t}</button>`;
    const col = { ok: 'var(--ok-text)', warn: 'var(--warn-text)', dim: 'var(--ink-3)' };
    const st = (k, ic) => `<span style="flex:none;display:inline-flex;color:${col[k]}">${xi(ic)}</span>`;
    const row = (lead, k, v, btn = '') => `<div class="set-row" style="gap:12px;align-items:center">${lead}<div class="set-l" style="flex:1"><b>${k}</b><span>${v}</span></div>${btn ? `<div class="set-fa">${btn}</div>` : ''}</div>`;
    const stat = (k, v) => `<div style="display:flex;flex-direction:column;gap:2px;padding:12px 14px;border-radius:10px;background:var(--fill-1)"><span style="font-size:var(--fs-meta);color:var(--ink-3)">${k}</span><b style="font-weight:500">${v}</b></div>`;
    return `<section class="set-sec"><h3>Updates</h3>
      ${row(st('ok', 'check-circle'), 'xo-space', 'Up to date · main at 1d90251 · checked 2 min ago', b('Check now', 0, 'sync'))}
      ${row(st('warn', 'arrow-up-right'), 'xo-coworker', '3 updates on main, up to 464c628 · XO restarts itself to finish', b('Update', 1))}
    </section>
    <section class="set-sec"><h3>Server</h3>
      <div class="set-row is-stack" style="gap:12px">
        <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;width:100%">${stat('Status', '<span style="color:var(--ok-text)">Running</span>')}${stat('Up since', 'Today 09:12')}${stat('Threads working', '4')}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;width:100%;gap:12px"><span style="color:var(--ink-3)">A restart takes about 20 seconds. Working threads pause and pick up where they were.</span><div class="set-fa">${b('Restart', 0, 'retry')}</div></div>
      </div>
    </section>
    <section class="set-sec"><h3>Health checks</h3>
      ${row(st('warn', 'warning'), '6 of 7 fine, 1 to look at', 'Checked today 10:41 · folders, runtimes, disk and leftovers from old runs', b('Run checks', 0, 'play'))}
      ${row(st('warn', 'warning'), 'Old runtime files', 'Two Codex run folders that no longer have a thread · 1.2 GB', b('Move aside'))}
      ${row(st('ok', 'check-circle'), 'Folders', 'The projects and Space data folders are writable.')}
      ${row(st('ok', 'check-circle'), 'Runtimes', 'Five found, all signed in.')}
      ${row(st('ok', 'check-circle'), 'Disk', '41% used · 118 GB free')}
      <p class="set-note" style="margin-top:8px">Move aside puts the files in a dated folder instead of deleting them.</p>
    </section>`;
  } };
