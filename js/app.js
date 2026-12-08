// Home screen: guest grid (from guests.json), ticks in localStorage, hidden settings, service worker.
import { STORAGE, GUESTS_URL, FIG_DIR, SW_URL, LONG_PRESS_MS, GRID, BAG, COPY, RESET_CODE } from './config.js';
import { createReveal } from './reveal.js';
import { startAttract } from './attract.js';

const $ = (selector) => document.querySelector(selector);
const tilesById = new Map();
let guests = [];

/* ---------- storage ---------- */

function readRevealed() {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORAGE.revealed)) || []);
  } catch {
    return new Set();
  }
}

function saveRevealed(set) {
  try {
    localStorage.setItem(STORAGE.revealed, JSON.stringify([...set]));
  } catch { /* private mode: ticks last this session only */ }
}

function isConfettiOn() {
  try {
    return localStorage.getItem(STORAGE.confetti) !== 'off';
  } catch {
    return true;
  }
}

function saveConfetti(on) {
  try {
    localStorage.setItem(STORAGE.confetti, on ? 'on' : 'off');
  } catch { /* ignore */ }
}

const revealed = readRevealed();

/* ---------- guests and groups ---------- */

// Groups in the order of their lowest `order`; guests inside by `order`, then name.
function groupGuests(list) {
  const byOrder = (a, b) => a.order - b.order || a.name.localeCompare(b.name, 'en-GB');
  const groups = new Map();
  [...list].sort(byOrder).forEach((guest) => {
    if (!groups.has(guest.group)) groups.set(guest.group, []);
    groups.get(guest.group).push(guest);
  });
  return [...groups.entries()].map(([name, members]) => ({ name, members }));
}

function setTileState(tile, guest) {
  const done = revealed.has(guest.id);
  tile.classList.toggle('is-revealed', done);
  tile.querySelector('.tile__state').textContent = done ? `, ${COPY.revealedSuffix}` : '';
}

function makeTile(guest) {
  const tile = $('#tile-template').content.firstElementChild.cloneNode(true);
  tile.dataset.id = guest.id;
  tile.querySelector('.tile__name').textContent = guest.name;
  setTileState(tile, guest);
  tilesById.set(guest.id, tile);
  return tile;
}

function renderGroups(groups) {
  const wrap = document.createElement('div');
  wrap.className = 'guests__groups';
  groups.forEach((group) => {
    const section = $('#group-template').content.firstElementChild.cloneNode(true);
    const title = section.querySelector('.group__title');
    title.textContent = group.name;
    title.hidden = !group.name; // no group text: one plain alphabetical grid, no heading
    const tiles = section.querySelector('.group__tiles');
    group.members.forEach((guest) => tiles.append(makeTile(guest)));
    wrap.append(section);
  });
  $('#guests').replaceChildren(wrap);
}

/* ---------- fit the grid to the guest count and viewport ---------- */

function tileHeight(tileW) {
  const bagH = (tileW * GRID.bagShare * BAG.h) / BAG.w;
  return Math.max(GRID.tileMinH, bagH + GRID.nameLineH + GRID.tilePadY);
}

// Lay the groups out on paper (flex-wrap rows) and return the total height for this tile width.
function layoutHeight(groups, tileW, availW) {
  const maxCols = Math.max(1, Math.floor((availW + GRID.tileGap) / (tileW + GRID.tileGap)));
  const tileH = tileHeight(tileW);
  let rowW = 0;
  let rowH = 0;
  let total = 0;
  groups.forEach((group) => {
    const cols = Math.min(group.members.length, maxCols);
    const rows = Math.ceil(group.members.length / cols);
    const w = Math.min(availW, Math.max(cols * tileW + (cols - 1) * GRID.tileGap, group.titleW));
    const h = (group.name ? GRID.headingH : 0) + rows * tileH + (rows - 1) * GRID.tileGap;
    if (rowW > 0 && rowW + GRID.groupGapX + w > availW) {
      total += rowH + GRID.groupGapY;
      rowW = 0;
      rowH = 0;
    }
    rowW += (rowW > 0 ? GRID.groupGapX : 0) + w;
    rowH = Math.max(rowH, h);
  });
  return total + rowH;
}

