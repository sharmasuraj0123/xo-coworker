window.MOCK = { kind: 'main', rail: { label: 'Inbox', icon: 'inbox', badge: 3, active: true }, target: 'main', replace: false,
  html: (xi) => {
    const tile = (ic) => `<span class="au-tile" data-au-k="${ic}" aria-hidden="true">${xi(ic)}</span>`;
    const row = (t, ic, name, line, act) => `<li class="au-row"><span class="au-t">${t}</span>${tile(ic)}<span class="au-n"><b>${name}</b><small>${line}</small></span>${act}<button type="button" class="au-more">${xi('more')}</button></li>`;
    const b = (t, cls = '') => `<button type="button" class="btn ${cls}">${t}</button>`;
    return `<div class="au-page" style="max-width:860px;margin:0 auto;padding:48px 24px"><header class="au-top"><div><h1>Inbox</h1><p>What came from outside your threads: people, other Spaces, GitHub, your apps and this machine.</p></div>${b(xi('retry') + 'Check now')}</header>
      <div class="rt-seg au-tabs"><button type="button" role="radio" aria-checked="true">Open<i>7</i></button><button type="button" role="radio" aria-checked="false">Done</button></div>
      <div class="au-body"><h2 class="au-day">Needs you<span>one action each; gone once you act</span></h2><ul class="au-list">
        ${row('10:12', 'share', '3 new commits in xo-coworker from spc_a81d', '<span>Sharing</span>', b('Apply', 'btn-pri'))}
        ${row('09:40', 'github', 'Issue #412 in xo-space: login loop after update', '<span>GitHub</span>', b('Start a thread'))}
        ${row('08:05', 'mail', 'Gmail stopped syncing: signed out', '<span>Connectors</span>', b('Reconnect'))}
      </ul><h2 class="au-day">Worth knowing<span>no badge; clears after a week</span></h2><ul class="au-list">
        ${row('09:00', 'mail', 'Gmail · 6 unread since 9:00', '<span>Apps you use</span>', b('Open'))}
        ${row('08:30', 'calendar', 'Calendar · 2 meetings today', '<span>Apps you use</span>', b('Open'))}
        ${row('Wed', 'terminal', 'npm audit on xo-coworker failed twice', '<span>Automations</span>', b('See runs'))}
        ${row('Wed', 'github', 'Issue #398 closed in xo-space', '<span>GitHub</span>', b('Open'))}
      </ul></div></div>`;
  } };
