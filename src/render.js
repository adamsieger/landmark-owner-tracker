// HTML for the owner tracker, admin and fallback pages.
import { OR_CONTACTS } from './model.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>';
const PHONE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>';
const MAIL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg>';
const ALERT = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#8A4B00" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v6"/><path d="M12 16.5v.5"/></svg>';

const CSS = `
:root{--navy:#0E1A2B;--blue:#0B65A6;--sky:#2A92D3;--ice:#6CC0F0;--bg:#F4F6F9;--ink:#1A1F29;--muted:#5A6270;--soft:#6B7380;--line:#E3E7ED;--amber:#8A4B00;--amberbg:#FDF0DC;--amberline:#F2D3A2}
*{box-sizing:border-box}
html,body{margin:0;background:var(--bg);color:var(--ink);font-family:Lato,'Helvetica Neue',Arial,sans-serif;-webkit-text-size-adjust:100%}
.wrap{max-width:480px;margin:0 auto;min-height:100vh;background:var(--bg);display:flex;flex-direction:column}
.logo{background:#fff;padding:18px 24px 14px;display:flex;justify-content:center;border-bottom:1px solid var(--line)}
.logo img{width:150px;height:auto;display:block}
.hero{background:var(--navy);padding:26px 24px 24px;color:#fff}
.eyebrow{margin:0;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:var(--ice);font-weight:700}
h1,h2,.serif{font-family:Cinzel,'Trajan Pro',Georgia,serif;font-weight:600}
h1{margin:6px 0 0;font-size:26px;line-height:1.25}
.addr{margin:4px 0 0;font-size:15px;color:#C9D3E0}
.now{margin:16px 0 0;font-size:13px;color:#C9D3E0}
.headline{margin:2px 0 0;font-size:22px;line-height:1.3}
.phases{display:grid;gap:6px;margin-top:16px}
.phase .bar{height:6px;border-radius:3px;background:#2C3A4F}
.phase.done .bar{background:var(--sky)} .phase.active .bar{background:var(--ice)}
.phase p{margin:6px 0 0;font-size:12px;font-weight:700;letter-spacing:.04em;color:#7D8AA0}
.phase.done p,.phase.active p{color:#fff}
.ask{margin:20px 24px 0;background:var(--amberbg);border:1px solid var(--amberline);border-radius:12px;padding:14px 16px;display:flex;gap:12px}
.ask svg{flex-shrink:0;margin-top:1px}
.ask p{margin:0;color:#6B3A00;font-size:14px;line-height:1.5}
.ask .t{font-size:15px;font-weight:700;margin-bottom:2px}
.askitem{margin-top:4px}.askitem+.askitem{margin-top:12px;padding-top:12px;border-top:1px solid var(--amberline)}
.act{margin-top:10px;height:44px;border-radius:10px;border:1.5px solid var(--amber);color:var(--amber);background:#fff;text-decoration:none;display:flex;align-items:center;justify-content:center;gap:8px;font-size:15px;font-weight:700}
.act.solid{background:var(--blue);border-color:var(--blue);color:#fff}
.ask ul{margin:4px 0 0;padding-left:18px;color:#6B3A00;font-size:14px;line-height:1.5}
.section{padding:24px 24px 4px}
.sechead{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:16px}
.sechead h2{margin:0;font-size:16px;letter-spacing:.05em;color:var(--navy)}
.sechead span{font-size:13px;color:var(--muted)}
.step{display:flex;gap:14px}
.rail{display:flex;flex-direction:column;align-items:center;width:28px;flex-shrink:0}
.dot{width:28px;height:28px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;justify-content:center}
.dot.done{background:var(--blue)}
.dot.current{background:#fff;border:2.5px solid var(--sky)} .dot.current i{width:10px;height:10px;border-radius:50%;background:var(--sky)}
.dot.current.owner{border-color:#C26A00} .dot.current.owner i{background:#C26A00}
.dot.upcoming{background:#fff;border:1.5px solid #C3CAD4}
.line{width:2px;flex-grow:1;min-height:18px;background:#DDE2E8;margin:4px 0}
.line.done{background:var(--blue)}
.body{flex:1;min-width:0;padding-bottom:20px}
.body .l{margin:0;font-size:16px;padding-top:3px}
.body .s{margin:2px 0 0;font-size:13px;color:var(--muted)}
.step.done .l{font-weight:700}
.step.upcoming .l{color:var(--muted)} .step.upcoming .s{color:var(--soft)}
.card{background:#fff;border:1px solid #BFDDF2;border-radius:12px;padding:12px 14px;margin-top:-6px}
.card.owner{border-color:var(--amberline)}
.card .top{display:flex;justify-content:space-between;align-items:center;gap:8px}
.card .l{font-weight:700;color:var(--blue);padding:0}
.card .d{margin:6px 0 0;font-size:14px;line-height:1.5;color:#4A5260}
.badge{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;padding:4px 8px;border-radius:999px;white-space:nowrap;color:#0B4F82;background:#E3F1FB}
.badge.owner{color:var(--amber);background:var(--amberbg)}
.unit{background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px;margin-bottom:14px}
.unit .head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px}
.unit .head p{margin:0}
.unit .nm{font-size:16px;font-weight:700} .unit .hl{font-size:13px;color:var(--muted);margin-top:2px!important}
.unit .ph{margin:2px 0 12px;font-size:12px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.unit .rail{width:24px} .unit .dot{width:24px;height:24px} .unit .dot.current i{width:8px;height:8px}
.unit .body{padding-bottom:16px} .unit .body .l{font-size:15px;padding-top:2px}
.unit .step.current .l{color:var(--blue);font-weight:700}
.stats{display:grid;gap:8px;margin:0 0 14px}.stats>div{background:var(--bg);border-radius:10px;padding:10px}.stats p{margin:0}.stats .v{font-size:20px;color:var(--navy)}.stats .k{font-size:12px;color:var(--muted)}
.note{margin:0 0 14px;font-size:13px;color:var(--muted)}
.contact{margin:16px 24px 0;background:#fff;border:1px solid var(--line);border-radius:14px;padding:16px}
.who{display:flex;align-items:center;gap:12px}
.av{width:44px;height:44px;border-radius:50%;background:var(--navy);color:#fff;display:flex;align-items:center;justify-content:center;font-size:17px;flex-shrink:0}
.who p{margin:0} .who .nm{font-size:15px;font-weight:700} .who .rl{font-size:13px;color:var(--muted)}
.btns{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}
.btn{height:44px;border-radius:10px;border:1.5px solid var(--blue);color:var(--blue);text-decoration:none;display:flex;align-items:center;justify-content:center;gap:8px;font-size:15px;font-weight:700}
.btn{background:#fff;font-family:inherit;cursor:pointer}.btn.solid{background:var(--blue);color:#fff}
dialog{border:0;border-radius:16px;padding:0;width:min(340px,calc(100vw - 32px));box-shadow:0 12px 40px rgba(14,26,43,.25)}
dialog::backdrop{background:rgba(14,26,43,.55)}
.dlg{padding:22px;display:flex;flex-direction:column;gap:4px}
.dlg .dh{margin:0 0 10px;font-size:19px;color:var(--navy)}
.dlg .dk{margin:8px 0 0;font-size:13px;color:var(--muted)}
.dlg .num{margin:0;font-size:28px;font-weight:700;color:var(--navy);letter-spacing:.02em}
.dlg .dn{margin:10px 0 0;font-size:15px;color:var(--ink)}
.dlg .btn{margin-top:12px;width:100%}
.btns.one{grid-template-columns:1fr}
.foot{margin-top:auto;padding:28px 24px;text-align:center}
.foot p{margin:0;font-size:12px;color:var(--soft)} .foot .serif{font-size:12px;letter-spacing:.12em;color:var(--muted);margin-bottom:4px}
`;

