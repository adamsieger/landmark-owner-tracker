import { runSync, boardDebug } from './sync.js';
import { renderTracker, renderMessage, renderAdmin } from './render.js';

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

function adminAuthed(request, env, url) {
  if (!env.ADMIN_KEY) return false;
  const cookie = (request.headers.get('cookie') || '').match(/(?:^|;\s*)adm=([^;]+)/);
  if (cookie && timingSafeEqual(decodeURIComponent(cookie[1]), env.ADMIN_KEY)) return true;
  return timingSafeEqual(url.searchParams.get('key') || '', env.ADMIN_KEY);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const origin = url.origin;

    // Owner tracker
    const m = path.match(/^\/t\/([A-Za-z0-9_-]{20,64})$/);
    if (m) {
      const snap = await env.TRACKER.get(`tok:${m[1]}`, 'json');
      if (!snap) return html(renderMessage('Link not found', 'This tracker link is not active. Please contact your Landmark owner relations manager, or call ' + env.OFFICE_PHONE + '.'), 404);
      if (snap.closed) return html(renderMessage('You are all set', 'Your onboarding is complete and this tracker has wrapped up. Your owner portal has everything going forward. Questions? Call ' + env.OFFICE_PHONE + '.'));
      return html(renderTracker(snap, { phone: env.OFFICE_PHONE, updatedAt: snap.updatedAt }));
    }

    // Admin
    if (path === '/admin' || path.startsWith('/admin/')) {
      if (!adminAuthed(request, env, url)) return html(renderMessage('Not authorized', 'Open this page with the admin key.'), 401);
      const cookie = `adm=${encodeURIComponent(env.ADMIN_KEY)}; Path=/admin; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000`;
      if (url.searchParams.has('key')) return new Response(null, { status: 303, headers: { location: url.pathname, 'set-cookie': cookie, ...SECURE_HEADERS } });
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

  async scheduled(event, env, ctx) {
    ctx.waitUntil(runSync(env));
  },
};
