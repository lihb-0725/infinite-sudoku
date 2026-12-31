// Accounts (nickname + 6-digit PIN) and cloud progress for the web version.
// Static files in web/ are served by Cloudflare; only /api/* reaches this code.
import { cleanProgress, cleanSolve } from './progress.js';

const DAY = 86400;
const SESSION_DAYS = 180;
const COOKIE = '__Host-sudoku';
const LIMITS = {
  nick: { max: 5, window: 15 * 60 },     // wrong PINs per nickname
  ip: { max: 30, window: 3600 },         // wrong PINs per network address
  signup: { max: 10, window: 3600 },     // new accounts per network address
  solves: { max: 120, window: 3600 },    // result uploads per account
};
const now = () => Math.floor(Date.now() / 1000);

class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      const route = ROUTES[`${request.method} ${pathname}`];
      if (!route) throw new ApiError(404, 'notFound');
      let body = {};
      if (request.method !== 'GET') {
        // Only this site's own pages may change data.
        if (request.headers.get('Origin') !== origin) throw new ApiError(403, 'origin');
        body = await readJson(request);
      }
      return await route({ request, env, body });
    } catch (e) {
      if (e instanceof ApiError) return json({ error: e.code }, e.status);
      console.error(e);
      return json({ error: 'server' }, 500);
    }
  },
  async scheduled(_event, env) {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()),
      env.DB.prepare('DELETE FROM attempts WHERE reset_at < ?').bind(now()),
    ]);
  },
};

const ROUTES = {
  'POST /api/register': register,
  'POST /api/login': login,
  'POST /api/logout': logout,
  'GET /api/me': me,
  'PUT /api/progress': putProgress,
  'POST /api/solves': addSolves,
  'GET /api/ranks': ranks,
  'DELETE /api/me': removeAccount,
};

async function register({ request, env, body }) {
  const { nick, key } = parseNick(body.nick);
  const pin = parsePin(body.pin);
  if (isWeakPin(pin)) throw new ApiError(400, 'pin');
  const progress = cleanProgress(body.progress);
  if (!progress) throw new ApiError(400, 'progress');
  const taken = await env.DB.prepare('SELECT 1 FROM users WHERE nick_key = ?').bind(key).first();
  if (taken) throw new ApiError(409, 'taken');
  await spend(env, await ipKey(request, env, 'signup'), LIMITS.signup);
  const salt = randomHex(16);
  const user = await env.DB.prepare(
    `INSERT INTO users (nick, nick_key, salt, pin_hash, progress, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6) ON CONFLICT (nick_key) DO NOTHING RETURNING id, nick, progress, rev`,
  ).bind(nick, key, salt, await hmac(env, `pin:${salt}:${pin}`), JSON.stringify(progress), now()).first();
  if (!user) throw new ApiError(409, 'taken');
  return startSession(env, user);
}

async function login({ request, env, body }) {
  const { key } = parseNick(body.nick);
  const pin = parsePin(body.pin);
  const byNick = `nick:${key}`;
  const byIp = await ipKey(request, env, 'ip');
  // Counted before the PIN is checked, so parallel guesses cannot slip past the limit.
  await spend(env, byIp, LIMITS.ip);
  await spend(env, byNick, LIMITS.nick);
  const user = await env.DB.prepare('SELECT id, nick, salt, pin_hash, progress, rev FROM users WHERE nick_key = ?').bind(key).first();
  const hash = await hmac(env, `pin:${user?.salt ?? 'none'}:${pin}`);
  if (!user || !sameText(hash, user.pin_hash)) throw new ApiError(401, 'login');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM attempts WHERE key = ?').bind(byNick),
    env.DB.prepare('UPDATE attempts SET count = count - 1 WHERE key = ? AND count > 0').bind(byIp),
  ]);
  return startSession(env, user);
}

async function logout({ request, env }) {
  const token = readCookie(request);
  if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(token)).run();
  return json({ ok: true }, 200, cookie('', 0));
}

async function me({ request, env }) {
  return json(view(await currentUser(request, env)));
}

/** Saves only over the version the client last saw; otherwise returns the newer one to merge. */
async function putProgress({ request, env, body }) {
  const user = await currentUser(request, env);
  const progress = cleanProgress(body.progress);
  if (!progress || !Number.isInteger(body.rev)) throw new ApiError(400, 'progress');
  const saved = await env.DB.prepare(
    'UPDATE users SET progress = ?, rev = rev + 1, updated_at = ? WHERE id = ? AND rev = ? RETURNING rev',
  ).bind(JSON.stringify(progress), now(), user.id, body.rev).first();
  if (saved) return json({ rev: saved.rev });
  return json({ error: 'conflict', ...view(await currentUser(request, env)) }, 409);
}

