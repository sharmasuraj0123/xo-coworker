window.MOCK = { kind: 'settings', page: 'updates', title: 'Updates & server', tabs: [{ id: 'updates', label: 'Updates & server', icon: 'server', after: 'keys' }],
  intro: 'Keep XO current, restart its server, and check this machine is healthy.',
  html: (xi) => {
    const b = (t, pri) => `<button type="button" class="btn${pri ? ' btn-pri' : ''}">${t}</button>`;
    const row = (k, v, btn = '') => `<div class="set-row"><div class="set-l"><b>${k}</b><span>${v}</span></div>${btn ? `<div class="set-fa">${btn}</div>` : ''}</div>`;
    const chk = (ic, cls, k, v, btn = '') => `<div class="set-row"><div class="set-l"><b><span class="${cls}" style="display:inline-flex;margin-right:8px;vertical-align:-2px">${xi(ic)}</span>${k}</b><span>${v}</span></div>${btn ? `<div class="set-fa">${btn}</div>` : ''}</div>`;
    return `<section class="set-sec"><h3>Updates</h3>
      ${row('xo-space', '<span class="t-ok">Up to date</span> · main at 1d90251, checked 2 min ago', b('Check for updates'))}
      ${row('xo-coworker', '<span class="t-warn">3 updates</span> · main at 464c628 · XO restarts itself after', b('Update', 1))}
    </section>
    <section class="set-sec"><h3>Server</h3>
      ${row('Restart the server', 'Running since 09:12 today. A restart takes about 20 seconds; threads pick up where they were.', b('Restart'))}
    </section>
    <section class="set-sec"><h3>Health checks</h3>
      ${row('Last checked 10:41', 'Seven checks on folders, runtimes and leftovers from old runs.', b('Run checks'))}
      ${chk('check-circle', 't-ok', 'Folders', 'Projects and Space data folders are writable.')}
      ${chk('check-circle', 't-ok', 'Runtimes', 'Five found; all signed in.')}
      ${chk('warning', 't-warn', 'Old runtime files', 'Two folders from Codex runs that no longer exist, 1.2 GB.', b('Move aside'))}
      ${chk('check-circle', 't-ok', 'Disk', '41% used.')}
    </section>`;
  } };
