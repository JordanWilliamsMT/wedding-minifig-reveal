// One-canvas confetti burst in the invite palette. Sized once before the burst; frames only draw.
import { CONFETTI } from './config.js';

const TAU = Math.PI * 2;
let currentRun = 0; // bumped to stop a running burst

// Read the palette from the CSS tokens, so no colour lives in the script.
function palette() {
  const styles = getComputedStyle(document.documentElement);
  return CONFETTI.colourVars.map((name) => styles.getPropertyValue(name).trim());
}

function random(min, max) {
  return min + Math.random() * (max - min);
}

// A fan of pieces from the origin, aimed mostly upwards.
function makePieces(x, y, colours) {
  const half = (CONFETTI.spreadDeg / 2) * (Math.PI / 180);
  return Array.from({ length: CONFETTI.pieces }, (_, i) => {
    const angle = -Math.PI / 2 + random(-half, half);
    const speed = random(CONFETTI.speedMin, CONFETTI.speedMax);
    return {
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: random(CONFETTI.sizeMin, CONFETTI.sizeMax),
      spin: random(-CONFETTI.spinMax, CONFETTI.spinMax),
      turn: random(0, TAU),
      dot: i % 3 === 0,
      colour: colours[i % colours.length],
    };
  });
}

function drawPiece(ctx, p) {
  ctx.fillStyle = p.colour;
  if (p.dot) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size / 3, 0, TAU);
    ctx.fill();
    return;
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.turn);
  // A tumbling paper rectangle: its width follows the turn.
  ctx.fillRect(-p.size / 2, -p.size / 4, p.size * Math.cos(p.turn * 2), p.size / 2);
  ctx.restore();
}

function step(p) {
  p.vx *= CONFETTI.drag;
  p.vy = p.vy * CONFETTI.drag + CONFETTI.gravity;
  p.x += p.vx;
  p.y += p.vy;
  p.turn += p.spin;
}

// Fire one burst from (x, y) in viewport pixels. Resolves when the canvas is cleared and hidden.
export function burst(canvas, x, y) {
  const ratio = window.devicePixelRatio || 1;
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  canvas.hidden = false;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  const pieces = makePieces(x, y, palette());
  const fadeStart = Math.floor(CONFETTI.frames * CONFETTI.fadeFrom);
  const run = ++currentRun;
  let frame = 0;

  return new Promise((resolve) => {
    function tick() {
      if (run !== currentRun) {
        resolve();
        return;
      }
      ctx.clearRect(0, 0, width, height);
      ctx.globalAlpha = frame < fadeStart ? 1 : 1 - (frame - fadeStart) / (CONFETTI.frames - fadeStart);
      pieces.forEach((p) => {
        step(p);
        drawPiece(ctx, p);
      });
      frame += 1;
      if (frame < CONFETTI.frames) {
        requestAnimationFrame(tick);
        return;
      }
      ctx.clearRect(0, 0, width, height);
      canvas.hidden = true;
      resolve();
    }
    requestAnimationFrame(tick);
  });
}

// Stop and hide straight away (used when the reveal closes early).
export function clearConfetti(canvas) {
  currentRun += 1;
  canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
  canvas.hidden = true;
}
