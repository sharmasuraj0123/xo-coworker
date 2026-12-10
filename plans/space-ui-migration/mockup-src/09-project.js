window.MOCK = { kind: 'ps', page: 'project', title: 'Project', tabs: [{ id: 'sharing', label: 'Sharing', icon: 'share' }, { id: 'project', label: 'Project', icon: 'folder' }],
  intro: 'Where xo-coworker lives, and removing it from this Space.',
  html: (xi) => {
    const kv = (k, v, btn = '') => `<div class="set-row ps-row"><div class="set-l"><b>${k}</b><span>${v}</span></div>${btn ? `<div class="set-fa">${btn}</div>` : ''}</div>`;
    return `<section class="set-sec"><h3>About</h3>
      ${kv('Folder', '<b style="font-weight:500">/home/coder/xo-coworker</b>', '<button type="button" class="btn">Copy</button>')}
      ${kv('Repository', 'github.com/your-org/xo-coworker · default branch main', '<button type="button" class="btn">Open</button>')}
      ${kv('Project ID', '<b style="font-weight:500">xo-coworker</b> · created 14 Oct')}
    </section>
    <section class="set-sec"><h3>Remove from this Space</h3>
      <div class="wt-confirm" role="alertdialog" style="display:flex;flex-direction:column;gap:12px">
        <p class="wt-q"><b>Delete the project folder on this machine.</b> Its GitHub repository and any copies in other Spaces stay. Threads and memory go with it.</p>
        <p class="wt-q t-warn">Two Spaces still have access. Revoke them first, or they keep their copy and stop getting yours.</p>
        <p class="wt-q">Type <b>xo-coworker</b> to confirm.</p><label class="field"><input placeholder="xo-coworker"></label>
        <div class="set-fa"><button type="button" class="btn">Check access again</button><button type="button" class="btn btn-danger" disabled>Remove project</button></div>
      </div>
    </section>`;
  }, scroll: '.wt-confirm' };
