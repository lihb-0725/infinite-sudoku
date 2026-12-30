// Runs the real Worker and a throwaway local database. Run: npm test
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateLevel } from '../web/sudoku.js';
import { fresh, merge } from '../web/progress.js';

const PORT = 8799;
const BASE = `http://localhost:${PORT}`;
const root = new URL('..', import.meta.url).pathname;
const state = mkdtempSync(join(tmpdir(), 'sudoku-'));
const wrangler = join(root, 'node_modules/.bin/wrangler');
let server;

before(async () => {
  execFileSync(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', '--persist-to', state], { cwd: root, stdio: 'pipe' });
  server = spawn(wrangler, ['dev', '--port', PORT, '--persist-to', state, '--var', 'PIN_SECRET:test', '--inspector-port', '0'], { cwd: root, stdio: 'ignore', detached: true });
  for (let i = 0; i < 60; i++) {
    try { await fetch(BASE + '/api/me'); return; } catch { await new Promise((r) => setTimeout(r, 500)); }
  }
  throw new Error('server did not start');
});
after(() => { try { process.kill(-server.pid); } catch { /* already gone */ } rmSync(state, { recursive: true, force: true }); });

async function call(method, path, body, { cookie, origin = BASE, ip = '192.0.2.1' } = {}) {
  const res = await fetch(BASE + '/api/' + path, {
    method,
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip, ...(origin ? { Origin: origin } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: await res.json(), set: res.headers.get('set-cookie'), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
const signUp = (nick, pin = '480213', progress = fresh()) => call('POST', 'register', { nick, pin, progress });
const solve = (diff, elapsed) => {
  const { puzzle, solution } = generateLevel(diff, 1);
  return { diff, level: 1, puzzle: puzzle.join(''), solution: solution.join(''), elapsed };
};

test('register, log in on another device, log out', async () => {
  const a = await signUp('海滨 Test');
  assert.equal(a.status, 200);
  assert.match(a.set, /HttpOnly; Secure; SameSite=Lax/);
  assert.equal((await signUp('海滨 TEST')).body.error, 'taken');
  assert.equal((await call('POST', 'login', { nick: '海滨 test', pin: '480214' })).body.error, 'login');
  const b = await call('POST', 'login', { nick: ' 海滨 test ', pin: '480213' });
  assert.equal(b.body.nick, '海滨 Test');
  await call('POST', 'logout', {}, b);
  assert.equal((await call('GET', 'me', null, b)).status, 401);
  assert.equal((await call('GET', 'me', null, a)).status, 200);
});

test('bad input is refused', async () => {
  for (const nick of ['a', 'x'.repeat(17), '<b>hi</b>', '', null, 5]) assert.equal((await signUp(nick)).body.error, 'nick');
  for (const pin of ['123456', '111111', '121212', '123123', '987654', '12345', 'abcdef', 480213]) assert.equal((await signUp('Weak', pin)).body.error, 'pin');
  assert.equal((await signUp('Bad', '480213', { ...fresh(), level: [0, 1, 1] })).body.error, 'progress');
  assert.equal((await call('POST', 'register', { nick: 'Csrf', pin: '480213', progress: fresh() }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('POST', 'register', { nick: 'Csrf', pin: '480213', progress: fresh() }, { origin: null })).status, 403);
});

test('PIN guessing is stopped, even in parallel, and the right PIN is then refused too', async () => {
  await signUp('Target');
  const tries = await Promise.all(Array.from({ length: 12 }, (_, i) => call('POST', 'login', { nick: 'Target', pin: String(500000 + i) }, { ip: `198.51.100.${i}` })));
  assert.equal(tries.filter((r) => r.status === 401).length, 5);
  assert.equal(tries.filter((r) => r.status === 429).length, 7);
  assert.equal((await call('POST', 'login', { nick: 'Target', pin: '480213' })).status, 429);
});

test('saving from an old copy returns the newer one', async () => {
  const a = await signUp('Sync', '480213');
  const p1 = { ...fresh(), level: [3, 1, 1], cleared: [2, 0, 0], points: 2 };
  assert.deepEqual((await call('PUT', 'progress', { rev: 1, progress: p1 }, a)).body, { rev: 2 });
  const late = await call('PUT', 'progress', { rev: 1, progress: fresh() }, a);
  assert.equal(late.status, 409);
  assert.deepEqual(late.body.progress.level, [3, 1, 1]);
});

test('merging keeps the further progress and the newest saved game', () => {
  const save = (diff, level, at) => ({ diff, level, at });
  const m = merge(
    { ...fresh(), level: [5, 1, 1], cleared: [4, 0, 0], best: [90, 0, 0], stars: 9, save: save(0, 5, 10) },
    { ...fresh(), level: [3, 2, 1], cleared: [2, 1, 0], best: [70, 300, 0], stars: 5, save: save(0, 3, 99) });
  assert.deepEqual([m.level, m.cleared, m.best, m.points, m.stars], [[5, 2, 1], [4, 1, 0], [70, 300, 0], 6, 9]);
  assert.equal(m.save.level, 5);
});

test('leaderboards are separate, ignore repeats and reject invented results', async () => {
  const a = await signUp('Alice'), b = await signUp('Bob');
  const fast = solve(0, 60);
  const good = { ...solve(0, 200) };
  await call('POST', 'solves', { solves: [good, solve(0, 300)] }, a);
  await call('POST', 'solves', { solves: [fast] }, b);
  await call('POST', 'solves', { solves: [fast] }, b);
  const wrong = { ...solve(0, 100), solution: '123456789'.repeat(9) };
  const filled = { ...solve(0, 100) }; filled.puzzle = filled.solution;
  assert.equal((await call('POST', 'solves', { solves: [wrong, filled, solve(0, 3), { ...solve(2, 90), diff: 7 }, null] }, b)).body.accepted, 0);
  const count = (await call('GET', 'ranks?diff=0&by=count', null, b)).body;
  assert.deepEqual(count.top, [{ nick: 'Alice', solved: 2, best: 200 }, { nick: 'Bob', solved: 1, best: 60 }]);
  assert.deepEqual(count.mine, { place: 2, nick: 'Bob', solved: 1, best: 60 });
  const time = (await call('GET', 'ranks?diff=0&by=time')).body;
  assert.deepEqual([time.top.map((r) => r.nick), time.mine], [['Bob', 'Alice'], null]);
  assert.deepEqual((await call('GET', 'ranks?diff=2&by=time')).body.top, []);
  assert.equal((await call('POST', 'solves', { solves: [fast] })).status, 401);
  await call('DELETE', 'me', {}, a);
  assert.deepEqual((await call('GET', 'ranks?diff=0&by=count')).body.top.map((r) => r.nick), ['Bob']);
  assert.equal((await signUp('Alice')).status, 200);
});
