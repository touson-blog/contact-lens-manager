import { sendPush, bytesToB64url } from './webpush.js';
import { buildMessage, todayJst } from './logic.js';

const YMD = /^\d{4}-\d{2}-\d{2}$/;

function cors(env, res) {
  res.headers.set('Access-Control-Allow-Origin', env.ALLOWED_ORIGIN);
  res.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.headers.set('Access-Control-Allow-Headers', 'Content-Type');
  res.headers.set('Vary', 'Origin');
  return res;
}

function json(env, data, status = 200) {
  return cors(env, new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } }));
}

async function keyFor(endpoint) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return 'sub:' + bytesToB64url(hash);
}

function validSubscription(s) {
  return (
    s &&
    typeof s.endpoint === 'string' &&
    s.endpoint.startsWith('https://') &&
    s.keys &&
    typeof s.keys.p256dh === 'string' &&
    typeof s.keys.auth === 'string'
  );
}

async function handleFetch(request, env) {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS') return cors(env, new Response(null, { status: 204 }));

  if (request.method === 'GET' && url.pathname === '/vapid-public-key') {
    return json(env, { key: env.VAPID_PUBLIC_KEY });
  }

  if (request.method !== 'POST') return json(env, { error: 'not found' }, 404);

  let body;
  try {
    body = await request.json();
  } catch {
    return json(env, { error: 'invalid json' }, 400);
  }
  const sub = body.subscription;
  if (!validSubscription(sub)) return json(env, { error: 'invalid subscription' }, 400);
  const key = await keyFor(sub.endpoint);

  // 購読登録＋交換日の同期（何度呼んでもよい）
  if (url.pathname === '/sync') {
    const nextDate = body.nextDate ?? null;
    if (nextDate !== null && !YMD.test(nextDate)) return json(env, { error: 'invalid nextDate' }, 400);
    await env.SUBS.put(key, JSON.stringify({ subscription: sub, nextDate, updatedAt: new Date().toISOString() }));
    return json(env, { ok: true });
  }

  if (url.pathname === '/unsubscribe') {
    await env.SUBS.delete(key);
    return json(env, { ok: true });
  }

  // テスト通知（登録済みの購読にだけ送る）
  if (url.pathname === '/test') {
    if (!(await env.SUBS.get(key))) return json(env, { error: 'not registered' }, 404);
    const res = await sendPush(sub, { title: 'テスト通知', body: '通知は正常に届いています。' }, env);
    return json(env, { ok: res.ok, status: res.status }, res.ok ? 200 : 502);
  }

  return json(env, { error: 'not found' }, 404);
}

async function handleCron(env) {
  const today = todayJst();
  let cursor;
  do {
    const list = await env.SUBS.list({ prefix: 'sub:', cursor });
    for (const { name } of list.keys) {
      const rec = await env.SUBS.get(name, 'json');
      if (!rec) continue;
      const msg = buildMessage(rec.nextDate, today);
      if (!msg) continue;
      try {
        const res = await sendPush(rec.subscription, msg, env);
        if (res.status === 404 || res.status === 410) {
          await env.SUBS.delete(name); // 購読が失効
        } else if (!res.ok) {
          console.error('push failed', res.status, await res.text());
        }
      } catch (e) {
        console.error('push error', e);
      }
    }
    cursor = list.list_complete ? undefined : list.cursor;
  } while (cursor);
}

export default {
  fetch: (request, env) => handleFetch(request, env),
  scheduled: (event, env, ctx) => ctx.waitUntil(handleCron(env)),
};
