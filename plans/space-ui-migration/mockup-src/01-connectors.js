window.MOCK = { kind: 'settings', page: 'accounts', title: 'Connectors', rename: [['accounts', 'Connectors', 'plug']],
  intro: 'The services and apps XO works with for you. Each signs in once, for the whole Space.',
  html: (xi) => {
    const NOKEY = false;
    const logo = (ic) => ic.startsWith('img:') ? `<img src="${window.APP_MARKS[ic.slice(4)]}" alt="" style="width:16px;height:16px;object-fit:contain;vertical-align:-3px">` : ic.startsWith('mask:') ? `<span style="display:inline-block;width:15px;height:15px;vertical-align:-2px;background:currentColor;-webkit-mask:url('${window.APP_MARKS[ic.slice(5)]}') center/contain no-repeat;mask:url('${window.APP_MARKS[ic.slice(5)]}') center/contain no-repeat"></span>` : xi(ic);
    const svc = (ic, name, line, btns, cls = 't-ok') => `<div class="set-row acct"><div class="acct-top"><div class="set-l"><b><span class="acct-ic">${logo(ic)}</span>${name}</b><span class="acct-s ${cls}">${line}</span></div><div class="set-fa">${btns}</div></div></div>`;
    const b = (t, pri, off) => `<button type="button" class="btn${pri ? ' btn-pri' : ''}"${off ? ' disabled aria-disabled="true"' : ''}>${t}</button>`;
    const mark = (id) => `<img src="${window.APP_MARKS[id]}" alt="" style="width:22px;height:22px;object-fit:contain;flex:none">`;
    const tile = (id, name, state, meta, btns, on) => `<div class="rt-card"${NOKEY ? ' aria-disabled="true"' : ''} style="list-style:none;display:flex;flex-direction:column;gap:6px${NOKEY ? ';opacity:var(--opacity-muted);pointer-events:none' : ''}"><div class="rt-top"><div class="rt-hd" style="display:flex;align-items:center;gap:10px">${mark(id)}<b style="white-space:nowrap">${name}</b></div></div><p class="rt-sub t-none">${state ? `<span style="color:var(${on ? '--ok-text' : '--ink-2'})">${state}</span> · ` : ''}${meta}</p><div class="set-fa" style="justify-content:flex-start">${btns}</div></div>`;
    const apps = [
      ['gmail', 'Gmail', 'On here', '1 account · 12 of 40 actions allowed · checks every 15 min', 'Email and inbox', 1],
      ['slack', 'Slack', 'On here', '1 account · 8 of 31 actions allowed', 'Channels and team messages', 1],
      ['googlecalendar', 'Google Calendar', 'On here', '1 account · read only', 'Events and calendars', 1],
      ['notion', 'Notion', 'Off here', 'Connected on your Composio account, not used in this Space', 'Notes, pages and databases', 2],
      ['googledocs', 'Google Docs', 'Not connected', 'Documents and text', 'Documents and text', 0],
      ['googlesheets', 'Google Sheets', 'Not connected', 'Spreadsheets and data', 'Spreadsheets and data', 0],
      ['googleslides', 'Google Slides', 'Not connected', 'Presentations and slides', 'Presentations and slides', 0],
      ['googlemeet', 'Google Meet', 'Not connected', 'Meetings and recordings', 'Meetings and recordings', 0],
      ['figma', 'Figma', 'Not connected', 'Design files and comments', 'Design files and comments', 0],
      ['telegram', 'Telegram', 'Not connected', 'Bot messages and chats', 'Bot messages and chats', 0],
    ];
    const grid = apps.map(([id, name, state, meta, desc, k]) => NOKEY
      ? tile(id, name, '', desc, b('Connect', 0, 1))
      : tile(id, name, k ? state : '', meta, k === 1 ? b('Actions') + b('Checking') : k === 2 ? b('Turn on here') : b('Connect', 1), k === 1)).join('');
    const key = NOKEY
      ? svc('key', 'Composio key', 'Not set. Add your Composio API key to connect the apps below.', b('Add key', 1), 't-warn')
      : svc('key', 'Composio key', 'Saved on this machine, ending 3f2a.', b('Replace') + b('Remove'));
    return `<section class="set-sec"><h3>Services</h3>
      ${svc('github', 'GitHub', 'Signed in as @you. XO clones private repositories and deploys to Launchpad with it.', b('Sign in again') + b('Sign out'))}
      ${svc('mask:vercel', 'Vercel', 'Not connected. Sign in, or paste a token, to let agents deploy previews.', b('Paste a token') + b('Sign in', 1), 't-none')}
      ${svc('wand', 'MagicPath', 'Connected as design@your-team. Its skill and command line are installed.', b('Sign out'))}
      ${svc('img:gdrive', 'Google Drive', 'Two accounts: <b>work</b>, <b>personal</b>. Agents read and write files through them.', b('Manage') + b('Add account'))}
      ${svc('img:onedrive', 'OneDrive', 'Not connected.', b('Add account'), 't-none')}
    </section>
    <section class="set-sec mock-anchor"><h3>Apps you use</h3>
      <p class="set-lead">Gmail, Slack, Notion and the rest, through Composio. Agents use only the actions you allow, and an app can bring new mail or messages to your Inbox.</p>
      ${key}
      ${NOKEY ? '<p class="set-lead" style="margin-top:12px">These apps can be picked once a Composio key is saved.</p>' : ''}
      <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:12px">${grid}</div>
    </section>`;
  } };
