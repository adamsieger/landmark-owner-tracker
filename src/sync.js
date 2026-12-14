// Pulls the Onboarding, Turnovers and Move-Ins boards from Aptly and refreshes every tracker.
import { getSchema, getCards, searchTasks, updateCard } from './aptly.js';
import { Board, cardId, cardTitle, toText } from './board.js';
import { buildProperty, obStageIncluded, obIndex } from './model.js';

const DAY = 864e5;
const KEEP_AFTER_DONE_DAYS = 30;
const MAX_WRITEBACKS = 15;

export function newToken() {
  const b = new Uint8Array(24);
  crypto.getRandomValues(b);
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hash(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function loadBoard(env, id, { tasks = false } = {}, errors, name) {
  if (!id) return null;
  try {
    const [schema, cards, taskList] = await Promise.all([
      getSchema(env, id),
      getCards(env, id),
      tasks ? searchTasks(env, id).catch((e) => { errors.push(`${name} tasks: ${e.message}`); return null; }) : Promise.resolve(null),
    ]);
    return new Board(schema, cards, taskList);
  } catch (e) {
    errors.push(`${name}: ${e.message}`);
    return null;
  }
}

export async function runSync(env, { baseUrl } = {}) {
  const started = Date.now();
  const now = new Date();
  const errors = [];
  const kv = env.TRACKER;

  const [ob, turn, move] = await Promise.all([
    loadBoard(env, env.ONBOARDING_BOARD, { tasks: true }, errors, 'Onboarding board'),
    loadBoard(env, env.TURNOVERS_BOARD, {}, errors, 'Turnovers board'),
    loadBoard(env, env.MOVEINS_BOARD, {}, errors, 'Move-Ins board'),
  ]);
  if (!ob) {
    const status = { at: now.toISOString(), count: 0, ms: Date.now() - started, errors };
    await kv.put('status', JSON.stringify(status));
    return status;
  }

  const base = (baseUrl || env.PUBLIC_BASE_URL || (await kv.get('baseUrl')) || '').replace(/\/$/, '');
  const cards = (await kv.get('cards', 'json')) || {};
  const hashes = (await kv.get('hashes', 'json')) || {};
  const turnHist = (await kv.get('turnhist', 'json')) || {};
  const leasingDoc = (await kv.get('leasing', 'json')) || null;
  const leasing = leasingDoc ? leasingDoc.rows : null;
  let cardsChanged = false;
  let histChanged = false;

  // Record when each turnover card was first seen in each stage.
  if (turn) {
    for (const c of turn.cards) {
      const id = cardId(c);
      const st = turn.stage(c);
      if (!id || !st) continue;
      const h = turnHist[id] || (turnHist[id] = {});
      if (!h[st]) { h[st] = now.toISOString(); histChanged = true; }
    }
  }

  const tokenField = ob.field('Tracker Token');
  const linkField = ob.field('Tracker Link');
  const writeBack = env.WRITE_BACK === 'true' && tokenField;
  let writebacks = 0;
  const index = [];
  const live = new Set();

  for (const card of ob.cards) {
    const id = cardId(card);
    const stage = ob.stage(card);
    if (!id || !obStageIncluded(stage)) continue;
    let meta = cards[id];
    const isCompleted = obIndex(stage) === obIndex('completed');
    if (!meta) {
      // Don't issue new links for properties that finished onboarding long ago.
      const doneDate = ob.date(card, 'Occupied Onboarding Completed');
      if (isCompleted && (!doneDate || now - doneDate > 45 * DAY)) continue;
      const existing = tokenField ? toText(ob.raw(card, 'Tracker Token')) : '';
      meta = cards[id] = { token: existing || newToken(), createdAt: now.toISOString() };
      cardsChanged = true;
    }

    let model;
    try {
      model = buildProperty({ ob, card, turn, move, leasing, histFor: (tid) => turnHist[tid] || {}, now });
    } catch (e) {
      errors.push(`${cardTitle(card).slice(0, 40)}: ${e.message}`);
      continue;
    }

    if (model.allDone && !meta.doneAt) { meta.doneAt = now.toISOString(); cardsChanged = true; }
    if (!model.allDone && meta.doneAt) { delete meta.doneAt; cardsChanged = true; }
    const closed = meta.doneAt && now - new Date(meta.doneAt) > KEEP_AFTER_DONE_DAYS * DAY;

    const snapshot = closed ? { closed: true } : model;
    const body = JSON.stringify(snapshot);
    const h = await hash(body);
    live.add(meta.token);
    if (hashes[meta.token] !== h) {
      await kv.put(`tok:${meta.token}`, JSON.stringify({ ...snapshot, updatedAt: now.toISOString() }));
      hashes[meta.token] = h;
      cardsChanged = true;
    }

    // Write the token and link back onto the Aptly card so the welcome email can merge it.
    if (writeBack && writebacks < MAX_WRITEBACKS) {
      const link = base ? `${base}/t/${meta.token}` : '';
      const fields = {};
      if (toText(ob.raw(card, 'Tracker Token')) !== meta.token) fields[tokenField.key ?? tokenField._id] = meta.token;
      if (linkField && link && toText(ob.raw(card, 'Tracker Link')) !== link) fields[linkField.key ?? linkField._id] = link;
      if (Object.keys(fields).length) {
        writebacks++;
        try { await updateCard(env, env.ONBOARDING_BOARD, id, fields); } catch (e) { errors.push(`Write-back ${cardTitle(card).slice(0, 40)}: ${e.message}`); }
      }
    }

    if (!closed) {
      index.push({
        token: meta.token,
        address: model.address,
        stage,
        onboarding: `${model.steps.filter((s) => s.status === 'done').length}/${model.steps.length}`,
        units: model.units.map((u) => `${u.name}: ${u.headline}`).join('; '),
        asks: model.asks.length,
        contact: model.contact ? model.contact.name : '',
      });
    }
  }

  // Forget snapshots for cards that left the board (canceled or removed).
  for (const t of Object.keys(hashes)) {
    if (!live.has(t)) { await kv.delete(`tok:${t}`); delete hashes[t]; cardsChanged = true; }
  }

  index.sort((a, b) => b.asks - a.asks || a.address.localeCompare(b.address));
  const writes = [];
  if (cardsChanged) writes.push(kv.put('cards', JSON.stringify(cards)), kv.put('hashes', JSON.stringify(hashes)));
  if (histChanged) writes.push(kv.put('turnhist', JSON.stringify(turnHist)));
  const indexBody = JSON.stringify(index);
  if ((await kv.get('index')) !== indexBody) writes.push(kv.put('index', indexBody));
  if (!leasingDoc) errors.push('Leasing Pipeline: no data received yet (set up the Apps Script in the sheet).');
  else if (now - new Date(leasingDoc.receivedAt) > 2 * 3600e3) errors.push(`Leasing Pipeline: last update ${leasingDoc.receivedAt}, over 2 hours ago.`);
  const status = { at: now.toISOString(), count: index.length, ms: Date.now() - started, errors, writebacks, tasks: ob.hasTasks, leasingAt: leasingDoc ? leasingDoc.receivedAt : null };
  writes.push(kv.put('status', JSON.stringify(status)));
  await Promise.all(writes);
  return status;
}

// Structure-only view of each board, for checking the field mapping. No card values.
export async function boardDebug(env) {
  const errors = [];
  const out = {};
  for (const [name, id, tasks] of [['Onboarding', env.ONBOARDING_BOARD, true], ['Turnovers', env.TURNOVERS_BOARD, false], ['Move-Ins', env.MOVEINS_BOARD, false]]) {
    const b = await loadBoard(env, id, { tasks }, errors, name);
    if (!b) continue;
    const stages = {};
    for (const c of b.cards) { const s = b.stage(c) || '(none)'; stages[s] = (stages[s] || 0) + 1; }
    const taskTitles = {};
    for (const list of b.tasks.values()) for (const t of list) { const k = String(t.title || '').slice(0, 80); taskTitles[k] = (taskTitles[k] || 0) + 1; }
    const filled = {};
    for (const c of b.cards) for (const f of b.schema) { const k = f.key ?? f._id; if (k != null && toText(c[k])) filled[f.label] = (filled[f.label] || 0) + 1; }
    out[name] = {
      boardId: id,
      cards: b.cards.length,
      stageField: b.stageField ? { label: b.stageField.label, type: b.stageField.type } : null,
      stages,
      fields: b.schema.map((f) => ({ label: f.label, type: f.type, filledOn: filled[f.label] || 0 })),
      sampleCardKeys: b.cards[0] ? Object.keys(b.cards[0]).filter((k) => !/^[A-Za-z0-9]{17}$/.test(k)) : [],
      stageHistoryShape: (() => { const c = b.cards.find((x) => Array.isArray(x.stageHistory) && x.stageHistory.length); if (!c) return null; const h = c.stageHistory[0]; const ty = (v) => (v && typeof v === 'object' ? `object{${Object.keys(v).join(',')}}` : typeof v); return { entries: c.stageHistory.length, keys: h && typeof h === 'object' ? Object.keys(h) : typeof h, types: h && typeof h === 'object' ? Object.fromEntries(Object.entries(h).map(([k, v]) => [k, ty(v)])) : null, stageOptionKeys: b.stageField && Array.isArray(b.stageField.options) ? Object.keys(b.stageField.options[0] || {}) : (b.stageField ? Object.keys(b.stageField) : null), parsed: b.history(c) }; })(),
      assigneeShape: b.cards[0] ? (typeof b.cards[0].assignee === 'object' && b.cards[0].assignee ? Object.keys(b.cards[0].assignee) : typeof b.cards[0].assignee) : null,
      tasksLoaded: b.hasTasks,
      taskTitles: Object.entries(taskTitles).sort((a, c) => c[1] - a[1]).slice(0, 80),
    };
  }
  return { errors, boards: out };
}
