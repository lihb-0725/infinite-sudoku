import { CODES, LANG_NAMES, STRINGS } from './i18n.js';
import { clues, generateLevel, lastCells } from './sudoku.js';
import { fresh, merge, pick } from './progress.js';

const REPO_URL = 'https://github.com/lihb-0725/infinite-sudoku';
const RANK_PTS = [0, 10, 30, 60, 100, 160, 250, 400];
const $ = (id) => document.getElementById(id);

// ---------- Storage (falls back to memory when the browser blocks it) ----------
const KEY = 'infinite-sudoku';
// lang, autoFill: settings of this device. nick: logged-in account. owner: account the local progress belongs to (kept when a login expires).
// rev: cloud version last seen. dirty: has unsaved progress. solves: results waiting for the leaderboard.
let data = { ...fresh(), lang: null, autoFill: true, nick: null, owner: null, rev: 0, dirty: false, solves: [] };
// The Android app opens these same files and provides window.AndroidApp.
const app = window.AndroidApp;
try {
  const saved = localStorage.getItem(KEY) || app?.oldProgress(); // progress from Android app 1.x
  if (saved) data = { ...data, ...JSON.parse(saved) };
} catch { /* start fresh */ }
function store() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* play without saving */ } }
/** Call after changing progress: keeps it on this device now and in the cloud soon. */
function changed() {
  data.dirty = true;
  store();
  if (data.nick) syncTimer ??= setTimeout(sync, 20000);
}

// ---------- Cloud ----------
let syncTimer = null;
let syncing = null;

async function api(method, path, body) {
  let res, reply;
  try {
    res = await fetch('/api/' + path, {
      method, keepalive: method !== 'GET',
      ...(body ? { body: JSON.stringify(body) } : {}),
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
    });
    reply = await res.json();
  } catch { throw Object.assign(new Error('net'), { code: 'net' }); }
  if (!res.ok) throw Object.assign(new Error(reply.error), { code: reply.error, status: res.status, reply });
  return reply;
}

/** Sends local progress and results, or fetches progress made on other devices. True when all is saved. */
function sync() {
  clearTimeout(syncTimer);
  syncTimer = null;
  if (!data.nick) return Promise.resolve(false);
  return syncing ??= runSync().finally(() => { syncing = null; if (data.dirty && data.nick && navigator.onLine) syncTimer ??= setTimeout(sync, 20000); });
}

async function runSync() {
  const nick = data.nick;
  const same = () => data.nick === nick; // the player may log out while a request is under way
  try {
    if (!data.dirty) {
      const cloud = await api('GET', 'me');
      if (!same()) return false;
      if (cloud.rev !== data.rev) takeCloud(cloud);
    }
    for (let tries = 0; data.dirty && tries < 4; tries++) {
      data.dirty = false;
      try {
        const { rev } = await api('PUT', 'progress', { rev: data.rev, progress: pick(data) });
        if (!same()) return false;
        data.rev = rev;
      } catch (e) {
        if (!same()) return false;
        data.dirty = true;
        if (e.code !== 'conflict') throw e;
        takeCloud(e.reply);
      }
    }
    while (data.solves.length) {
      const batch = data.solves.slice(0, 50);
      await api('POST', 'solves', { solves: batch });
      if (!same()) return false;
      data.solves.splice(0, batch.length);
    }
    store();
  } catch (e) {
    if (same() && e.code === 'session') data.nick = null;
    store();
  }
  if (!G.active && !$('menu').hidden) renderMenu();
  return same() && !data.dirty && !data.solves.length;
}

/** Combines the cloud copy with what is on this device. */
function takeCloud(cloud) {
  const both = merge(pick(data), cloud.progress);
  Object.assign(data, both, { rev: cloud.rev, dirty: JSON.stringify(both) !== JSON.stringify(pick({ ...fresh(), ...cloud.progress })) });
  store();
}

/** Guest progress joins the account; progress that belongs to another account does not. */
async function signIn(path, nick, pin) {
  const mine = !data.owner || data.owner.toLowerCase() === nick.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase();
  const own = mine && !(path === 'register' && data.owner);
  const local = own ? pick(data) : fresh();
  const cloud = await api('POST', path, path === 'register' ? { nick, pin, progress: local } : { nick, pin });
  Object.assign(data, local, { nick: cloud.nick, owner: cloud.nick, solves: own ? data.solves : [] });
  takeCloud(cloud);
  sync();
}

