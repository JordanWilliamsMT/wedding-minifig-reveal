// The blind-bag reveal (concept 1, polished): grow from the tile, shake, tear, fig pop, name, confetti; then settle back.
// Every animation is Web Animations on transform and opacity only. Layout is read before animations start, never during.
import { BAG, T, EASE, MOTION, COPY, FIG_DIR } from './config.js';
import { burst, clearConfetti } from './confetti.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Grab the overlay's parts once.
function findParts(root) {
  return {
    root,
    backdrop: root.querySelector('.reveal__backdrop'),
    stage: root.querySelector('#reveal-stage'),
    bagPos: root.querySelector('#reveal-bag'),
    bag: root.querySelector('#reveal-bag .bag'),
    top: root.querySelector('#reveal-bag .bag__half--top'),
    bottom: root.querySelector('#reveal-bag .bag__half--bottom'),
    tag: root.querySelector('#reveal-bag .bag__tag'),
    webp: root.querySelector('#reveal-fig-webp'),
    fig: root.querySelector('#reveal-fig'),
    name: root.querySelector('#reveal-name'),
    back: root.querySelector('#reveal-back'),
    confetti: root.querySelector('#confetti'),
  };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Where the tile's bag sits relative to the stage centre, as a transform for the big bag.
function tileTransform(tileBag, stageRect) {
  const r = tileBag.getBoundingClientRect();
  const dx = r.left + r.width / 2 - (stageRect.left + stageRect.width / 2);
  const dy = r.top + r.height / 2 - (stageRect.top + stageRect.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${r.height / BAG.h})`;
}

// The big bag's scale: about 55% of the viewport height, kept inside the stage.
function revealScale(stageRect) {
  return Math.min(
    (BAG.revealVh * window.innerHeight) / BAG.h,
    (stageRect.height * BAG.stageFit) / BAG.h,
    (stageRect.width * BAG.stageFit) / BAG.w,
  );
}

export function createReveal(root, { isConfettiOn, onRevealed, background }) {
  const p = findParts(root);
  const running = [];
  let busy = false;
  let current = null; // { guest, tile, tileBag, scale }

  // Web Animation with fill forwards, tracked so a reset can cancel it.
  function play(el, keyframes, options) {
    el.classList.add('is-animating');
    const anim = el.animate(keyframes, { fill: 'forwards', ...options });
    running.push(anim);
    return anim;
  }

  function reset() {
    running.splice(0).forEach((anim) => anim.cancel());
    root.querySelectorAll('.is-animating').forEach((el) => el.classList.remove('is-animating'));
    p.bag.classList.remove('is-torn');
    clearConfetti(p.confetti);
  }

  function setFig(guest) {
    p.webp.srcset = `${FIG_DIR}${guest.id}.webp`;
    p.fig.src = `${FIG_DIR}${guest.id}.png`;
    p.fig.alt = COPY.figAlt(guest.name);
    p.name.textContent = guest.name;
    return p.fig.decode().catch(() => {});
  }

  // The seam's centre in viewport pixels, where the confetti bursts from.
  function seamPoint(stageRect, scale) {
    const seamFromCentre = BAG.h * scale * (BAG.seam - 0.5);
    return [stageRect.left + stageRect.width / 2, stageRect.top + stageRect.height / 2 + seamFromCentre];
  }

  async function growIn(from, scale, wasRevealed) {
    const to = `scale(${scale})`;
    play(p.backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: T.grow, easing: EASE.out });
    p.bag.classList.toggle('is-torn', wasRevealed);
    if (wasRevealed) {
      [p.top, p.tag].forEach((el) => play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: T.grow, easing: EASE.out }));
    }
    await play(p.bagPos, [{ transform: from }, { transform: to }], { duration: T.grow, easing: EASE.inOut }).finished;
    p.bag.classList.remove('is-torn');
  }

  async function shake() {
    const keyframes = MOTION.shakeDeg.map((deg) => ({ transform: `rotate(${deg}deg)` }));
    await play(p.bag, keyframes, { duration: T.shake, easing: 'ease-in-out' }).finished;
  }

  function tearAndPop(stageRect, scale) {
    p.bag.classList.add('is-torn');
    play(p.top, [{ transform: 'none', opacity: 1 }, { transform: MOTION.tearTop, opacity: 0 }], { duration: T.tear, easing: EASE.tearOff });
    play(p.bottom, [{ transform: 'none', opacity: 1 }, { transform: MOTION.dropBottom, opacity: 0 }], { duration: T.drop, delay: T.dropDelay, easing: EASE.drop });
    play(p.tag, [{ opacity: 1 }, { opacity: 0 }], { duration: T.tagFade });
    const fig = play(p.fig, [
      { opacity: 0, transform: MOTION.figFrom },
      { opacity: 1, transform: MOTION.figPeak, offset: MOTION.figPeakAt },
      { opacity: 1, transform: 'none' },
    ], { duration: T.pop, delay: T.popDelay, easing: EASE.spring });
    const name = play(p.name, [{ opacity: 0, transform: MOTION.nameFrom }, { opacity: 1, transform: 'none' }], { duration: T.nameFade, delay: T.confettiAt, easing: EASE.out });
    play(p.back, [{ opacity: 0 }, { opacity: 1 }], { duration: T.nameFade, delay: T.confettiAt, easing: EASE.out });
    if (isConfettiOn()) {
      const [x, y] = seamPoint(stageRect, scale);
      setTimeout(() => burst(p.confetti, x, y), T.confettiAt);
    }
    return Promise.all([fig.finished, name.finished]);
  }

  // prefers-reduced-motion: the same story told with fades only, no confetti.
  async function fadeReveal(scale, figReady) {
    play(p.bagPos, [{ transform: `scale(${scale})` }, { transform: `scale(${scale})` }], { duration: 1 });
    play(p.backdrop, [{ opacity: 0 }, { opacity: 1 }], { duration: T.reducedFade });
    await play(p.bag, [{ opacity: 0 }, { opacity: 1 }], { duration: T.reducedFade }).finished;
    await figReady;
    play(p.bag, [{ opacity: 1 }, { opacity: 0 }], { duration: T.reducedFade });
    play(p.fig, [{ opacity: 0 }, { opacity: 1 }], { duration: T.reducedFade });
    play(p.back, [{ opacity: 0 }, { opacity: 1 }], { duration: T.reducedFade });
    await play(p.name, [{ opacity: 0 }, { opacity: 1 }], { duration: T.reducedFade }).finished;
  }

  function lockBackground(locked) {
    background.forEach((el) => { el.inert = locked; });
  }

  async function open(guest, tile, wasRevealed) {
    if (busy || current) return;
    busy = true;
    const figReady = setFig(guest);
    const tileBag = tile.querySelector('.bag');
    root.hidden = false;
    lockBackground(true);
    const stageRect = p.stage.getBoundingClientRect();
    const scale = revealScale(stageRect);
    const from = tileTransform(tileBag, stageRect);
    tile.classList.add('is-lifted');
    current = { guest, tile, tileBag, scale };

    if (reducedMotion.matches) {
      await fadeReveal(scale, figReady);
    } else {
      await growIn(from, scale, wasRevealed);
      await shake();
      await figReady;
      await tearAndPop(stageRect, scale);
    }
    onRevealed(guest, tile);
    busy = false;
    p.back.focus({ preventScroll: true });
  }

  async function settleBack() {
    const { tileBag } = current;
    play(p.confetti, [{ opacity: 1 }, { opacity: 0 }], { duration: T.closeFade });
    play(p.fig, [{ opacity: 1 }, { opacity: 0 }], { duration: T.closeFade, easing: EASE.out });
    play(p.name, [{ opacity: 1 }, { opacity: 0 }], { duration: T.closeFade, easing: EASE.out });
    play(p.back, [{ opacity: 1 }, { opacity: 0 }], { duration: T.closeFade, easing: EASE.out });
    // The opened bag (bottom half only) comes back, then settles into its tile.
    await play(p.bottom, [{ transform: 'none', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: T.closeFade, easing: EASE.out }).finished;
    const to = tileTransform(tileBag, p.stage.getBoundingClientRect());
    play(p.backdrop, [{ opacity: 1 }, { opacity: 0 }], { duration: T.settle, easing: EASE.out });
    await play(p.bagPos, [{ transform: `scale(${current.scale})` }, { transform: to }], { duration: T.settle, easing: EASE.inOut }).finished;
  }

  async function fadeOut() {
    [p.confetti, p.fig, p.name, p.back, p.bag, p.backdrop].forEach((el) => play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: T.reducedFade }));
    await wait(T.reducedFade);
  }

  async function close() {
    if (busy || !current) return;
    busy = true;
    await (reducedMotion.matches ? fadeOut() : settleBack());
    const { tile } = current;
    root.hidden = true;
    reset();
    lockBackground(false);
    tile.classList.remove('is-lifted');
    current = null;
    busy = false;
    tile.focus({ preventScroll: true });
  }

  // One handler: Back, or a tap anywhere outside the fig, once the reveal has finished.
  root.addEventListener('click', (event) => {
    if (busy || event.target === p.fig) return;
    close();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && current) close();
  });

  return {
    open,
    isOpen: () => current !== null,
    isBusy: () => busy,
  };
}
