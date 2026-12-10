window.MOCK = { kind: 'settings', page: 'secrets', title: 'Secrets', tabs: [{ id: 'workspace', label: 'Workspace', icon: 'grid', after: 'general' }, { id: 'secrets', label: 'Secrets', icon: 'key', after: 'accounts' }], rename: [['accounts', 'Connectors', 'plug']],
  intro: 'Keys your agents and tools read, kept on this machine. A saved value never shows again; only its last four characters do.',
  html: (xi) => {
    const b = (t, cls = '', ic) => `<button type="button" class="btn ${cls}">${ic ? xi(ic) : ''}${t}</button>`;
    const mark = (k) => k.startsWith('agm-') ? `<i class="agm ${k}"></i>` : xi(k);
    const pill = (t, warn) => `<span style="display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:6px;background:var(--fill-1);color:${warn ? 'var(--warn-text)' : 'var(--ink-2)'};font-size:var(--fs-meta);letter-spacing:.02em">${t}</span>`;
    const row = (k, prev, usedIc, used, when, set = true) => `<li class="wt-row" style="align-items:center;gap:14px">
      <span style="flex:none;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:var(--fill-1);color:var(--ink-2)">${mark(usedIc)}</span>
      <div class="wt-main" style="flex:1;min-width:0"><b style="display:flex;align-items:center;gap:10px">${k}${pill(set ? prev : 'Not set', !set)}</b><span class="wt-s${set ? '' : ' is-warn'}">${used}${when ? ' · ' + when : ''}</span></div>
      <div class="set-fa">${set ? b('Replace') + b('Remove') : b('Add value', 'btn-pri')}</div></li>`;
    return `<div style="display:flex;gap:12px;align-items:center;margin-bottom:4px"><label class="field" style="flex:1"><input placeholder="Find a secret"></label>${b('Add secret', 'btn-pri', 'plus')}</div>
    <section class="set-sec"><h3>New secret</h3>
      <div class="set-row is-stack" style="gap:12px">
        <div style="display:grid;grid-template-columns:1fr 1.4fr;gap:12px;width:100%">
          <label class="field"><input value="SLACK_BOT_TOKEN" aria-label="Name"></label>
          <label class="field"><input type="password" value="xoxb-1234567890-abcdefghij" aria-label="Value"></label></div>
        <div style="display:flex;justify-content:space-between;align-items:center;width:100%"><span style="color:var(--ink-3);font-size:var(--fs-meta)">Capitals, digits and underscores. Agents read it as an environment variable.</span><div class="set-fa">${b('Cancel')}${b('Save', 'btn-pri')}</div></div>
      </div>
    </section>
    <section class="set-sec"><h3>Saved · 5</h3><ul class="wt-list">
      ${row('ANTHROPIC_API_KEY', 'sk-ant-…3f2a', 'agm-claude', 'Claude Code reads it', '')}
      ${row('OPENAI_API_KEY', 'sk-…9c1e', 'agm-openai', 'Codex reads it', '')}
      ${row('XO_API_KEY', 'xo_…77d0', 'xo-mark', 'Reports usage to your XO account', '')}
      ${row('COMPOSIO_API_KEY', 'ak_…3f2a', 'plug', 'Connectors › Apps you use', '')}
      ${row('STRIPE_SECRET_KEY', 'sk_live_…a91b', 'key', 'No runtime reads it yet', '')}
    </ul></section>
    <section class="set-sec"><h3>Expected, not set</h3><ul class="wt-list">
      ${row('GITHUB_PAT', '', 'github', 'Only needed if you skip GitHub sign-in in Connectors', '', false)}
    </ul></section>`;
  } };
