// Audio engine: three <audio> decks, each through its own GainNode, so fades work on iOS.
// No DOM. Every play() on a tap path runs synchronously inside the tap handler.
const { CATEGORIES, FADE } = self.CEREMONY;

const DECK_COUNT = 3;
const MS = 1000;
const CLEANUP_SLACK_MS = 50; // slack after a fade before pausing the deck

export function createPlayer(onChange) {
  const ctx = new (self.AudioContext || self.webkitAudioContext)();
  if (navigator.audioSession) navigator.audioSession.type = 'playback';

  const urls = new Map(); // file -> object URL
  const decks = Array.from({ length: DECK_COUNT }, makeDeck);
  let current = null; // { category, index, deck, startedAt }
  let fading = null; // category id whose fade-out is running
  let fadingTimer = 0;
  let unlocked = false;
  let suspended = false;

  function makeDeck() {
    const el = new Audio();
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    const gain = ctx.createGain();
    gain.gain.value = 0;
    ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination);
    return { el, gain, active: false, leaving: false, token: 0, lastUsed: 0, timer: 0 };
  }

  const categoryOf = (id) => CATEGORIES.find((c) => c.id === id);

  // Ramp a gain from where it is now to a target; a fade started mid-fade begins from the current value.
  function ramp(deck, target, ms) {
    const g = deck.gain.gain;
    const now = ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(target, now + ms / MS);
  }

  function release(deck) {
    clearTimeout(deck.timer);
    deck.active = false;
    deck.leaving = false;
    deck.el.pause();
    deck.gain.gain.cancelScheduledValues(ctx.currentTime);
    deck.gain.gain.value = 0;
  }

  function fadeOutDeck(deck, ms) {
    deck.leaving = true;
    ramp(deck, 0, ms);
    clearTimeout(deck.timer);
    deck.timer = setTimeout(() => release(deck), ms + CLEANUP_SLACK_MS);
  }

  function showFading(id, ms) {
    fading = id;
    clearTimeout(fadingTimer);
    fadingTimer = setTimeout(() => { fading = null; emit(); }, ms);
  }

  // An idle deck first (longest idle); never the one playing now. A busy one is ramped down by startTrack.
  function pickDeck() {
    const free = decks.filter((d) => !current || d !== current.deck);
    const idle = free.filter((d) => !d.active);
    const pool = idle.length ? idle : free;
    return pool.reduce((a, b) => (b.lastUsed < a.lastUsed ? b : a));
  }

  // Play then pause the other decks inside the first tap so iOS lets them play later without a tap.
  function unlock(except) {
    unlocked = true;
    ctx.resume();
    const url = urls.values().next().value;
    if (!url) return;
    decks.filter((d) => d !== except).forEach((d) => {
      d.el.src = url;
      d.el.play().catch(() => {});
      d.el.pause();
    });
  }

  // Start a track on a deck; the fade-in (and the outgoing fade) begin once it is really playing.
  function begin(deck, category, index, ms, outgoing) {
    const { el } = deck;
    const start = index === 0 ? category.start : 0;
    const token = ++deck.token;
    clearTimeout(deck.timer); // a pending fade-out release must not pause the new track
    deck.active = true;
    deck.leaving = false;
    deck.lastUsed = performance.now();
    ramp(deck, 0, 0);
    el.src = urls.get(category.tracks[index].file);
    const needsSeek = start > 0;
    let playing = false;
    let seeked = !needsSeek;
    const go = () => {
      if (token !== deck.token || !playing || !seeked) return;
      ramp(deck, 1, ms);
      if (outgoing) fadeOutDeck(outgoing.deck, outgoing.ms);
    };
    const onMeta = () => {
      if (needsSeek && token === deck.token) el.currentTime = start;
    };
    el.addEventListener('loadedmetadata', onMeta, { once: true });
    if (needsSeek) el.addEventListener('seeked', () => { seeked = true; go(); }, { once: true });
    el.addEventListener('playing', () => { playing = true; go(); }, { once: true });
    el.play().catch(() => {});
  }

  function startTrack(category, index, ms, outgoing) {
    const deck = pickDeck();
    if (!unlocked) unlock(deck);
    if (deck.active && deck.gain.gain.value > 0) {
      // Busy deck: ramp it down briefly, then reuse it.
      ramp(deck, 0, FADE.steal);
      clearTimeout(deck.timer);
      deck.token += 1;
      setTimeout(() => begin(deck, category, index, ms, outgoing), FADE.steal);
    } else {
      begin(deck, category, index, ms, outgoing);
    }
    current = { category, index, deck, startedAt: performance.now() };
  }

  // A button was pressed.
  function press(id) {
    const category = categoryOf(id);
    if (!category || !isReady(id)) return;
    if (current && current.category.id === id) {
      if (performance.now() - current.startedAt < FADE.doubleTapGuard) return;
      stopCurrent();
    } else {
      const outgoing = current ? { deck: current.deck, ms: FADE.cross } : null;
      if (outgoing) showFading(current.category.id, FADE.cross);
      const ms = FADE[category.fadeIn === 'exitIn' ? 'exitIn' : outgoing ? 'cross' : 'inFromSilence'];
      startTrack(category, 0, ms, outgoing);
    }
    emit();
  }

  function stopCurrent() {
    showFading(current.category.id, FADE.off);
    fadeOutDeck(current.deck, FADE.off);
    current = null;
  }

  // A deck's song finished: next in the sequence, or idle.
  function onEnded(deck) {
    if (!current || current.deck !== deck || deck.leaving) return;
    const { category, index } = current;
    if (category.sequence && index + 1 < category.tracks.length) {
      const prev = current.deck;
      startTrack(category, index + 1, FADE.next, null);
      release(prev);
    } else {
      release(deck);
      current = null;
    }
    emit();
  }

  function isReady(id) {
    return categoryOf(id).tracks.every((t) => urls.has(t.file));
  }

  function setSource(file, url) {
    urls.set(file, url);
    emit();
  }

  // Next tap after an interruption: resume and do nothing else.
  function resumeIfNeeded() {
    if (!suspended) return false;
    ctx.resume();
    return true;
  }

  function progress() {
    if (!current) return 0;
    const { el } = current.deck;
    const start = current.index === 0 ? current.category.start : 0;
    const span = el.duration - start;
    return span > 0 ? Math.min(1, Math.max(0, (el.currentTime - start) / span)) : 0;
  }

  function state() {
    const c = current;
    return {
      playing: c ? c.category.id : null,
      fading,
      trackIndex: c ? c.index : 0,
      trackCount: c ? c.category.tracks.length : 0,
      title: c ? c.category.tracks[c.index].title : '',
      needsResume: suspended && !!c,
      currentTime: c ? c.deck.el.currentTime : 0,
      duration: c ? c.deck.el.duration : 0,
      gains: decks.map((d) => Number(d.gain.gain.value.toFixed(3))),
    };
  }

  function emit() {
    onChange(state());
  }

  function skipToEnd(seconds) {
    if (current) current.deck.el.currentTime = current.deck.el.duration - seconds;
  }

  decks.forEach((d) => d.el.addEventListener('ended', () => onEnded(d)));
  ctx.addEventListener('statechange', () => {
    suspended = ctx.state !== 'running';
    emit();
  });

  return { press, setSource, isReady, resumeIfNeeded, progress, state, skipToEnd };
}
