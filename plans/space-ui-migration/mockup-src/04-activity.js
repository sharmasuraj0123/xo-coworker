window.MOCK = { kind: 'settings', page: 'runtimes', live: true, append: true,
  html: (xi) => {
    const sw = (on) => `<button type="button" class="switch" role="switch" aria-checked="${on}"><span class="th-track" aria-hidden="true"><span class="th-knob"></span></span></button>`;
    const tone = { ok: 'var(--ok-text)', none: 'var(--ink-3)', warn: 'var(--warn-text)' };
    const src = (mk, name, state, rest, on, t = 'ok') => `<div class="set-row"><div class="set-l"><b style="display:flex;align-items:center"><i class="agm agm-${mk}" style="margin-right:8px"></i>${name}</b><span><span style="color:${tone[t]}">${state}</span>${rest ? ` · ${rest}` : ''}</span></div>${sw(on)}</div>`;
    return `<section class="set-sec mock-anchor"><h3>Activity collection</h3>
      <p class="set-lead">XO reads each runtime's own session files, so Usage and its Sessions list stay current. Nothing leaves this machine.</p>
      <div class="set-row"><div class="set-l"><b>Collect automatically</b><span>Checks for new activity every 2 seconds. <span style="color:var(--ok-text)">Last read 2 s ago.</span></span></div>${sw(true)}</div>
      <div class="set-row"><div class="set-l"><b>Collect from</b><span>Every runtime, or only the one new chats use.</span></div><div class="rt-seg"><button type="button" role="radio" aria-checked="true">Every runtime</button><button type="button" role="radio" aria-checked="false">New chats' runtime</button></div></div>
      ${src('claude', 'Claude Code', 'Collecting', '412 sessions · ~/.claude/projects', true)}
      ${src('openai', 'Codex', 'Collecting', '96 sessions · ~/.codex/sessions', true)}
      ${src('grok', 'Grok Build', 'Paused', '11 sessions kept; new ones aren\'t read', false, 'none')}
      ${src('antigravity', 'Antigravity', 'No session folder found', 'it appears once Antigravity has run here', false, 'warn')}
    </section>`;
  } };