function fitGrid(groups) {
  const scroller = $('#guests');
  const style = getComputedStyle(scroller);
  const wrap = scroller.querySelector('.guests__groups');
  const availW = Math.min(wrap.clientWidth, scroller.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
  const availH = scroller.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
  wrap.querySelectorAll('.group__title').forEach((title, i) => { groups[i].titleW = title.scrollWidth; });

  let tileW = GRID.tileMaxW;
  while (tileW > GRID.tileMinW && layoutHeight(groups, tileW, availW) > availH) tileW -= GRID.tileStep;
  applyTileW(groups, wrap, tileW, availW);
  // The estimate assumes one-line names; long ones ("Dan Stoodley") can wrap at small sizes, so measure and step down.
  while (tileW > GRID.tileMinW && scroller.scrollHeight > scroller.clientHeight + 1) {
    tileW -= GRID.tileStep;
    applyTileW(groups, wrap, tileW, availW);
  }
}

function applyTileW(groups, wrap, tileW, availW) {
  const root = document.documentElement.style;
  root.setProperty('--mt-tile-w', `${tileW}px`);
  root.setProperty('--mt-tile-bag-scale', String((tileW * GRID.bagShare) / BAG.w));
  root.setProperty('--mt-tile-gap', `${GRID.tileGap}px`);
  root.setProperty('--mt-group-gap-x', `${GRID.groupGapX}px`);
  root.setProperty('--mt-group-gap-y', `${GRID.groupGapY}px`);
  const maxCols = Math.max(1, Math.floor((availW + GRID.tileGap) / (tileW + GRID.tileGap)));
  wrap.querySelectorAll('.group__tiles').forEach((tiles, i) => {
    tiles.style.setProperty('--mt-cols', String(Math.min(groups[i].members.length, maxCols)));
  });
}

/* ---------- tiles: press feedback and the one tap handler ---------- */

function bindTiles(reveal) {
  const grid = $('#guests');
  let pressed = null;
  const release = () => {
    pressed?.classList.remove('is-pressed');
    pressed = null;
  };
  grid.addEventListener('pointerdown', (event) => {
    if (reveal.isBusy() || reveal.isOpen()) return;
    pressed = event.target.closest('.tile');
    pressed?.classList.add('is-pressed');
  });
  ['pointerup', 'pointercancel'].forEach((type) => document.addEventListener(type, release));
  grid.addEventListener('scroll', release, { passive: true });

  grid.addEventListener('click', (event) => {
    const tile = event.target.closest('.tile');
    if (!tile || reveal.isBusy() || reveal.isOpen()) return;
    const guest = guests.find((g) => g.id === tile.dataset.id);
    reveal.open(guest, tile, revealed.has(guest.id));
  });
}

/* ---------- hidden settings ---------- */

async function countCachedFigs() {
  if (!('caches' in window)) return null;
  const checks = guests.map(async (guest) => {
    const [webp, png] = await Promise.all([
      caches.match(new URL(`${FIG_DIR}${guest.id}.webp`, document.baseURI).href),
      caches.match(new URL(`${FIG_DIR}${guest.id}.png`, document.baseURI).href),
    ]);
    return Boolean(webp && png);
  });
  return (await Promise.all(checks)).filter(Boolean).length;
}

async function refreshStatus() {
  const status = $('#settings-status');
  status.textContent = COPY.statusChecking;
  const ready = await countCachedFigs();
  if (ready === null) status.textContent = COPY.statusNoCache;
  else status.textContent = ready === guests.length ? COPY.statusAll(ready) : COPY.statusSome(ready, guests.length);
}

function showConfetti(on) {
  $('#confetti-toggle').setAttribute('aria-checked', String(on));
}

function openSettings() {
  const dialog = $('#settings');
  if (dialog.open || document.querySelector('.reveal:not([hidden])')) return;
  showConfetti(isConfettiOn());
  dialog.showModal();
  refreshStatus();
}

function bindSettings() {
  $('#confetti-toggle').addEventListener('click', () => {
    const on = !isConfettiOn();
    saveConfetti(on);
    showConfetti(on);
  });
  $('#reset-from-settings').addEventListener('click', openReset);
}

/* ---------- reset all ticks (behind RESET_CODE) ---------- */

let resetTimer = 0;

function openReset() {
  const dialog = $('#reset-dialog');
  if (dialog.open || document.querySelector('.reveal:not([hidden])')) return;
  if ($('#settings').open) $('#settings').close();
  clearTimeout(resetTimer);
  $('#reset-question').textContent = revealed.size ? COPY.resetAsk(revealed.size) : COPY.resetNone;
  $('#reset-code').value = '';
  $('#reset-note').textContent = '';
  dialog.showModal();
  $('#reset-code').focus();
}

function bindReset() {
  const dialog = $('#reset-dialog');
  const code = $('#reset-code');
  $('#reset-open').addEventListener('click', openReset);
  $('#reset-cancel').addEventListener('click', () => dialog.close());
  $('#reset-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (code.value !== RESET_CODE) {
      $('#reset-note').textContent = COPY.resetWrong;
      code.value = '';
      code.focus();
      return;
    }
    revealed.clear();
    saveRevealed(revealed);
    guests.forEach((guest) => setTileState(tilesById.get(guest.id), guest));
    code.value = '';
    code.blur();
    $('#reset-question').textContent = '';
    $('#reset-note').textContent = COPY.resetDone;
    resetTimer = setTimeout(() => dialog.close(), 1200);
  });
}

