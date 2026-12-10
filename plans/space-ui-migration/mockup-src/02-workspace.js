window.MOCK = { kind: 'settings', page: 'workspace', title: 'Workspace', tabs: [{ id: 'workspace', label: 'Workspace', icon: 'grid', after: 'general' }],
  intro: 'This Space: who it belongs to, and the folders it keeps projects and its own data in.',
  html: (xi) => {
    const kv = (k, v, btn = '') => `<div class="set-row"><div class="set-l"><b>${k}</b><span>${v}</span></div>${btn ? `<div class="set-fa">${btn}</div>` : ''}</div>`;
    const b = (t, pri) => `<button type="button" class="btn${pri ? ' btn-pri' : ''}">${t}</button>`;
    const field = (k, v, note) => `<div class="set-row is-stack"><div class="set-l"><b>${k}</b><span>${note}</span></div><label class="field" style="width:100%"><input value="${v}" spellcheck="false"></label></div>`;
    return `<section class="set-sec"><h3>This Space</h3>
      ${kv('Space ID', '<b style="font-weight:500">spc_7f2c91e4</b> · others use it to share a project with you', b('Copy'))}
      ${kv('Owner', 'You, signed in to XO since 2 Nov')}
      ${kv('XO account', '<span class="t-ok">Connected</span> · usage is reported to your XO account')}
      ${kv('GitHub', '@you · from the saved connection in Connectors', b('Open Connectors'))}
    </section>
    <section class="set-sec"><h3>Folders</h3>
      ${field('Projects folder', '/home/coder', '<span class="t-ok">In use.</span> New and cloned projects go here.')}
      ${field('Space data folder', '/home/coder/.xo-space', '<span class="t-ok">In use.</span> Threads, memory, jobs and the Inbox live here.')}
      <div class="set-row"><div class="set-l"><b>Save folders</b><span>The server restarts to use a new folder. Open threads pick up where they were.</span></div><div class="set-fa">${b('Save and restart', 1)}</div></div>
    </section>`;
  } };