/** Records finished puzzles. Results that don't check out are skipped, and repeats have no effect. */
async function addSolves({ request, env, body }) {
  const user = await currentUser(request, env);
  if (!Array.isArray(body.solves) || body.solves.length > 50) throw new ApiError(400, 'solves');
  const good = body.solves.map(cleanSolve).filter(Boolean);
  if (!good.length) return json({ accepted: 0 });
  await spend(env, `solves:${user.id}`, LIMITS.solves);
  await env.DB.batch([
    ...good.map((s) => env.DB.prepare('INSERT OR IGNORE INTO solves (user_id, puzzle, diff, elapsed, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(user.id, s.puzzle, s.diff, s.elapsed, now())),
    env.DB.prepare(`INSERT OR REPLACE INTO ranks (user_id, diff, solved, best)
      SELECT user_id, diff, COUNT(*), MIN(elapsed) FROM solves WHERE user_id = ? GROUP BY diff`).bind(user.id),
  ]);
  return json({ accepted: good.length });
}

/** Top 50 for one difficulty, by puzzles solved or by fastest time, plus the caller's own place. */
async function ranks({ request, env }) {
  const q = new URL(request.url).searchParams;
  const diff = Number(q.get('diff')), by = q.get('by');
  if (![0, 1, 2].includes(diff) || !['count', 'time'].includes(by)) throw new ApiError(400, 'query');
  const order = by === 'count' ? 'r.solved DESC, r.best, r.user_id' : 'r.best, r.solved DESC, r.user_id';
  const { results } = await env.DB.prepare(
    `SELECT r.user_id, u.nick, r.solved, r.best FROM ranks r JOIN users u ON u.id = r.user_id WHERE r.diff = ? ORDER BY ${order} LIMIT 50`,
  ).bind(diff).all();
  const user = await currentUser(request, env).catch((e) => { if (e instanceof ApiError) return null; throw e; });
  let mine = null;
  const row = user && await env.DB.prepare('SELECT solved, best FROM ranks WHERE user_id = ? AND diff = ?').bind(user.id, diff).first();
  if (row) {
    const ahead = by === 'count'
      ? '(solved > ?2 OR (solved = ?2 AND (best < ?3 OR (best = ?3 AND user_id < ?4))))'
      : '(best < ?3 OR (best = ?3 AND (solved > ?2 OR (solved = ?2 AND user_id < ?4))))';
    const { n } = await env.DB.prepare(`SELECT COUNT(*) AS n FROM ranks WHERE diff = ?1 AND ${ahead}`).bind(diff, row.solved, row.best, user.id).first();
    mine = { place: n + 1, nick: user.nick, solved: row.solved, best: row.best };
  }
  return json({ top: results.map(({ nick, solved, best }) => ({ nick, solved, best })), mine });
}

async function removeAccount({ request, env }) {
  const user = await currentUser(request, env);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM solves WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM ranks WHERE user_id = ?').bind(user.id),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
  ]);
  return json({ ok: true }, 200, cookie('', 0));
}

// ---------- Sessions ----------
async function startSession(env, user) {
  const token = randomHex(32);
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(await sha256(token), user.id, now() + SESSION_DAYS * DAY).run();
  return json(view(user), 200, cookie(token, SESSION_DAYS * DAY));
}

async function currentUser(request, env) {
  const token = readCookie(request);
  const user = token && await env.DB.prepare(
    `SELECT u.id, u.nick, u.progress, u.rev FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  ).bind(await sha256(token), now()).first();
  if (!user) throw new ApiError(401, 'session');
  return user;
}

const view = (u) => ({ nick: u.nick, rev: u.rev, progress: JSON.parse(u.progress) });
const cookie = (value, maxAge) => ({ 'Set-Cookie': `${COOKIE}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax` });
const readCookie = (request) => (request.headers.get('Cookie') || '').match(/(?:^|;\s*)__Host-sudoku=([0-9a-f]{64})/)?.[1];

// ---------- Limits ----------
async function spend(env, key, { max, window }) {
  const t = now();
  const row = await env.DB.prepare(
    `INSERT INTO attempts (key, count, reset_at) VALUES (?1, 1, ?2)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE WHEN reset_at <= ?3 THEN 1 ELSE count + 1 END,
       reset_at = CASE WHEN reset_at <= ?3 THEN ?2 ELSE reset_at END
     RETURNING count`,
  ).bind(key, t + window, t).first();
  if (row.count > max) throw new ApiError(429, 'many');
}

async function ipKey(request, env, kind) {
  let ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (ip.includes(':')) ip = ip.split(':').slice(0, 4).join(':'); // one IPv6 household shares a /64
  return `${kind}:${(await hmac(env, `ip:${ip}`)).slice(0, 32)}`;
}

// ---------- Input ----------
function parseNick(raw) {
  const nick = typeof raw === 'string' ? raw.normalize('NFKC').trim().replace(/\s+/g, ' ') : '';
  const length = [...nick].length;
  if (length < 2 || length > 16 || !/^[\p{L}\p{M}\p{N}_\- ]+$/u.test(nick)) throw new ApiError(400, 'nick');
  return { nick, key: nick.toLowerCase() };
}

function parsePin(raw) {
  if (typeof raw !== 'string' || !/^[0-9]{6}$/.test(raw)) throw new ApiError(400, 'pin');
  return raw;
}

/** 111111, 121212, 123123, 123456, 654321 and the like are guessed first. */
function isWeakPin(pin) {
  return /^(\d)\1{5}$|^(\d\d)\2\2$|^(\d{3})\3$/.test(pin) || '01234567890'.includes(pin) || '09876543210'.includes(pin);
}

async function readJson(request) {
  if (!(request.headers.get('Content-Type') || '').startsWith('application/json')) throw new ApiError(415, 'json');
  if (Number(request.headers.get('Content-Length')) > 16384) throw new ApiError(413, 'large');
  const text = await request.text();
  if (text.length > 16384) throw new ApiError(413, 'large');
  try {
    const v = JSON.parse(text);
    if (v && typeof v === 'object') return v;
  } catch { /* reported below */ }
  throw new ApiError(400, 'json');
}

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
}

// ---------- Crypto ----------
const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (bytes) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
const sha256 = async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s)));

/** A 6-digit PIN is too short for hashing alone, so it is keyed with a secret kept outside the database. */
async function hmac(env, message) {
  if (!env.PIN_SECRET) throw new Error('PIN_SECRET is not set');
  const key = await crypto.subtle.importKey('raw', enc.encode(env.PIN_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

function sameText(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
