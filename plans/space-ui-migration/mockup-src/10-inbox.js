window.MOCK = { kind: 'main', rail: { label: 'Inbox', icon: 'inbox', badge: 3, active: true }, target: 'main', replace: false,
  html: (xi) => {
    const tile = (ic) => ic.startsWith('img:') ? `<span class="au-tile" aria-hidden="true" style="background:var(--fill-1)"><img src="${window.APP_MARKS[ic.slice(4)]}" alt="" style="width:18px;height:18px;object-fit:contain"></span>` : `<span class="au-tile" data-au-k="${ic}" aria-hidden="true">${xi(ic)}</span>`;
    const b = (t, cls = '', ic) => `<button type="button" class="btn ${cls}">${ic ? xi(ic) : ''}${t}</button>`;
    const row = (t, ic, name, line, act, quote) => `<li class="au-row"><span class="au-t">${t}</span>${tile(ic)}<span class="au-n"><b>${name}</b><small>${line}</small>${quote ? `<small style="display:block;margin-top:4px;color:var(--ink-3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${quote}</small>` : ''}</span>${act}<button type="button" class="au-more" aria-label="More">${xi('more')}</button></li>`;
    const chip = (t, on, n) => `<button type="button" class="btn" style="height:28px;padding:0 12px;border-radius:14px;${on ? 'background:var(--hover-fill);color:var(--ink)' : 'background:transparent;color:var(--ink-3)'}">${t}${n ? `<span style="margin-left:2px;color:var(--ink-3)">${n}</span>` : ''}</button>`;
    return `<div class="au-page" style="max-width:860px;margin:0 auto;padding:48px 24px"><header class="au-top" style="display:flex;justify-content:space-between;align-items:flex-start;gap:24px;width:100%;max-width:none"><div style="min-width:0;flex:1"><h1>Inbox</h1><p>What reached you from outside your threads: other Spaces, GitHub, your apps and this machine.</p></div><div style="display:flex;gap:8px;flex:none">${b('Check now', '', 'sync')}${b('Mark all done', '', 'check')}</div></header>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:8px"><div class="rt-seg au-tabs" style="margin:0"><button type="button" role="radio" aria-checked="true">Open<i>7</i></button><button type="button" role="radio" aria-checked="false">Done</button></div>
      <div style="display:flex;gap:2px;align-items:center">${chip('All', 1)}${chip('Sharing', 0, 1)}${chip('GitHub', 0, 2)}${chip('Apps', 0, 3)}${chip('Automations', 0, 1)}</div></div>
      <div class="au-body"><h2 class="au-day">Needs you<span>3 · each goes once you act on it</span></h2><ul class="au-list">
        ${row('10:12', 'share', '3 commits for xo-coworker from spc_a81d', '<span>Sharing</span><span>xo-coworker</span>', b('Apply', 'btn-pri'), 'Fix login loop after update · Add retry to fetch · Tidy the sharing status line')}
        ${row('09:40', 'github', 'Issue #412: login loop after update', '<span>GitHub</span><span>xo-space</span>', b('Start a thread'), 'After updating to 1d90251 the sign-in page redirects back to itself...')}
        ${row('08:05', 'img:gmail', 'Gmail stopped syncing: signed out', '<span>Connectors</span><span>Apps you use</span>', b('Reconnect'))}
      </ul><h2 class="au-day">Worth knowing<span>no badge · clears after a week</span></h2><ul class="au-list">
        ${row('09:00', 'img:gmail', '6 unread emails since 9:00', '<span>Gmail</span><span>work account</span>', b('Open'))}
        ${row('08:30', 'img:googlecalendar', '2 meetings today, first at 11:00', '<span>Google Calendar</span>', b('Open'))}
        ${row('Wed', 'terminal', 'npm audit failed twice in a row', '<span>Automations</span><span>xo-coworker</span>', b('See runs'))}
        ${row('Wed', 'github', 'Issue #398 closed', '<span>GitHub</span><span>xo-space</span>', b('Open'))}
      </ul></div></div>`;
  } };
