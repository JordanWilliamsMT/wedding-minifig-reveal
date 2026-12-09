// Page wiring: buttons, status line, track download, wake lock, service worker, QA test hook.
import { createPlayer } from './player.js';

const { CATEGORIES, COPY, AUDIO_CACHE, MUSIC_DIR } = self.CEREMONY;
const $ = (selector) => document.querySelector(selector);
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);

const list = $('#cues');
const statusLine = $('#status');
const resumeLine = $('#resume');
const buttons = new Map();
let wakeLock = null;
let lastState = null;

// One button per category, in config order.
function buildButtons() {
  CATEGORIES.forEach((category, i) => {
    const li = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cue';
    button.dataset.id = category.id;
    button.disabled = true;
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = '<span class="cue__no"></span><span class="cue__body"><span class="cue__label"></span>'
      + '<span class="cue__line"></span><span class="cue__note"></span><span class="cue__stop"></span></span><span class="cue__bar"></span>';
    button.querySelector('.cue__no').textContent = i + 1;
    button.querySelector('.cue__label').textContent = category.label;
    button.querySelector('.cue__stop').textContent = COPY.stopHint;
    button.querySelector('.cue__note').textContent = COPY.notes[category.id] || '';
    button.addEventListener('click', () => player.press(category.id));
    li.append(button);
    list.append(li);
    buttons.set(category.id, button);
  });
}

function lineFor(category, state) {
  if (state.playing === category.id) {
    const now = fill(COPY.nowPlaying, { title: state.title });
    return state.trackCount > 1 ? `${now} ${fill(COPY.position, { n: state.trackIndex + 1, total: state.trackCount })}` : now;
  }
  if (state.fading === category.id) return COPY.fading;
  return COPY.guidance[category.id];
}

function render(state) {
  lastState = state;
  CATEGORIES.forEach((category) => {
    const button = buttons.get(category.id);
    const isPlaying = state.playing === category.id;
    button.classList.toggle('is-playing', isPlaying);
    button.classList.toggle('is-fading', !isPlaying && state.fading === category.id);
    button.setAttribute('aria-pressed', String(isPlaying));
    button.disabled = !player.isReady(category.id);
    button.querySelector('.cue__line').textContent = lineFor(category, state);
    button.querySelector('.cue__note').hidden = isPlaying || state.fading === category.id;
    if (!isPlaying) button.style.removeProperty('--progress');
  });
  resumeLine.hidden = !state.needsResume;
  syncWakeLock(state.playing !== null);
}

// Progress bar via rAF, only while something plays.
function tick() {
  if (lastState && lastState.playing) {
    buttons.get(lastState.playing).style.setProperty('--progress', player.progress());
  }
  requestAnimationFrame(tick);
}

async function syncWakeLock(wanted) {
  try {
    if (wanted && !wakeLock && navigator.wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!wanted && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch {
    wakeLock = null; // unsupported or refused: the README says to set Auto-Lock to Never
  }
}

// Fetch every track into the audio cache once, then hand each one to the player as an object URL.
async function fetchTrack(cache, url) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) { await cache.put(url, response); return true; }
    } catch { /* retry once, then give up */ }
  }
  return false;
}

async function loadTracks() {
  const files = CATEGORIES.flatMap((c) => c.tracks.map((t) => t.file));
  const total = files.length;
  let done = 0;
  const showProgress = (text) => { statusLine.textContent = text; };
  showProgress(fill(COPY.statusLoading, { done, total }));
  const cache = await caches.open(AUDIO_CACHE);
  for (const file of files) {
    const url = MUSIC_DIR + file;
    if (await cache.match(url) || await fetchTrack(cache, url)) {
      const blob = await (await cache.match(url)).blob();
      player.setSource(file, URL.createObjectURL(new Blob([blob], { type: 'audio/mpeg' })));
      done += 1;
    }
    showProgress(fill(done === total ? COPY.statusDone : COPY.statusLoading, { done, total }));
  }
  if (done < total) showProgress(fill(COPY.statusPartial, { done, total }));
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
}

// Any tap after an interruption only resumes the audio (capture phase, so the button does not also fire).
document.addEventListener('click', (event) => {
  if (player.resumeIfNeeded()) { event.stopPropagation(); event.preventDefault(); }
}, true);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && lastState) syncWakeLock(lastState.playing !== null);
});

const player = createPlayer(render);
$('#title').textContent = COPY.title;
$('#subtitle').textContent = COPY.subtitle;
resumeLine.textContent = COPY.resume;
buildButtons();
render(player.state());
requestAnimationFrame(tick);

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', { scope: './' });
loadTracks();

// QA only: ?test=1 exposes the state and a skip-to-end helper.
if (new URLSearchParams(location.search).get('test') === '1') {
  window.ceremony = { state: () => player.state(), skipToEnd: (seconds = 5) => player.skipToEnd(seconds) };
}
