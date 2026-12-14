// Helpers for reading Aptly cards by field label rather than by opaque field key.

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function toText(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (Array.isArray(v)) return v.map(toText).filter(Boolean).join(', ');
  if (typeof v === 'object') {
    for (const k of ['label', 'name', 'title', 'value', 'text', 'formatted', 'fullAddress', 'address']) {
      if (v[k] != null && typeof v[k] !== 'object') return String(v[k]).trim();
    }
  }
  return '';
}

export function toDate(v) {
  const t = toText(v);
  if (!t) return null;
  const us = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  const d = us ? new Date(Date.UTC(+us[3], +us[1] - 1, +us[2], 12)) : new Date(t);
  return isNaN(d) ? null : d;
}

export const isYes = (v) => /^(yes|true|y)\b/i.test(toText(v));
export const isNo = (v) => /^(no|false|n)\b/i.test(toText(v));

export const cardId = (c) => c._id || c.id || c.cardId;
export const cardTitle = (c) => toText(c.name ?? c.title ?? '');

export class Board {
  constructor(schema, cards, tasks) {
    this.schema = Array.isArray(schema) ? schema : [];
    this.cards = cards || [];
    this.byLabel = new Map();
    for (const f of this.schema) {
      const label = norm(f.label ?? f.name);
      if (label && !this.byLabel.has(label)) this.byLabel.set(label, f);
    }
    this.stageField = this.schema.find((f) => /stage/i.test(String(f.type || ''))) ||
      this.schema.find((f) => /(^|\s)stage$/i.test(String(f.label || '').trim()));
    this.tasks = new Map();
    for (const t of tasks || []) {
      const id = t.aptletInstanceId || t.cardId;
      if (!id) continue;
      if (!this.tasks.has(id)) this.tasks.set(id, []);
      this.tasks.get(id).push(t);
    }
    this.hasTasks = Array.isArray(tasks);
  }

  field(label) {
    return this.byLabel.get(norm(label));
  }

  has(label) {
    return !!this.field(label);
  }

  raw(card, label) {
    const f = this.field(label);
    if (!f) return undefined;
    const key = f.key ?? f._id ?? f.id;
    if (key != null && key in card) return card[key];
    if (card.fields && key in card.fields) return card.fields[key];
    if (card.data && key in card.data) return card.data[key];
    return undefined;
  }

  get(card, label) {
    const f = this.field(label);
    const v = this.raw(card, label);
    return resolveOption(f, toText(v) || v);
  }

  text(card, label) {
    return toText(this.get(card, label));
  }

  date(card, label) {
    return toDate(this.raw(card, label));
  }

  stage(card) {
    let v;
    if (this.stageField) {
      const key = this.stageField.key ?? this.stageField._id;
      v = card[key];
      const resolved = resolveOption(this.stageField, toText(v) || v);
      if (toText(resolved)) return toText(resolved);
    }
    for (const k of ['stage', 'stageName', 'stageLabel', 'column', 'status']) {
      if (card[k] != null) return toText(card[k]);
    }
    return '';
  }

  // Stage history from the card itself: { stageName: earliest ISO time }
  history(card) {
    const out = {};
    const list = Array.isArray(card.stageHistory) ? card.stageHistory : [];
    for (const h of list) {
      if (!h || typeof h !== 'object') continue;
      const rawStage = h.stage ?? h.stageId ?? h.to ?? h.toStage ?? h.value ?? h.name;
      const at = h.stageUpdatedAt ?? h.date ?? h.at ?? h.createdAt ?? h.changedAt ?? h.timestamp ?? h.updatedAt;
      const name = toText(this.stageField ? resolveOption(this.stageField, toText(rawStage) || rawStage) : rawStage);
      const d = at ? new Date(at) : null;
      if (!name || !d || isNaN(d)) continue;
      if (!out[name] || d < new Date(out[name])) out[name] = d.toISOString();
    }
    return out;
  }

  // Task state by title pattern: true (checked), false (exists, open), null (not found / tasks unavailable)
  task(card, pattern) {
    const list = this.tasks.get(cardId(card)) || [];
    const hits = list.filter((t) => pattern.test(String(t.title || t.mergedTitle || '')));
    if (!hits.length) return null;
    return hits.some((t) => t.checked === true || t.status === 'completed');
  }
}

function resolveOption(field, value) {
  if (!field) return value;
  const opts = field.options || field.choices || field.stages || field.values;
  if (!Array.isArray(opts)) return value;
  const ids = Array.isArray(value) ? value : [value];
  const out = ids.map((id) => {
    const o = opts.find((x) => x && (x._id === id || x.id === id || x.value === id || x.key === id));
    return o ? toText(o.label ?? o.name ?? o.value) : toText(id);
  });
  return out.filter(Boolean).join(', ');
}

// Address matching key: "2924 W. 38th Pl - Unit 2" and "2924 W 38th Pl, Chicago" -> "2924 w 38th"
const DIRS = { north: 'n', south: 's', east: 'e', west: 'w', n: 'n', s: 's', e: 'e', w: 'w' };
export function addressKey(s) {
  const words = norm(s).split(' ');
  const i = words.findIndex((w) => /^\d+[a-z]?$/.test(w));
  if (i < 0) return '';
  const out = [words[i]];
  let j = i + 1;
  if (DIRS[words[j]]) out.push(DIRS[words[j++]]);
  if (words[j]) out.push(words[j]);
  return out.length >= 2 ? out.join(' ') : '';
}

export function unitKey(s) {
  const m = norm(s).match(/(?:unit|apt|apartment|suite|ste|#)\s*([a-z0-9]+)\b/) || norm(s).match(/\b(garden|g|1f|2f|3f|1r|2r|3r)\b/);
  return m ? m[1] : '';
}
