window.MOCK = { kind: 'settings', page: 'accounts', title: 'Connectors', rename: [['accounts', 'Connectors', 'plug']],
  intro: 'The services and apps XO works with for you. Each signs in once, for the whole Space.',
  html: (xi) => {
    const svc = (ic, name, line, btns, cls = 't-ok') => `<div class="set-row acct"><div class="acct-top"><div class="set-l"><b><span class="acct-ic">${xi(ic)}</span>${name}</b><span class="acct-s ${cls}">${line}</span></div><div class="set-fa">${btns}</div></div></div>`;
    const b = (t, pri) => `<button type="button" class="btn${pri ? ' btn-pri' : ''}">${t}</button>`;
    const tile = (name, state, meta, btns, on) => `<div class="rt-card" style="list-style:none;display:flex;flex-direction:column;gap:6px"><div class="rt-top"><div class="rt-hd"><b>${name}</b></div><div class="rt-acts"><span class="rt-pill ${on ? 't-ok' : ''}">${state}</span></div></div><p class="rt-sub t-none">${meta}</p><div class="set-fa" style="justify-content:flex-start">${btns}</div></div>`;
    return `<section class="set-sec"><h3>Services</h3>
      ${svc('github', 'GitHub', 'Signed in as @you. XO clones private repositories and deploys to Launchpad with it.', b('Sign in again') + b('Sign out'))}
      ${svc('deploy', 'Vercel', 'Not connected. Sign in, or paste a token, to let agents deploy previews.', b('Paste a token') + b('Sign in', 1), 't-none')}
      ${svc('wand', 'MagicPath', 'Connected as design@your-team. Its skill and command line are installed.', b('Sign out'))}
      ${svc('cloud', 'Google Drive', 'Two accounts: <b>work</b>, <b>personal</b>. Agents read and write files through them.', b('Manage') + b('Add account'))}
      ${svc('cloud', 'OneDrive', 'Not connected.', b('Add account'), 't-none')}
    </section>
    <section class="set-sec"><h3>Apps you use</h3>
      <p class="set-lead">Gmail, Slack, Notion and the rest, through Composio. Agents use only the actions you allow, and an app can bring new mail or messages to your Inbox.</p>
      ${svc('key', 'Composio key', 'Saved on this machine, ending 3f2a.', b('Replace') + b('Remove'))}
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px">
        ${tile('Gmail', 'On here', '1 account · 12 of 40 actions allowed · checks every 15 min', b('Actions') + b('Checking'), 1)}
        ${tile('Slack', 'On here', '1 account · 8 of 31 actions allowed · not checked', b('Actions') + b('Checking'), 1)}
        ${tile('Google Calendar', 'On here', '1 account · read only', b('Actions') + b('Checking'), 1)}
        ${tile('Notion', 'Off here', 'Connected on your Composio account, not used in this Space', b('Turn on here'))}
        ${tile('Linear', 'Not connected', 'Issues and projects', b('Connect', 1))}
        ${tile('HubSpot', 'Not connected', 'Contacts, deals and notes', b('Connect', 1))}
      </div>
    </section>`;
  } };