function page(title, body, { robots = true } = {}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
${robots ? '<meta name="robots" content="noindex,nofollow">' : ''}<meta name="referrer" content="no-referrer">
<title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600&family=Lato:wght@400;700&display=swap" rel="stylesheet">
<link rel="icon" href="/logo.png"><style>${CSS}</style></head><body>${body}</body></html>`;
}

function stepRow(s, isLast, actionLink = () => '') {
  const owner = s.ownerAction && s.status === 'current';
  const dot = s.status === 'done' ? `<div class="dot done">${CHECK}</div>` : s.status === 'current' ? `<div class="dot current${owner ? ' owner' : ''}"><i></i></div>` : '<div class="dot upcoming"></div>';
  const line = isLast ? '' : `<div class="line${s.status === 'done' ? ' done' : ''}"></div>`;
  let body;
  if (s.status === 'current') {
    body = `<div class="card${owner ? ' owner' : ''}"><div class="top"><p class="l">${esc(s.label)}</p><span class="badge${owner ? ' owner' : ''}">${owner ? 'Needs you' : 'In progress'}</span></div><p class="d">${esc(s.detail)}</p>${owner ? actionLink(s.action, s.subject).replace('class="act"', 'class="act solid"') : ''}</div>`;
  } else {
    body = `<p class="l">${esc(s.label)}</p><p class="s">${esc(s.status === 'done' ? s.doneText : s.upcomingText)}</p>`;
  }
  return `<div class="step ${s.status}"><div class="rail">${dot}${line}</div><div class="body">${body}</div></div>`;
}

function unitRow(s, isLast) {
  const dot = s.status === 'done' ? `<div class="dot done">${CHECK.replace(/14/g, '12')}</div>` : s.status === 'current' ? '<div class="dot current"><i></i></div>' : '<div class="dot upcoming"></div>';
  const line = isLast ? '' : `<div class="line${s.status === 'done' ? ' done' : ''}"></div>`;
  return `<div class="step ${s.status}"><div class="rail">${dot}${line}</div><div class="body"><p class="l">${esc(s.label)}</p><p class="s">${esc(s.sub)}</p></div></div>`;
}

export function renderTracker(m, { phone, updatedAt, portalUrl }) {
  const done = m.steps.filter((s) => s.status === 'done').length;
  const phases = m.phases.map((p) => `<div class="phase ${p.state}"><div class="bar"></div><p>${esc(p.name)}</p></div>`).join('');
  const PORTAL = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';
  const c0 = m.contact;
  const actionLink = (action, subject) => {
    if (action === 'portal' && portalUrl) return `<a class="act" href="${esc(portalUrl)}" target="_blank" rel="noopener">${PORTAL}Open owner portal</a>`;
    if (action === 'email' && c0) return `<a class="act" href="mailto:${esc(c0.email)}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}">${MAIL}Email ${esc(c0.name)}</a>`;
    return '';
  };
  const askList = m.asks.map((a) => (typeof a === 'string' ? { text: a } : a));
  const asks = askList.length
    ? `<div class="ask">${ALERT}<div style="flex:1;min-width:0"><p class="t">${askList.length === 1 ? 'We need one thing from you' : `We need ${askList.length} things from you`}</p>${askList.map((a) => `<div class="askitem"><p>${esc(a.text)}</p>${actionLink(a.action, a.subject)}</div>`).join('')}</div></div>`
    : '';
  const steps = m.steps.map((s, i) => stepRow(s, i === m.steps.length - 1, actionLink)).join('');
  const units = m.units.length
    ? `<div class="section"><div class="sechead"><h2>Your ${m.units.length > 1 ? 'Vacant Units' : 'Vacant Unit'}</h2></div>
${m.occupied ? '<p class="note">Your occupied units are covered in onboarding above.</p>' : ''}
${m.units.map((u) => {
  let lastPhase = '';
  const rows = u.steps.map((s, i) => {
    const head = s.phase !== lastPhase ? `<p class="ph">${esc(s.phase)}</p>` : '';
    lastPhase = s.phase;
    return head + unitRow(s, i === u.steps.length - 1);
  }).join('');
  const stats = (u.stats || []).length ? `<div class="stats" style="grid-template-columns:repeat(${u.stats.length},minmax(0,1fr))">${u.stats.map((x) => `<div><p class="v serif">${esc(x.value)}</p><p class="k">${esc(x.label)}</p></div>`).join('')}</div>` : '';
  return `<div class="unit"><div class="head"><div><p class="nm">${esc(u.name)}</p><p class="hl">${esc(u.headline)}</p></div><span class="badge${u.ask ? ' owner' : ''}">${esc(u.badge)}</span></div>${stats}${rows}</div>`;
}).join('')}</div>`
    : '';
  const c = m.contact;
  // Direct line is looked up at render time so a change applies without waiting for a sync.
  const direct = c ? ((OR_CONTACTS.find((o) => o.name === c.name) || {}).phone || '') : '';
  const fmtPhone = (p) => p.replace(/^(\d{3})-(\d{3})-(\d{4})$/, '($1) $2-$3');
  const dial = (p) => p.replace(/[^0-9+]/g, '');
  const who = c ? c.name : 'our owner relations team';
  const mainNum = direct || phone;
  const callDialog = `<dialog id="call" aria-labelledby="callh"><form method="dialog" class="dlg">
<p id="callh" class="serif dh">Call ${esc(who)}</p>
<p class="dk">${direct ? `${esc(c.name)}’s direct line` : 'Call our office'}</p><p class="num">${esc(fmtPhone(mainNum))}</p>
${direct ? `<p class="dk" style="margin-top:12px">Or our main office</p><p class="dn" style="margin:0">${esc(fmtPhone(phone))}</p>` : `<p class="dn">Ask for ${esc(who)} when you call.</p>`}
<a class="btn solid" href="tel:${esc(dial(mainNum))}">${PHONE}Call from this phone</a>
<button class="btn" value="close">Close</button></form></dialog>`;
  const contact = `<div class="contact"><div class="who"><div class="av serif">${esc((c ? c.name : 'L')[0])}</div><div><p class="nm">${esc(c ? c.name : 'Landmark Owner Relations')}</p><p class="rl">Your owner relations manager${direct ? ` · ${esc(fmtPhone(direct))}` : ''}</p></div></div>
<div class="btns${c ? '' : ' one'}"><button type="button" class="btn" onclick="document.getElementById('call').showModal()">${PHONE}Call</button>${c ? `<a class="btn" href="mailto:${esc(c.email)}">${MAIL}Email</a>` : ''}</div></div>${callDialog}`;
  const updated = updatedAt ? new Date(updatedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Chicago' }) : '';
  return page('Your Landmark onboarding', `<div class="wrap">
<div class="logo"><img src="/logo.png" alt="Landmark Property Management"></div>
<div class="hero"><p class="eyebrow">Your property with Landmark</p><h1>${m.ownerFirst ? `Welcome, ${esc(m.ownerFirst)}` : 'Welcome'}</h1><p class="addr">${esc(m.address)}${m.unitsCount > 1 ? ` · ${m.unitsCount} units` : ''}</p>
<p class="now">Right now</p><p class="headline serif">${esc(m.headline)}</p>
<div class="phases" style="grid-template-columns:repeat(${m.phases.length},minmax(0,1fr))">${phases}</div></div>
${asks}
<div class="section"><div class="sechead"><h2>Onboarding</h2><span>${done} of ${m.steps.length} done</span></div>${steps}</div>
${units}
${contact}
<div class="foot"><p class="serif">Landmark Property Management</p><p>Updates automatically as each step completes.${updated ? ` Last updated ${esc(updated)}.` : ''}</p></div>
</div>`);
}

export function renderMessage(title, text) {
  return page(title, `<div class="wrap"><div class="logo"><img src="/logo.png" alt="Landmark Property Management"></div>
<div class="section"><h2 style="margin:0 0 10px;font-size:20px;color:var(--navy)">${esc(title)}</h2><p style="margin:0;font-size:15px;line-height:1.6;color:var(--muted)">${esc(text)}</p></div></div>`);
}

export function renderAdmin({ index, status, base }) {
  const rows = (index || []).map((r) => `<tr><td>${esc(r.address)}</td><td>${esc(r.stage)}</td><td>${esc(r.onboarding)}</td><td>${esc(r.units)}</td><td>${r.asks ? `<b style="color:#8A4B00">${r.asks}</b>` : ''}</td><td>${esc(r.contact || '')}</td><td><a href="${esc(base)}/t/${esc(r.token)}" target="_blank" rel="noopener">Open</a></td></tr>`).join('');
  const errs = (status && status.errors && status.errors.length) ? `<p style="color:#B42318"><b>Last sync errors:</b><br>${status.errors.map(esc).join('<br>')}</p>` : '';
  return page('Owner tracker admin', `<div style="max-width:1100px;margin:0 auto;padding:24px;font-family:Lato,Arial,sans-serif">
<div style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap"><h1 class="serif" style="margin:0;color:#0E1A2B;font-size:24px">Owner tracker admin</h1>
<form method="post" action="/admin/sync"><button style="height:40px;padding:0 16px;border-radius:8px;border:0;background:#0B65A6;color:#fff;font-weight:700;cursor:pointer">Sync now</button></form></div>
<p style="color:#5A6270">Last sync: ${status ? esc(new Date(status.at).toLocaleString('en-US', { timeZone: 'America/Chicago' })) : 'never'}${status ? ` · ${status.count} trackers · ${status.ms} ms · Leasing Pipeline ${status.leasingAt ? esc(new Date(status.leasingAt).toLocaleString('en-US', { timeZone: 'America/Chicago' })) : 'not connected'}` : ''} · <a href="/admin/debug">Board mapping check</a></p>${errs}
<div style="overflow-x:auto;background:#fff;border:1px solid #E3E7ED;border-radius:12px"><table style="border-collapse:collapse;width:100%;font-size:14px">
<thead><tr style="text-align:left;background:#F4F6F9">${['Property', 'Aptly stage', 'Onboarding', 'Units', 'Needs owner', 'OR', ''].map((h) => `<th style="padding:10px 12px">${h}</th>`).join('')}</tr></thead>
<tbody>${rows.replace(/<td>/g, '<td style="padding:10px 12px;border-top:1px solid #E3E7ED">') || '<tr><td style="padding:16px">No trackers yet. Run a sync.</td></tr>'}</tbody></table></div></div>`);
}

export function renderLogin(error = '') {
  return page('Owner tracker admin', `<div class="wrap"><div class="logo"><img src="/logo.png" alt="Landmark Property Management"></div>
<div class="section"><h2 style="margin:0 0 6px;font-size:20px;color:var(--navy)">Owner tracker admin</h2>
<p style="margin:0 0 18px;font-size:15px;color:var(--muted)">Enter the admin password (the ADMIN_KEY secret in Cloudflare).</p>
${error ? `<p style="margin:0 0 14px;color:#B42318;font-size:14px">${esc(error)}</p>` : ''}
<form method="post" action="/admin/login" style="display:flex;flex-direction:column;gap:12px">
<label for="pw" style="font-size:14px;font-weight:700">Password</label>
<input id="pw" name="password" type="password" autocomplete="current-password" required style="height:46px;border:1px solid #C3CAD4;border-radius:10px;padding:0 12px;font-size:16px">
<button style="height:46px;border:0;border-radius:10px;background:var(--blue);color:#fff;font-size:16px;font-weight:700;cursor:pointer">Sign in</button>
</form></div></div>`);
}
