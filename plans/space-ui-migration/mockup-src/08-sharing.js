window.MOCK = { kind: 'ps', page: 'sharing', title: 'Sharing', tabs: [{ id: 'sharing', label: 'Sharing', icon: 'share' }, { id: 'project', label: 'Project', icon: 'folder' }],
  intro: 'Who else works on xo-coworker from their own Space, and the commits they send you. Checked 2 min ago.',
  html: (xi) => {
    const b = (t, cls = '') => `<button type="button" class="btn ${cls}">${t}</button>`;
    const row = (k, v, btn) => `<div class="set-row ps-row"><div class="set-l"><b>${k}</b><span>${v}</span></div><div class="set-fa">${btn}</div></div>`;
    return `<section class="set-sec"><h3>Waiting to apply</h3>
      ${row('3 new commits from spc_a81d…', '"Fix login loop", "Add retry to fetch", and one more · on main', b('See commits') + b('Apply', 'btn-pri'))}
    </section>
    <section class="set-sec"><h3>People with access</h3>
      ${row('spc_a81d03f2', 'Joined 2 Dec · last fetched 10 min ago', b('Revoke'))}
      ${row('spc_55c0e9b1', 'Invited 8 Dec · hasn\'t fetched yet', b('Revoke'))}
    </section>
    <section class="set-sec"><h3>Share with another Space</h3>
      <div class="set-row ps-row"><label class="field" style="flex:1"><input placeholder="Their Space ID, e.g. spc_7f2c91e4"></label><div class="set-fa">${b('Share', 'btn-pri')}</div></div>
      <p class="set-note">They get the project and its history. Nothing of yours changes until you apply what they send.</p>
    </section>
    <section class="set-sec"><h3>Recent activity</h3>
      <ul class="wt-list">
        <li class="wt-row"><div class="wt-main"><b>spc_a81d fetched 3 commits</b><span class="wt-s">10 min ago</span></div></li>
        <li class="wt-row"><div class="wt-main"><b>You shared with spc_55c0</b><span class="wt-s">8 Dec</span></div></li>
        <li class="wt-row"><div class="wt-main"><b>Fetch failed: spc_a81d was offline</b><span class="wt-s is-warn">7 Dec · it worked on the next check</span></div></li>
      </ul>
    </section>`;
  } };
