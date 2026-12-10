window.MOCK = { kind: 'ps', page: 'project', scroll: 'bottom', title: 'Project', tabs: [{ id: 'sharing', label: 'Sharing', icon: 'share' }, { id: 'project', label: 'Project', icon: 'folder' }],
  intro: 'Where xo-coworker lives, and removing it from this Space.',
  html: (xi) => {
    const b = (t, cls = '', ic, off) => `<button type="button" class="btn ${cls}"${off ? ' disabled aria-disabled="true"' : ''}>${ic ? xi(ic) : ''}${t}</button>`;
    const kv = (ic, k, v, btn = '') => `<div class="set-row ps-row" style="gap:12px;align-items:center"><span style="flex:none;color:var(--ink-3);display:inline-flex">${xi(ic)}</span><div class="set-l" style="flex:1"><b>${k}</b><span>${v}</span></div>${btn ? `<div class="set-fa">${btn}</div>` : ''}</div>`;
    const step = (n, done, body) => `<li style="display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-top:var(--hair) solid var(--line-soft)"><span style="flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:var(--fs-meta);font-weight:600;background:${done ? 'var(--fill-1)' : 'color-mix(in srgb,var(--danger-ink) 22%,transparent)'};color:${done ? 'var(--ok-text)' : 'var(--ink)'}">${done ? xi('check', '', 'xs') : n}</span><div style="flex:1;display:flex;flex-direction:column;gap:8px">${body}</div></li>`;
    return `<section class="set-sec"><h3>About</h3>
      ${kv('folder', 'Folder', '/home/coder/xo-coworker · 412 MB', b('Copy path', '', 'copy'))}
      ${kv('github', 'Repository', 'github.com/your-org/xo-coworker · main', b('Open', '', 'external-link'))}
      ${kv('tag', 'Project ID', 'xo-coworker · created 14 Oct')}
    </section>
    <section class="set-sec"><h3>Remove from this Space</h3>
      <div class="wt-confirm" role="alertdialog" style="display:flex;flex-direction:column;gap:4px">
        <p class="wt-q" style="margin-bottom:6px"><b>This deletes the project folder on this machine, with its threads and memory.</b> The GitHub repository and copies in other Spaces stay.</p>
        <ol style="list-style:none;margin:0;padding:0">
          ${step(1, false, `<span>Two Spaces still have access. Revoke them first, or they keep their copy and stop getting yours.</span><div class="set-fa" style="justify-content:flex-start">${b('Open Sharing', '', 'share')}${b('Check again', '', 'sync')}</div>`)}
          ${step(2, true, `<span>Its 3 worktrees go with it; none of them is in use.</span>`)}
          ${step(3, false, `<span>Type <b>xo-coworker</b> to confirm.</span><label class="field"><input placeholder="xo-coworker"></label>`)}
        </ol>
        <div class="set-fa" style="margin-top:6px">${b('Cancel')}${b('Remove project', 'btn-danger', 'delete', 1)}</div>
      </div>
    </section>`;
  } };