// ---------- Language ----------
function detectLanguage() {
  for (const tag of navigator.languages || [navigator.language || 'en']) {
    const parts = tag.split('-');
    let code = parts[0].toLowerCase();
    if (code === 'zh') return parts.some((p) => /^(hant|tw|hk|mo)$/i.test(p)) && !/hans/i.test(tag) ? 'zh-Hant' : 'zh';
    if (code === 'no' || code === 'nn') code = 'nb';
    if (code === 'in') code = 'id';
    if (CODES.includes(code)) return code;
  }
  return 'en';
}
let lang = CODES.indexOf(CODES.includes(data.lang) ? data.lang : detectLanguage());
const t = (k) => STRINGS[k][lang];
const f = (k, ...args) => { let i = 0; return t(k).replace(/%[ds]/g, () => args[i++]); };
const diffName = (d) => t('d' + d);

function el(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  const { attrs, ...rest } = props;
  Object.assign(e, rest);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  e.append(...children);
  return e;
}

function fmt(s) {
  const p = (n) => String(n).padStart(2, '0');
  const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${p(m)}:${p(s % 60)}`;
}

// ---------- Menu ----------
function savedGame() {
  const s = data.save;
  return s && s.level === data.level[s.diff] && [s.puzzle, s.solution, s.cur, s.notes].every((a) => a?.length === 81) ? s : null;
}

function showMenu() {
  if (dialog.open) dialog.close();
  saveGame();
  G.active = false;
  sync();
  G.job++; // drop a puzzle that is still being generated
  $('game').hidden = true;
  $('menu').hidden = false;
  renderMenu();
  scrollTo(0, 0);
}

function renderMenu() {
  const pts = data.points;
  const ri = RANK_PTS.filter((p) => pts >= p).length - 1;
  const top = ri === RANK_PTS.length - 1;
  const legend = Math.floor((pts - 400) / 200) + 1;
  const nextAt = top ? 400 + legend * 200 : RANK_PTS[ri + 1];
  const prevAt = top ? nextAt - 200 : RANK_PTS[ri];
  const code = CODES[lang];
  const short = { zh: '中', 'zh-Hant': '繁' }[code] || code.toUpperCase();
  const cleared = data.cleared.reduce((a, b) => a + b);

  const nodes = [
    el('div', { className: 'head' },
      el('h1', { textContent: t('app') }),
      el('button', { type: 'button', className: 'lang', textContent: '🌐 ' + short, onclick: chooseLanguage, attrs: { 'aria-label': t('langTitle') } })),
    el('p', { className: 'sub', textContent: t('subtitle') }),
    el('section', { className: 'rank' },
      t('curRank'),
      el('strong', { textContent: top ? f('legendLv', legend) : t('r' + ri) }),
      f('stats', pts, cleared, data.stars),
      el('div', { className: 'bar' }, el('i', { attrs: { style: `width:${((pts - prevAt) / (nextAt - prevAt)) * 100}%` } })),
      f('toNext', nextAt - pts)),
  ];
  nodes.push(el('section', { className: 'account' },
    el('div', {},
      el('b', { textContent: data.nick ? '👤 ' + data.nick : t('accSub') }),
      ...(data.nick ? [el('small', { textContent: t(data.dirty || data.solves.length ? 'unsynced' : 'synced') })] : [])),
    el('div', { className: 'row' },
      ...(data.nick ? [el('button', { type: 'button', textContent: t('logout'), onclick: accountDialog })] : [
        el('button', { type: 'button', className: 'main', textContent: t('register'), onclick: () => signInDialog('register') }),
        el('button', { type: 'button', textContent: t('login'), onclick: () => signInDialog('login') })]),
      el('button', { type: 'button', textContent: '🏆 ' + t('ranks'), onclick: () => ranksDialog(0, 'count') }))));
  const s = savedGame();
  if (s) {
    nodes.push(el('button', {
      type: 'button', className: 'continue', textContent: f('continue', diffName(s.diff), s.level, fmt(s.elapsed)),
      onclick: () => startDifficulty(s.diff),
    }));
  }
  nodes.push(el('h2', { textContent: t('choose') }));
  nodes.push(el('div', { className: 'cards' }, ...[0, 1, 2].map((d) => el('button',
    { type: 'button', className: 'card', onclick: () => startDifficulty(d), attrs: { style: `--c:var(--d${d})` } },
    el('span', { className: 'badge', textContent: [...diffName(d)][0], attrs: { 'aria-hidden': 'true' } }),
    el('span', { className: 'txt' },
      el('b', { textContent: f('lvTitle', diffName(d), data.level[d]) }),
      el('small', { textContent: t('desc' + d) }),
      el('small', { textContent: f('cardStats', data.cleared[d], data.best[d] ? fmt(data.best[d]) : '--:--', clues(d, data.level[d])) })),
    el('span', { className: 'go', textContent: '›', attrs: { 'aria-hidden': 'true' } })))));
  nodes.push(el('label', { className: 'setting' },
    el('span', {}, el('b', { textContent: t('autoFill') }), el('small', { textContent: t('autoFillSub') })),
    el('input', { type: 'checkbox', checked: data.autoFill, onchange: (e) => { data.autoFill = e.target.checked; store(); }, attrs: { role: 'switch' } })));
  nodes.push(el('section', { className: 'like' },
    el('div', {}, el('b', { textContent: t('likeAsk') }), el('small', { textContent: t(data.liked ? 'likedSub' : 'likeSub') })),
    el('button', {
      type: 'button', className: data.liked ? 'on' : '', textContent: data.liked ? '❤ ' + t('liked') : '♡ ' + t('like'),
      onclick: () => { data.liked = !data.liked; changed(); renderMenu(); if (data.liked) thankYou(); },
    })));
  nodes.push(el('p', { className: 'tip', textContent: t('tip') }));
  $('menu').replaceChildren(...nodes);
}

// ---------- Game state ----------
const G = {
  active: false, job: 0, diff: 0, level: 1, puzzle: null, solution: null, cur: null, notes: null,
  sel: -1, noting: false, solved: false, elapsed: 0, mistakes: 0, hints: 0, undo: [],
  auto: [], // cells the last move filled in by itself, in order
};
const AUTO_STEP = 180; // ms between them; the highlight itself is in style.css
const playing = () => G.active && G.puzzle && !G.solved;

function saveGame() {
  if (!playing()) return;
  const { diff, level, puzzle, solution, cur, notes, elapsed, mistakes, hints } = G;
  data.save = { diff, level, puzzle, solution, cur, notes, elapsed, mistakes, hints, at: Date.now() };
  changed();
}

function startDifficulty(d) {
  const s = savedGame();
  enterGame();
  if (s && s.diff === d) {
    load(JSON.parse(JSON.stringify(s)));
  } else {
    newPuzzle(d);
  }
}

function load(s) {
  Object.assign(G, s, { sel: -1, noting: false, solved: false, undo: [], auto: [] });
  $('status').textContent = '';
  autoFill(); // the clues, or a game saved before, may already leave one cell in a row
  afterMove();
}

function newPuzzle(d) {
  const level = data.level[d];
  Object.assign(G, { diff: d, level, puzzle: null, sel: -1, noting: false, solved: false, undo: [], auto: [], elapsed: 0, mistakes: 0, hints: 0 });
  $('status').textContent = t('generating');
  refresh();
  const id = ++G.job;
  makePuzzle(id, d, level, ({ puzzle, solution }) => {
    if (id !== G.job) return;
    load({ puzzle, solution, cur: puzzle.slice(), notes: new Array(81).fill(0) });
  });
}

/** Generates in a worker so the page stays responsive; on the page itself where workers are blocked. */
function makePuzzle(id, diff, level, done) {
  const local = () => setTimeout(() => done(generateLevel(diff, level)), 30);
  try {
    const w = new Worker(new URL('worker.js', import.meta.url), { type: 'module' });
    w.onmessage = (e) => { w.terminate(); done(e.data); };
    w.onerror = (e) => { e.preventDefault(); w.terminate(); local(); };
    w.postMessage({ id, diff, level });
  } catch { local(); }
}

function enterGame() {
  $('menu').hidden = true;
  $('game').hidden = false;
  G.active = true;
  scrollTo(0, 0);
  // Lets the phone's back button or gesture return to the menu instead of leaving the site.
  try { if (!history.state?.game) history.pushState({ game: true }, ''); } catch { /* sandboxed page */ }
}

function leaveGame() {
  if (history.state?.game) history.back(); else showMenu();
}

// ---------- Game UI ----------
const cells = Array.from({ length: 81 }, (_, i) => el('button', { type: 'button', className: 'cell', tabIndex: -1, onclick: () => select(i) }));
$('board').append(...cells);
const numBtns = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => el('button', { type: 'button', textContent: n, onclick: () => enter(n) }));
$('nums').append(...numBtns);
const TOOLS = [['undo', '↶', undo], ['erase', '⌫', erase], ['notes', '✎', toggleNotes], ['hint', '💡', hint]];
const toolBtns = TOOLS.map(([, icon, run]) => el('button', { type: 'button', onclick: run },
  el('span', { textContent: icon, attrs: { 'aria-hidden': 'true' } }), el('em')));
$('tools').append(...toolBtns);
$('back').onclick = leaveGame;

function applyLanguage() {
  const code = CODES[lang];
  document.documentElement.lang = { zh: 'zh-Hans' }[code] || code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t('app');
  $('back').textContent = t('menu');
  TOOLS.forEach(([k], i) => { toolBtns[i].lastChild.textContent = t(k); toolBtns[i].title = t(k); });
}

function refresh() {
  const { puzzle, solution, cur, notes, sel } = G;
  $('title').textContent = f('lvTitle', diffName(G.diff), G.level);
  $('title').style.color = `var(--d${G.diff})`;
  toolBtns[2].setAttribute('aria-pressed', G.noting);
  $('nums').classList.toggle('noting', G.noting);
  const placed = new Array(10).fill(0);
  const sr = Math.floor(sel / 9), sc = sel % 9, sv = puzzle && sel >= 0 ? cur[sel] : 0;
  cells.forEach((c, i) => {
    if (!puzzle) { c.className = 'cell'; c.replaceChildren(); c.removeAttribute('aria-label'); return; }
    const v = cur[i], r = Math.floor(i / 9), col = i % 9;
    const wrong = v !== 0 && v !== solution[i];
    if (v && !wrong) placed[v]++;
    const cls = ['cell'];
    if (puzzle[i]) cls.push('given');
    if (sel >= 0 && (r === sr || col === sc || (Math.floor(r / 3) === Math.floor(sr / 3) && Math.floor(col / 3) === Math.floor(sc / 3)))) cls.push('peer');
    if (sv && v === sv) cls.push('same');
    if (wrong) cls.push('wrong');
    if (i === sel) cls.push('sel');
    const step = G.auto.indexOf(i);
    if (step >= 0) { cls.push('auto'); c.style.setProperty('--wait', `${(step + 1) * AUTO_STEP}ms`); }
    c.className = cls.join(' ');
    c.tabIndex = i === (sel < 0 ? 0 : sel) ? 0 : -1;
    c.setAttribute('aria-label', `${r + 1}-${col + 1}: ${v || ''}`);
    if (v) c.textContent = v;
    else if (notes[i]) {
      c.replaceChildren(el('span', { className: 'notes' }, ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) =>
        el('span', { className: n === sv ? 'hl' : '', textContent: notes[i] & (1 << n) ? n : '' }))));
    } else c.replaceChildren();
  });
  numBtns.forEach((b, i) => b.classList.toggle('done', placed[i + 1] >= 9));
  updateInfo();
}

function updateInfo() {
  $('timer').textContent = fmt(G.elapsed);
  $('info').textContent = f('info', G.mistakes, G.hints, G.puzzle ? G.puzzle.filter(Boolean).length : 0);
}

// ---------- Moves ----------
function select(i) {
  if (!G.active || !G.puzzle) return;
  G.sel = i;
  refresh();
}

function pushUndo(cell) {
  G.auto = [];
  G.undo.push([cell, G.cur.slice(), G.notes.slice()]);
  if (G.undo.length > 300) G.undo.shift();
}

function clearPeerNotes(cell, v) {
  const r = Math.floor(cell / 9), c = cell % 9, br = r - (r % 3), bc = c - (c % 3), keep = ~(1 << v);
  for (let k = 0; k < 9; k++) {
    G.notes[r * 9 + k] &= keep;
    G.notes[k * 9 + c] &= keep;
    G.notes[(br + Math.floor(k / 3)) * 9 + bc + (k % 3)] &= keep;
  }
}

/** Fills in the last empty cell of a row, column or box. Part of the player's move, so one undo takes it all back. */
function autoFill(cell) {
  if (!data.autoFill) return;
  G.auto = lastCells(G.cur, G.solution, cell);
  for (const i of G.auto) {
    G.cur[i] = G.solution[i];
    G.notes[i] = 0;
    clearPeerNotes(i, G.cur[i]);
  }
}

function afterMove() {
  refresh();
  if (G.cur.every((v, i) => v === G.solution[i])) win(); else saveGame();
}

function enter(n) {
  const s = G.sel;
  if (!playing() || s < 0 || G.puzzle[s]) return;
  if (G.noting) {
    if (G.cur[s]) return;
    pushUndo(s);
    G.notes[s] ^= 1 << n;
  } else {
    if (G.cur[s] === n) return;
    pushUndo(s);
    G.cur[s] = n;
    G.notes[s] = 0;
    if (n !== G.solution[s]) G.mistakes++; else { clearPeerNotes(s, n); autoFill(s); }
  }
  afterMove();
}

function undo() {
  if (!playing() || !G.undo.length) return;
  const [cell, cur, notes] = G.undo.pop();
  G.auto = [];
  G.cur = cur;
  G.notes = notes;
  G.sel = cell;
  afterMove();
}

function erase() {
  const s = G.sel;
  if (!playing() || s < 0 || G.puzzle[s] || (!G.cur[s] && !G.notes[s])) return;
  pushUndo(s);
  const mistake = G.cur[s] && G.cur[s] !== G.solution[s];
  G.cur[s] = 0;
  G.notes[s] = 0;
  if (mistake) autoFill(s); // a right number that the player takes out stays out
  afterMove();
}

function toggleNotes() {
  if (!playing()) return;
  G.noting = !G.noting;
  refresh();
}

function hint() {
  if (!playing()) return;
  let i = G.sel;
  if (i < 0 || G.cur[i] === G.solution[i]) {
    const open = [...G.cur.keys()].filter((k) => G.cur[k] !== G.solution[k]);
    i = open[Math.floor(Math.random() * open.length)];
  }
  pushUndo(i);
  G.cur[i] = G.solution[i];
  G.notes[i] = 0;
  clearPeerNotes(i, G.cur[i]);
  autoFill(i);
  G.hints++;
  G.sel = i;
  afterMove();
}

function win() {
  G.solved = true;
  const { diff: d, level, mistakes, hints, elapsed } = G;
  const stars = mistakes + hints === 0 ? 3 : mistakes + hints <= 3 ? 2 : 1;
  if (level === data.level[d]) { // otherwise another device already cleared this level
    data.level[d]++;
    data.cleared[d]++;
    data.points += d + 1;
    data.stars += stars;
  }
  if (!data.best[d] || elapsed < data.best[d]) data.best[d] = elapsed;
  data.save = null;
  if (hints === 0) {
    data.solves.push({ diff: d, level, puzzle: G.puzzle.join(''), solution: G.solution.join(''), elapsed });
    data.solves = data.solves.slice(-500);
  }
  changed();
  sync();
  const show = () => ask({
    title: f('winTitle', level),
    message: f('winMsg', '★'.repeat(stars) + '☆'.repeat(3 - stars), fmt(elapsed), mistakes, hints, d + 1),
    actions: [[t('back'), leaveGame], [t('next'), () => newPuzzle(d)]],
    dismissable: false,
  });
  if (!G.auto.length) { show(); return; }
  const { job, puzzle } = G; // let the player see the last cells fill in first
  setTimeout(() => { if (G.active && G.solved && G.job === job && G.puzzle === puzzle) show(); }, G.auto.length * AUTO_STEP + 700);
}

// ---------- Dialogs ----------
const dialog = $('dialog');
let dismissable = true;
dialog.addEventListener('cancel', (e) => { if (!dismissable) e.preventDefault(); });
dialog.addEventListener('click', (e) => { if (e.target === dialog && dismissable) dialog.close(); });

function ask({ title, message, body, actions = [], dismissable: can = true }) {
  dismissable = can;
  dialog.replaceChildren(
    el('h2', { textContent: title }),
    ...(message ? [el('p', { textContent: message })] : []),
    ...(body ? [body] : []),
    ...(actions.length ? [el('div', { className: 'actions' }, ...actions.map(([label, run], i) => el('button', {
      type: 'button', className: i === actions.length - 1 ? 'main' : '', textContent: label,
      onclick: () => { dialog.close(); run?.(); },
    })))] : []));
  if (!dialog.open) dialog.showModal();
}

function chooseLanguage() {
  ask({
    title: t('langTitle'),
    body: el('div', { className: 'langs' }, ...LANG_NAMES.map((name, i) => el('button', {
      type: 'button', textContent: name, attrs: { lang: CODES[i], 'aria-current': String(i === lang) },
      onclick: () => { lang = i; data.lang = CODES[i]; store(); dialog.close(); applyLanguage(); renderMenu(); },
    }))),
  });
  dialog.querySelector('[aria-current="true"]').scrollIntoView({ block: 'center' });
}

function thankYou() {
  ask({
    title: t('thanksTitle'), message: t('thanksMsg'),
    actions: [[t('later')], [t('star'), () => window.open(REPO_URL, '_blank', 'noopener')]],
  });
}

// ---------- Account dialogs ----------
const ERRORS = { taken: 'errTaken', login: 'errLogin', nick: 'errNick', pin: 'errPin', many: 'errMany' };
const errorText = (e) => t(ERRORS[e.code] || 'errNet');

function signInDialog(mode) {
  const isNew = mode === 'register';
  const nick = el('input', { name: 'nick', required: true, maxLength: 32, autocomplete: 'username', autocapitalize: 'off', spellcheck: false });
  const pin = el('input', { name: 'pin', type: 'password', required: true, maxLength: 6, inputMode: 'numeric', autocomplete: isNew ? 'new-password' : 'current-password' });
  const error = el('p', { className: 'error', attrs: { role: 'alert' } });
  const send = el('button', { type: 'submit', className: 'main', textContent: t(mode) });
  const form = el('form', {
    noValidate: true,
    onsubmit: async (e) => {
      e.preventDefault();
      if (send.disabled) return;
      error.textContent = '';
      if (!/^[0-9]{6}$/.test(pin.value)) { error.textContent = t('errPin'); pin.focus(); return; }
      send.disabled = true;
      try {
        await signIn(mode, nick.value, pin.value);
        dialog.close();
        renderMenu();
      } catch (err) { error.textContent = errorText(err); send.disabled = false; }
    },
  },
  el('label', {}, t('nick'), nick),
  el('label', {}, t('pin'), pin),
  ...(isNew ? [el('small', { textContent: t('keepPin') + ' ' + t('publicNick') })] : []),
  error,
  el('div', { className: 'actions' },
    el('button', { type: 'button', textContent: t(isNew ? 'login' : 'register'), onclick: () => signInDialog(isNew ? 'login' : 'register') }), send));
  ask({ title: t(mode), body: form });
  nick.focus();
}

function accountDialog() {
  const error = el('p', { className: 'error', attrs: { role: 'alert' } });
  const run = (work) => async () => {
    try { await work(); dialog.close(); renderMenu(); } catch (e) { error.textContent = errorText(e); }
  };
  const logout = run(async () => {
    await sync(); // a sync already under way may miss the latest move
    if (data.nick && (data.dirty || data.solves.length) && !await sync() && data.nick) throw { code: 'net' }; // would lose progress
    await api('POST', 'logout', {});
    Object.assign(data, fresh(), { nick: null, owner: null, rev: 0, dirty: false, solves: [] });
    store();
  });
  const remove = run(async () => {
    await api('DELETE', 'me', {});
    Object.assign(data, { nick: null, owner: null, rev: 0 });
    store();
  });
  ask({
    title: data.nick,
    body: el('div', {}, error, el('div', { className: 'actions' },
      el('button', {
        type: 'button', className: 'danger', textContent: t('del'),
        onclick: () => ask({
          title: t('del'), message: t('delAsk'),
          body: el('div', {}, error, el('div', { className: 'actions' },
            el('button', { type: 'button', textContent: t('cancel'), onclick: () => dialog.close() }),
            el('button', { type: 'button', className: 'danger', textContent: t('del'), onclick: remove }))),
        }),
      }),
      el('button', { type: 'button', className: 'main', textContent: t('logout'), onclick: logout }))),
  });
}

// ---------- Leaderboard ----------
let ranksJob = 0;

async function ranksDialog(diff, by) {
  const job = ++ranksJob;
  const list = el('ol', { className: 'ranks' }, el('li', { className: 'note', textContent: '…' }));
  const tab = (on, label, run) => el('button', { type: 'button', textContent: label, onclick: run, attrs: { 'aria-pressed': String(on) } });
  ask({
    title: '🏆 ' + t('ranks'),
    body: el('div', { className: 'ranks-body' },
      el('div', { className: 'tabs' }, ...[0, 1, 2].map((d) => tab(d === diff, diffName(d), () => ranksDialog(d, by)))),
      el('div', { className: 'tabs' }, tab(by === 'count', t('byCount'), () => ranksDialog(diff, 'count')), tab(by === 'time', t('byTime'), () => ranksDialog(diff, 'time'))),
      list,
      el('small', { className: 'note', textContent: t('rankNote') })),
  });
  const row = (r, place, me) => el('li', { className: me ? 'me' : '' },
    el('span', { className: 'place', textContent: { 1: '🥇', 2: '🥈', 3: '🥉' }[place] || place }),
    el('bdi', { textContent: r.nick }),
    el('b', { textContent: by === 'count' ? r.solved : fmt(r.best) }),
    el('small', { textContent: by === 'count' ? fmt(r.best) : '× ' + r.solved }));
  try {
    const { top, mine } = await api('GET', `ranks?diff=${diff}&by=${by}`);
    if (job !== ranksJob) return;
    list.replaceChildren(...top.map((r, i) => row(r, i + 1, mine?.place === i + 1)));
    if (mine && mine.place > top.length) list.append(row(mine, mine.place, true));
    if (!top.length) list.append(el('li', { className: 'note', textContent: t('rankEmpty') }));
  } catch (e) {
    if (job === ranksJob) list.replaceChildren(el('li', { className: 'note', textContent: errorText(e) }));
  }
}

// ---------- Keyboard, timer, lifecycle ----------
addEventListener('keydown', (e) => {
  if (!G.active || dialog.open || e.altKey) return;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k === 'z') { e.preventDefault(); undo(); }
    return;
  }
  const move = { arrowup: -9, arrowdown: 9, arrowleft: -1, arrowright: 1 }[k];
  if (move && G.puzzle) {
    e.preventDefault();
    select(G.sel < 0 ? 40 : (G.sel + move + 81) % 81);
    cells[G.sel].focus();
  } else if (/^[1-9]$/.test(k)) enter(Number(k));
  else if (k === 'backspace' || k === 'delete' || k === '0') { e.preventDefault(); erase(); }
  else if (k === 'n') toggleNotes();
  else if (k === 'h') hint();
  else if (k === 'u') undo();
  else if (k === 'escape') leaveGame();
});

setInterval(() => {
  if (playing() && !document.hidden) { G.elapsed++; updateInfo(); }
}, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); sync(); });
addEventListener('online', sync);
addEventListener('pagehide', saveGame);
addEventListener('popstate', () => {
  if (!history.state?.game) showMenu();
  else if (savedGame()) startDifficulty(savedGame().diff);
  else history.back();
});

applyLanguage();
if (history.state?.game && savedGame()) startDifficulty(savedGame().diff); // page was reloaded mid-game
else { try { if (history.state?.game) history.replaceState(null, ''); } catch { /* sandboxed page */ } renderMenu(); }
sync();

if (!app && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* online only */ });
