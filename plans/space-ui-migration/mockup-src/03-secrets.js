window.MOCK = { kind: 'settings', page: 'secrets', title: 'Secrets', tabs: [{ id: 'workspace', label: 'Workspace', icon: 'grid', after: 'general' }, { id: 'secrets', label: 'Secrets', icon: 'key', after: 'accounts' }], rename: [['accounts', 'Connectors', 'plug']],
  intro: 'Keys your agents and tools read, kept on this machine. Once saved, a value never shows again.',
  html: (xi) => {
    const b = (t, cls = '') => `<button type="button" class="btn ${cls}">${t}</button>`;
    const row = (k, used, set = true) => `<li class="wt-row"><div class="wt-main"><b>${k}</b><span class="wt-s${set ? '' : ' is-warn'}">${set ? 'Saved · ' : 'Not set · '}${used}</span></div><div class="set-fa">${set ? b('Replace') + b('Remove') : b('Add value')}</div></li>`;
    return `<div class="us-head" style="display:flex;justify-content:space-between;align-items:center"><p class="set-lead">Five secrets saved.</p>${b(xi('plus') + 'Add secret', 'btn-pri')}</div>
    <section class="set-sec"><h3>Add a secret</h3>
      <div class="set-row is-stack"><div style="display:grid;grid-template-columns:1fr 1.4fr;gap:12px;width:100%">
        <div class="set-l"><b>Name</b><label class="field"><input value="SLACK_BOT_TOKEN"></label></div>
        <div class="set-l"><b>Value</b><label class="field"><input placeholder="Paste the value; it is hidden once saved"></label></div></div>
        <div class="set-fa" style="margin-top:8px">${b('Cancel')}${b('Save secret', 'btn-pri')}</div></div>
    </section>
    <section class="set-sec"><h3>Saved</h3><ul class="wt-list">
      ${row('ANTHROPIC_API_KEY', 'used by Claude Code')}
      ${row('OPENAI_API_KEY', 'used by Codex')}
      ${row('XO_API_KEY', 'reports usage to your XO account')}
      ${row('COMPOSIO_API_KEY', 'used by Connectors › Apps you use')}
      ${row('STRIPE_SECRET_KEY', 'not used by any runtime')}
      ${row('GITHUB_PAT', 'GitHub signs in with Connectors instead', false)}
    </ul></section>`;
  } };
