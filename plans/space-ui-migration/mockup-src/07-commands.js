window.MOCK = { kind: 'main', go: 'Automations', target: '.au-body',
  html: (xi) => {
    const tile = (ic) => `<span class="au-tile" data-au-k="${ic}" aria-hidden="true">${xi(ic)}</span>`;
    const res = (cls, ic, w) => `<span class="au-r ${cls}">${xi(ic)}${w}</span>`;
    const row = (t, ic, name, line, r) => `<li class="au-row"><button type="button" class="au-open"></button><span class="au-t">${t}</span>${tile(ic)}<span class="au-n"><b>${name}</b><small>${line}</small></span>${r}<button type="button" class="au-more">${xi('more')}</button></li>`;
    const cmd = (w) => `<span style="display:inline-flex;align-items:center;gap:4px;padding:0 6px;border-radius:6px;background:var(--fill-1);font-size:11px;margin-right:6px">${xi('terminal')}Command</span>${w}`;
    return `<h2 class="au-day">Today<span>Thursday 10 December</span></h2><ul class="au-list">
      ${row('16:00', 'terminal', 'Back up the Space data folder', cmd('<span>Every day</span><span>xo-swarm</span>'), res('is-ok', 'check-circle', 'Done · 4 s'))}
      ${row('17:00', 'sparkles', 'Summarise new GitHub issues', '<span>Every day</span><span>xo-space</span>', res('is-ok', 'check-circle', 'Nothing new'))}
      ${row('18:00', 'terminal', 'npm audit on xo-coworker', cmd('<span>Every hour</span><span>xo-coworker</span>'), res('is-err', 'x-circle', 'Failed · exit 1'))}
      </ul><h2 class="au-day">Tomorrow<span>Friday 11 December</span></h2><ul class="au-list">
      ${row('07:00', 'terminal', 'Prune old worktrees', cmd('<span>Weekdays</span><span>xo-coworker</span>'), res('', 'clock', 'Not run yet'))}
      ${row('09:00', 'sparkles', 'Morning brief', '<span>Weekdays</span><span>Workspace</span>', res('is-need', 'check-circle', 'Found 3 things'))}
      </ul>`;
  },
  after: async (xi, sleep) => {
    const lead = document.querySelector('.au-top p'); if (lead) lead.textContent = 'Agents and commands that run on their own, in your projects.';
    const btn = [...document.querySelectorAll('button')].find(b => /Create automation/.test(b.textContent));
    if (btn) btn.insertAdjacentHTML('afterend', `<div class="au-menu" style="position:absolute;right:0;top:calc(100% + 6px);min-width:260px;z-index:5;padding:6px;border-radius:12px;background:var(--fill-2, var(--fill-1));box-shadow:var(--e2);display:flex;flex-direction:column"><button type="button" class="btn" style="justify-content:flex-start;background:transparent">${xi('sparkles')}An agent, with a prompt</button><button type="button" class="btn" style="justify-content:flex-start;background:var(--hover-fill)">${xi('terminal')}A command, run on this machine</button></div>`);
    if (btn) btn.parentElement.style.position = 'relative';
  } };