// A 3 s hold on the header opens settings; anything shorter does nothing.
function bindLongPress() {
  const header = $('#masthead');
  let timer = 0;
  const cancel = () => clearTimeout(timer);
  header.addEventListener('pointerdown', () => {
    cancel();
    timer = setTimeout(openSettings, LONG_PRESS_MS);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((type) => header.addEventListener(type, cancel));
}

/* ---------- touch: no zoom, callouts or selection ---------- */

function lockTouch() {
  // The reset code box still needs typing, selection and its caret.
  const stop = (event) => { if (!event.target.closest?.('input')) event.preventDefault(); };
  ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart', 'dragstart'].forEach((type) => {
    document.addEventListener(type, stop);
  });
  // Two-finger pinch on browsers without gesture events.
  document.addEventListener('touchmove', (event) => {
    if (event.touches.length > 1) event.preventDefault();
  }, { passive: false });
}

/* ---------- start ---------- */

function registerWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register(SW_URL).catch(() => { /* offline install retried next visit */ });
  }
}

async function loadGuests() {
  const response = await fetch(GUESTS_URL);
  if (!response.ok) throw new Error(`guests.json ${response.status}`);
  return response.json();
}

function showError() {
  const message = document.createElement('p');
  message.className = 'guests__message';
  message.textContent = COPY.loadError;
  $('#guests').replaceChildren(message);
}

async function start() {
  lockTouch();
  registerWorker();
  bindSettings();
  bindReset();
  bindLongPress();
  try {
    guests = await loadGuests();
  } catch {
    showError();
    return;
  }
  const groups = groupGuests(guests);
  renderGroups(groups);
  await document.fonts.ready;
  fitGrid(groups);
  let frame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => fitGrid(groups));
  });

  const reveal = createReveal($('#reveal'), {
    isConfettiOn,
    background: [$('#masthead'), $('#guests'), $('#reset-open')],
    onRevealed: (guest, tile) => {
      revealed.add(guest.id);
      saveRevealed(revealed);
      setTileState(tile, guest);
    },
  });
  bindTiles(reveal);
  const dialogs = { get open() { return $('#settings').open || $('#reset-dialog').open; } };
  startAttract($('#attract'), { reveal, settings: dialogs, background: [$('#masthead'), $('#guests'), $('#reset-open')] });
}

start();
