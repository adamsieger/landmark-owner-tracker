import { runSync, boardDebug } from './sync.js';
import { renderTracker, renderMessage, renderAdmin, renderLogin } from './render.js';

const SECURE_HEADERS = {
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex, nofollow',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
};

const html = (body, status = 200, extra = {}) =>
  new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...SECURE_HEADERS, ...extra } });
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj, null, 2), { status, headers: { 'content-type': 'application/json', ...SECURE_HEADERS } });

function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function sha(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`landmark-admin:${s}`));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

async function adminSession(request, env, url) {
  const key = (env.ADMIN_KEY || '').trim();
  if (!key) return { ok: false };
  const expected = await sha(key);
  const cookie = (request.headers.get('cookie') || '').match(/(?:^|;\s*)adm=([a-f0-9]{64})/);
  if (cookie && timingSafeEqual(cookie[1], expected)) return { ok: true, expected };
  const q = (url.searchParams.get('key') || '').trim();
  if (q && timingSafeEqual(q, key)) return { ok: true, expected, viaQuery: true };
  return { ok: false, expected };
}

const sessionCookie = (v) => `adm=${v}; Path=/admin; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000`;

// Accept secret names in any capitalization (e.g. Admin_Key, Aptly_Key).
function withAliases(env) {
  const e = Object.create(env);
  for (const name of ['ADMIN_KEY', 'APTLY_KEY']) {
    if (env[name] == null) {
      const alt = Object.keys(env).find((k) => k.toUpperCase() === name);
      if (alt) e[name] = env[alt];
    }
  }
  return e;
}

export default {
  async fetch(request, rawEnv, ctx) {
    const env = withAliases(rawEnv);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const origin = url.origin;

    // Owner tracker
    const m = path.match(/^\/t\/([A-Za-z0-9_-]{20,64})$/);
    if (m) {
      const snap = await env.TRACKER.get(`tok:${m[1]}`, 'json');
      if (!snap) return html(renderMessage('Link not found', 'This tracker link is not active. Please contact your Landmark owner relations manager, or call ' + env.OFFICE_PHONE + '.'), 404);
      if (snap.closed) return html(renderMessage('You are all set', 'Your onboarding is complete and this tracker has wrapped up. Your owner portal has everything going forward. Questions? Call ' + env.OFFICE_PHONE + '.'));
      return html(renderTracker(snap, { phone: env.OFFICE_PHONE, updatedAt: snap.updatedAt, portalUrl: env.OWNER_PORTAL_URL || 'https://www.appfolio.com/login-owner' }));
    }

    // Leasing Pipeline push from the sheet's Apps Script (owner-safe columns only)
    if (path === '/ingest/leasing') {
      if (request.method !== 'POST') return json({ error: 'POST only' }, 405);
      const key = (env.ADMIN_KEY || '').trim();
      if (!key || !timingSafeEqual((request.headers.get('x-ingest-key') || '').trim(), key)) return json({ error: 'unauthorized' }, 401);
      let body;
      try { body = await request.json(); } catch { return json({ error: 'bad json' }, 400); }
      const allowed = ['section', 'address', 'unit', 'photosOrdered', 'listingPosted', 'showings', 'daysOnMarket', 'submittedToUnderwriting', 'result', 'resultDate', 'moveInComplete'];
      const rows = (Array.isArray(body.rows) ? body.rows : []).slice(0, 2000).map((r) => Object.fromEntries(allowed.map((k) => [k, String((r && r[k]) ?? '').slice(0, 120)])));
      const prev = await env.TRACKER.get('leasing', 'json');
      const changed = !prev || JSON.stringify(prev.rows) !== JSON.stringify(rows);
      const doc = { rows, receivedAt: new Date().toISOString() };
      // Only rewrite the rows when they change; otherwise refresh the timestamp at most hourly.
      if (changed || !prev || Date.now() - new Date(prev.receivedAt) > 3600e3) await env.TRACKER.put('leasing', JSON.stringify(doc));
      if (changed) ctx.waitUntil(runSync(env));
      return json({ ok: true, rows: rows.length, changed });
    }

    // Admin
    if (path === '/admin' || path.startsWith('/admin/')) {
      if (!(env.ADMIN_KEY || '').trim()) return html(renderMessage('Admin password not set', 'Add a secret named ADMIN_KEY in the Worker\'s Settings, under Variables and Secrets, then reload this page.'), 503);
      // Sign-in form
      if (path === '/admin/login' && request.method === 'POST') {
        const form = await request.formData();
        const given = String(form.get('password') || '').trim();
        if (given && timingSafeEqual(given, env.ADMIN_KEY.trim())) {
          return new Response(null, { status: 303, headers: { location: '/admin', 'set-cookie': sessionCookie(await sha(env.ADMIN_KEY.trim())), ...SECURE_HEADERS } });
        }
        return html(renderLogin('That password didn\'t match. Check for extra spaces and try again.'), 401);
      }
      const s = await adminSession(request, env, url);
      if (!s.ok) return html(renderLogin(), 401);
      if (s.viaQuery) return new Response(null, { status: 303, headers: { location: url.pathname, 'set-cookie': sessionCookie(s.expected), ...SECURE_HEADERS } });
      if (!env.PUBLIC_BASE_URL && (await env.TRACKER.get('baseUrl')) !== origin) await env.TRACKER.put('baseUrl', origin);

      if (path === '/admin/sync' && request.method === 'POST') {
        await runSync(env, { baseUrl: env.PUBLIC_BASE_URL || origin });
        return new Response(null, { status: 303, headers: { location: '/admin', ...SECURE_HEADERS } });
      }
      if (path === '/admin/debug') return json(await boardDebug(env));
      if (path === '/admin') {
        const [index, status] = await Promise.all([env.TRACKER.get('index', 'json'), env.TRACKER.get('status', 'json')]);
        return html(renderAdmin({ index, status, base: env.PUBLIC_BASE_URL || origin }));
      }
      return html(renderMessage('Not found', 'No such admin page.'), 404);
    }

    if (path === '/') return html(renderMessage('Landmark Property Management', 'Open the tracker link from your welcome email to see your onboarding progress.'));
    return html(renderMessage('Not found', 'This page does not exist.'), 404);
  },

  async scheduled(event, rawEnv, ctx) {
    ctx.waitUntil(runSync(withAliases(rawEnv)));
  },
};
