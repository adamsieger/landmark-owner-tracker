// Thin Aptly API client (https://docs.getaptly.com).
const BASE = 'https://core-api.getaptly.com';

export async function aptly(env, path, { method = 'GET', body } = {}) {
  const headers = {
    'x-token': env.APTLY_KEY,
    accept: 'application/json',
    // Aptly rejects some default HTTP client signatures.
    'user-agent': 'curl/8.5.0',
  };
  if (body) headers['content-type'] = 'application/json';
  const res = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Aptly ${method} ${path}: HTTP ${res.status}, not JSON`);
  }
  if (!res.ok || (json && typeof json === 'object' && json.error)) {
    const why = (json && (json.error || json.message)) || '';
    throw new Error(`Aptly ${method} ${path}: HTTP ${res.status} ${typeof why === 'string' ? why : JSON.stringify(why)}`);
  }
  return json;
}

const unwrap = (x) => (x && typeof x === 'object' && !Array.isArray(x) && 'data' in x ? x.data : x);

export async function getSchema(env, boardId) {
  const s = unwrap(await aptly(env, `/api/schema/${boardId}`));
  return Array.isArray(s) ? s : [];
}

export async function getCards(env, boardId) {
  const cards = [];
  for (let page = 0; page < 20; page++) {
    const r = await aptly(env, `/api/board/${boardId}?page=${page}&pageSize=100`);
    const batch = Array.isArray(r.data) ? r.data : [];
    cards.push(...batch);
    if (!batch.length || cards.length >= (r.count || 0)) break;
  }
  return cards;
}

export async function searchTasks(env, boardId) {
  const r = await aptly(env, '/api/tasks/search', {
    method: 'POST',
    body: { aptletUuid: boardId, archived: false, limit: 10000 },
  });
  return Array.isArray(r.tasks) ? r.tasks : [];
}

export async function updateCard(env, boardId, cardId, fields) {
  // POST /api/board/{boardId} with an existing _id updates that card; omitted fields stay unchanged.
  if (!cardId) throw new Error('updateCard needs a card id');
  return aptly(env, `/api/board/${boardId}`, { method: 'POST', body: { _id: cardId, ...fields } });
}
