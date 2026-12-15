window.MOCK = { kind: 'ps', scroll: 'bottom', page: 'sharing', title: 'Sharing', tabs: [{ id: 'sharing', label: 'Sharing', icon: 'share' }, { id: 'project', label: 'Project', icon: 'folder' }],
  intro: 'Other Spaces that work on xo-coworker, and the commits they send you. Nothing of yours changes until you apply.',
  html: (xi) => {
    const b = (t, cls = '', ic) => `<button type="button" class="btn ${cls}">${ic ? xi(ic) : ''}${t}</button>`;
    const av = (t, hue) => `<span style="flex:none;width:32px;height:32px;border-radius:50%;display:grid;place-items:center;font-weight:600;font-size:var(--fs-meta);color:var(--ink);background:color-mix(in srgb,var(--${hue}) 28%,var(--fill-1))">${t}</span>`;
    const commit = (msg, when) => `<li style="display:flex;justify-content:space-between;gap:12px;padding:6px 0;border-top:var(--hair) solid var(--line-soft)"><span style="display:flex;gap:8px;align-items:center;min-width:0">${xi('branch')}<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${msg}</span></span><span style="color:var(--ink-3);white-space:nowrap">${when}</span></li>`;
    const member = (a, hue, id, line, btn) => `<li class="wt-row" style="align-items:center;gap:12px">${av(a, hue)}<div class="wt-main" style="flex:1"><b>${id}</b><span class="wt-s">${line}</span></div><div class="set-fa">${btn}</div></li>`;
    return `<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:4px;color:var(--ink-3);font-size:var(--fs-meta)"><span style="display:inline-flex;gap:6px;align-items:center"><span class="t-ok" style="display:inline-flex">${xi('check-circle')}</span>Checked 2 min ago</span>${b('Check now', '', 'sync')}</div>
    <section class="set-sec"><h3>Waiting to apply</h3>
      <div class="set-row is-stack" style="gap:10px">
        <div style="display:flex;align-items:center;gap:12px;width:100%">${av('A8', 'accent')}<div class="set-l" style="flex:1"><b>3 commits from spc_a81d03f2</b><span>On main · they fetched your latest first, so these apply cleanly</span></div><div class="set-fa">${b('Apply 3', 'btn-pri')}</div></div>
        <ul style="list-style:none;margin:0 0 0 44px;padding:0;width:calc(100% - 44px);font-size:var(--fs-meta)">${commit('Fix login loop after update', '10:04')}${commit('Add retry to fetch', '09:58')}${commit('Tidy the sharing status line', '09:51')}</ul>
      </div>
    </section>
    <section class="set-sec"><h3>Spaces with access · 2</h3><ul class="wt-list">
      ${member('A8', 'accent', 'spc_a81d03f2', 'Since 2 Dec · fetched 10 min ago', b('Revoke'))}
      ${member('55', 'warn-text', 'spc_55c0e9b1', 'Invited 8 Dec · hasn\'t fetched yet', b('Revoke'))}
    </ul></section>
    <section class="set-sec"><h3>Share with another Space</h3>
      <div class="set-row" style="gap:12px"><label class="field" style="flex:1"><input placeholder="Paste their Space ID, e.g. spc_7f2c91e4"></label><div class="set-fa">${b('Share', 'btn-pri', 'share')}</div></div>
      <p class="set-note">They get the project and its history. Their Space ID is on their Settings › Workspace.</p>
    </section>
    <section class="set-sec mock-bottom"><h3>Recent activity</h3><ul class="wt-list">
      <li class="wt-row" style="gap:12px"><span class="t-ok" style="display:inline-flex">${xi('download')}</span><div class="wt-main" style="flex:1"><b>spc_a81d fetched 3 commits</b><span class="wt-s">Today 10:12</span></div></li>
      <li class="wt-row" style="gap:12px"><span style="display:inline-flex;color:var(--ink-3)">${xi('share')}</span><div class="wt-main" style="flex:1"><b>You shared with spc_55c0</b><span class="wt-s">8 Dec</span></div></li>
      <li class="wt-row" style="gap:12px"><span class="t-warn" style="display:inline-flex">${xi('warning')}</span><div class="wt-main" style="flex:1"><b>A fetch from spc_a81d failed: their Space was offline</b><span class="wt-s">7 Dec · the next check worked</span></div></li>
    </ul></section>`;
  } };
