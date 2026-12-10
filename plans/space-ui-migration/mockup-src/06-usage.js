window.MOCK = { kind: 'settings', page: 'usage', title: 'Usage',
  html: (xi) => {
    const th = (t, r) => `<th style="text-align:${r ? 'right' : 'left'};font-weight:500;color:var(--ink-3);padding:8px 10px;border-bottom:1px solid var(--line, var(--hair));white-space:nowrap">${t}</th>`;
    const td = (t, r) => `<td style="text-align:${r ? 'right' : 'left'};padding:10px;border-bottom:1px solid var(--line-soft, var(--hair));white-space:nowrap;font-variant-numeric:tabular-nums">${t}</td>`;
    const rows = [
      ['Today 10:02', 'xo-coworker', 'claude', 'Opus 5.5', '18.4M', '$9.12', '41', '3'],
      ['Today 09:47', 'xo-space', 'openai', 'GPT-5.5', '6.1M', '$2.40', '22', '0'],
      ['Today 09:15', 'xo-coworker', 'claude', 'Opus 5.5', '11.9M', '$5.88', '30', '2'],
      ['Yesterday 18:30', 'xo-swarm', 'claude', 'Sonnet 5.5', '3.3M', '$0.96', '14', '1'],
      ['Yesterday 16:05', 'xo-space', 'grok', 'Grok 5', '1.2M', '$0.31', '9', '0'],
      ['Yesterday 11:40', 'lost+found', 'antigravity', 'Gemini 3.5', '0.4M', '—', '6', '0'],
    ];
    const tr = (r) => `<tr>${td(r[0])}${td(r[1])}${td(`<i class="agm agm-${r[2]}" style="margin-right:6px"></i>${r[3]}`)}${td(r[4], 1)}${td(r[5], 1)}${td(r[6], 1)}${td(r[7], 1)}</tr>`;
    return `<div class="us-head"><div class="rt-seg"><button type="button" role="radio" aria-checked="false">Overview</button><button type="button" role="radio" aria-checked="true">Sessions</button><button type="button" role="radio" aria-checked="false">Trends</button></div><div class="rt-seg us-range"><button type="button" role="radio" aria-checked="true">7 days</button><button type="button" role="radio" aria-checked="false">30 days</button><button type="button" role="radio" aria-checked="false">90 days</button></div></div>
    <div style="display:flex;gap:12px;align-items:center;margin:16px 0 8px"><label class="field" style="flex:1"><input placeholder="Search sessions by project, model or prompt"></label><button type="button" class="btn">${xi('download')}Export CSV</button></div>
    <table style="width:100%;border-collapse:collapse;font-size:var(--fs-meta, 13px)"><thead><tr>${th('Started')}${th('Project')}${th('Model')}${th('Tokens', 1)}${th('Cost', 1)}${th('Turns', 1)}${th('Sub-agents', 1)}</tr></thead><tbody>${rows.map(tr).join('')}</tbody></table>
    <p class="set-note" style="margin-top:12px">508 sessions in 7 days · a row opens the session: its turns, tools, sub-agents and token breakdown.</p>`;
  } };
