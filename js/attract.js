// Idle attract loop: after IDLE_MS with no input the grid dims and a demo bag shakes, tears and pops a silhouette,
// beside the game's instructions. Any tap or key ends it. Transform and opacity only; js/reveal.js is untouched.
import { IDLE_MS, ATTRACT, BAG, T, EASE, MOTION, COPY } from './config.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const portrait = window.matchMedia('(orientation: portrait)');
const IDLE_EVENTS = ['pointerdown', 'keydown', 'wheel', 'scroll'];

// `?idle=3000` overrides IDLE_MS for testing; read once.
function idleDelay() {
  const override = Number(new URLSearchParams(location.search).get('idle'));
  return override > 0 ? override : IDLE_MS;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const fade = (from, to) => [{ opacity: from }, { opacity: to }];
// An animation's end; a cancelled one just ends too, so a stopped loop throws nothing.
const done = (anim) => anim.finished.catch(() => {});

export function startAttract(root, { reveal, settings, background }) {
  const q = (selector) => root.querySelector(selector);
  const p = {
    backdrop: q('.attract__backdrop'),
    bagPos: q('.attract__bag'),
    bag: q('.bag'),
    top: q('.bag__half--top'),
    bottom: q('.bag__half--bottom'),
    tag: q('.bag__tag'),
    fig: q('.attract__fig'),
    title: q('.attract__title'),
    list: q('.attract__list'),
    tap: q('.attract__tap'),
  };
  const delay = idleDelay();
  let timer = 0;
  let state = 'idle'; // idle | running | stopping
  let session = 0; // bumped on every stop so a stale loop step quits
  let pointerHeld = false;
  let fadeDone = true;
  let figDecoded = false;
  let anims = []; // every running animation, cancelled on reset or stop
  let cycleAnims = []; // the ones one loop cycle makes (bag halves, tag, fig)

  /* ---------- copy ---------- */

  p.title.textContent = COPY.attract.title;
  p.tap.textContent = COPY.attract.tap;
  p.list.replaceChildren(...COPY.attract.steps.map((text) => {
    const item = document.createElement('li');
    item.textContent = text;
    return item;
  }));

  /* ---------- animation helpers ---------- */

  // Fill forwards, tracked; will-change only while it runs.
  function play(el, keyframes, options, inCycle = false) {
    el.classList.add('is-animating');
    const anim = el.animate(keyframes, { fill: 'both', ...options });
    anims.push(anim);
    if (inCycle) cycleAnims.push(anim);
    return anim;
  }

  function cancelAll(list) {
    list.splice(0).forEach((anim) => {
      anim.effect?.target?.classList.remove('is-animating');
      anim.cancel();
    });
  }

  function cancelCycle() {
    cancelAll(cycleAnims);
    anims = anims.filter((anim) => anim.playState !== 'idle');
    p.bag.classList.remove('is-torn');
  }

  // Bag scale from the viewport, as the reveal does; the fig can be taller than the bag.
  function sizeStage() {
    const bagH = window.innerHeight * (portrait.matches ? ATTRACT.bagVhPortrait : ATTRACT.bagVhLandscape);
    root.style.setProperty('--mt-attract-scale', String(bagH / BAG.h));
    root.style.setProperty('--mt-attract-fig-h', `${bagH * ATTRACT.figMaxBags}px`);
  }

  /* ---------- the loop ---------- */

  function enter() {
    play(p.backdrop, fade(0, 1), { duration: ATTRACT.backdropIn, easing: EASE.out });
    if (reducedMotion.matches) return;
    play(p.bagPos, [{ opacity: 0, transform: ATTRACT.bagFrom }, { opacity: 1, transform: 'none' }],
      { duration: ATTRACT.bagIn, delay: ATTRACT.bagInDelay, easing: EASE.out });
    const lines = [p.title, ...p.list.children];
    lines.forEach((el, i) => play(el, fade(0, 1), { duration: ATTRACT.textIn, delay: ATTRACT.textStart + i * ATTRACT.textStep, easing: EASE.out }));
    play(p.tap, fade(0, 1), { duration: ATTRACT.textIn, delay: ATTRACT.tapLineAt, easing: EASE.out });
  }

  // The same keyframes as tearAndPop in js/reveal.js, without name or confetti.
  async function tearAndPop() {
    p.bag.classList.add('is-torn');
    play(p.top, [{ transform: 'none', opacity: 1 }, { transform: MOTION.tearTop, opacity: 0 }], { duration: T.tear, easing: EASE.tearOff }, true);
    play(p.bottom, [{ transform: 'none', opacity: 1 }, { transform: MOTION.dropBottom, opacity: 0 }], { duration: T.drop, delay: T.dropDelay, easing: EASE.drop }, true);
    play(p.tag, fade(1, 0), { duration: T.tagFade }, true);
    await done(play(p.fig, [
      { opacity: 0, transform: MOTION.figFrom },
      { opacity: 1, transform: MOTION.figPeak, offset: MOTION.figPeakAt },
      { opacity: 1, transform: 'none' },
    ], { duration: T.pop, delay: T.popDelay, easing: EASE.spring }, true));
  }

  async function motionCycle(id) {
    await wait(ATTRACT.holdSealed);
    if (id !== session) return;
    const keyframes = MOTION.shakeDeg.map((deg) => ({ transform: `rotate(${deg}deg)` }));
    await done(play(p.bag, keyframes, { duration: T.shake, easing: 'ease-in-out' }, true));
    if (id !== session) return;
    await tearAndPop();
    await wait(ATTRACT.holdFig);
    if (id !== session) return;
    await done(play(p.fig, fade(1, 0), { duration: ATTRACT.figOut }, true));
    if (id !== session) return;
    cancelCycle();
    await done(play(p.bag, fade(0, 1), { duration: ATTRACT.bagBack }, true));
  }

  // prefers-reduced-motion: bag and fig crossfade, nothing moves.
  async function fadeCycle(id) {
    await wait(ATTRACT.reducedHold);
    if (id !== session) return;
    play(p.bag, fade(1, 0), { duration: ATTRACT.reducedFade }, true);
    await done(play(p.fig, fade(0, 1), { duration: ATTRACT.reducedFade }, true));
    await wait(ATTRACT.reducedHold);
    if (id !== session) return;
    cancelCycle();
    await done(play(p.bag, fade(0, 1), { duration: ATTRACT.reducedFade }, true));
  }

  async function loop(id) {
    while (id === session) {
      cancelCycle();
      await (reducedMotion.matches ? fadeCycle(id) : motionCycle(id));
    }
  }

  /* ---------- show and stop ---------- */

  function lockBackground(locked) {
    background.forEach((el) => { el.inert = locked; });
  }

  async function show() {
    state = 'running';
    session += 1;
    sizeStage();
    root.hidden = false;
    lockBackground(true);
    enter();
    if (!figDecoded) {
      figDecoded = true;
      p.fig.decode().catch(() => {});
    }
    loop(session);
  }

  function hide() {
    cancelAll(anims);
    cancelAll(cycleAnims);
    root.getAnimations().forEach((anim) => anim.cancel()); // the exit fade
    p.bag.classList.remove('is-torn');
    root.hidden = true;
    lockBackground(false);
    state = 'idle';
  }

  // Back to the grid once the fade has ended and the pointer is up, so the same tap never reaches a tile.
  async function finishStop() {
    if (state !== 'stopping' || !fadeDone || pointerHeld) return;
    await wait(ATTRACT.tapGuard);
    if (state !== 'stopping' || pointerHeld) return;
    hide();
    arm();
  }

  function stop() {
    if (state !== 'running') return;
    state = 'stopping';
    session += 1;
    cancelAll(anims);
    cancelAll(cycleAnims);
    fadeDone = false;
    root.animate(fade(1, 0), { duration: ATTRACT.exitFade, fill: 'forwards' }).finished
      .then(() => { fadeDone = true; finishStop(); }, () => {});
  }

  // Page hidden: drop the loop at once, no fade.
  function abandon() {
    clearTimeout(timer);
    if (state === 'idle') return;
    session += 1;
    hide();
  }

  /* ---------- idle timer ---------- */

  function canStart() {
    return !reveal.isOpen() && !reveal.isBusy() && !settings.open && document.visibilityState === 'visible';
  }

  function arm() {
    clearTimeout(timer);
    timer = setTimeout(() => (canStart() ? show() : arm()), delay);
  }

  function onInput() {
    if (state === 'idle') arm();
  }

  IDLE_EVENTS.forEach((type) => document.addEventListener(type, onInput, { capture: true, passive: true }));

  document.addEventListener('pointerdown', () => { pointerHeld = true; }, true);
  ['pointerup', 'pointercancel'].forEach((type) => document.addEventListener(type, () => {
    pointerHeld = false;
    finishStop();
  }, true));

  root.addEventListener('pointerdown', stop);

  // While the screen is up or fading, a key only ends it; and no click reaches the grid.
  document.addEventListener('keydown', (event) => {
    if (state === 'idle') return;
    event.preventDefault();
    stop();
  }, true);
  document.addEventListener('click', (event) => {
    if (state === 'idle') return;
    event.stopPropagation();
    event.preventDefault();
  }, true);

  document.addEventListener('visibilitychange', () => (document.visibilityState === 'hidden' ? abandon() : arm()));
  window.addEventListener('resize', () => { if (state !== 'idle') sizeStage(); });

  arm();
}
