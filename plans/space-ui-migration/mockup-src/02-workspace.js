window.MOCK = { kind: 'settings', page: 'workspace', title: 'Workspace', tabs: [{ id: 'workspace', label: 'Workspace', icon: 'grid', after: 'general' }],
  intro: 'This Space: who it belongs to, how others reach it, and where it keeps projects and its own data.',
  html: (xi) => {
    const b = (t, pri, ic) => `<button type="button" class="btn${pri ? ' btn-pri' : ''}">${ic ? xi(ic) : ''}${t}</button>`;
    const kv = (k, v, btn = '') => `<div class="set-row"><div class="set-l"><b>${k}</b><span>${v}</span></div>${btn ? `<div class="set-fa">${btn}</div>` : ''}</div>`;
    const chip = (ic, t, ok) => `<span style="display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:13px;background:var(--fill-1);color:${ok ? 'var(--ok-text)' : 'var(--ink-2)'};font-size:var(--fs-meta,13px)">${xi(ic)}${t}</span>`;
    const field = (k, v, note, used) => `<div class="set-row is-stack"><div class="set-l"><b>${k}</b><span>${note}</span></div><div style="display:flex;gap:8px;width:100%"><label class="field" style="flex:1"><input value="${v}" spellcheck="false"></label>${b('Choose', 0, 'folder')}</div><span style="font-size:var(--fs-meta,13px);color:var(--ink-3)">${used}</span></div>`;
    return `<section class="set-sec">
      <div class="set-row" style="align-items:center;gap:16px;padding-top:18px;padding-bottom:18px">
        <span style="flex:none;width:48px;height:48px;border-radius:14px;display:grid;place-items:center;background:var(--fill-1);color:var(--accent)">${xi('grid')}</span>
        <div class="set-l" style="flex:1;min-width:0"><b style="font-size:var(--fs-title,17px)">Space</b><span>ID <b style="font-weight:500;color:var(--ink)">spc_7f2c91e4</b> · others paste this to share a project with you</span>
          <div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">${chip('check-circle', 'Signed in to XO', 1)}${chip('github', 'GitHub as @you', 1)}${chip('clock', 'Since 2 Nov')}</div></div>
        <div class="set-fa">${b('Copy ID', 0, 'copy')}</div>
      </div>
    </section>
    <section class="set-sec"><h3>Owner</h3>
      ${kv('You', 'The XO account this Space signs in with. Usage is reported to it.', b('Open Connectors'))}
    </section>
    <section class="set-sec"><h3>Folders</h3>
      ${field('Projects folder', '/home/coder', 'New and cloned projects go here.', '5 projects · 3.8 GB')}
      ${field('Space data folder', '/home/coder/.xo-space', 'Threads, memory, jobs and the Inbox live here.', '212 MB')}
      <div class="set-row"><div class="set-l"><b>Nothing to save</b><span>Change a folder and XO restarts its server to use it. Open threads pick up where they were.</span></div><div class="set-fa"><button type="button" class="btn btn-pri" disabled aria-disabled="true">Save and restart</button></div></div>
    </section>`;
  } };
