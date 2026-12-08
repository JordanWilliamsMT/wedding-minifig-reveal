// Every number and word the scripts use, in one place (values from the studio plan, ticket 039).
// Colours, sizes for CSS and type live in css/app.css as custom properties.

export const STORAGE = {
  revealed: 'revealed', // JSON array of guest ids
  confetti: 'confetti', // 'on' | 'off' (default on)
};

export const GUESTS_URL = 'guests.json';
export const FIG_DIR = 'figs/';
export const SW_URL = 'sw.js';

// Hidden settings: hold the header this long.
export const LONG_PRESS_MS = 3000;

// Idle attract screen: start after this long with no touch (ms). `?idle=3000` in the URL overrides it for testing.
export const IDLE_MS = 30000;

// Grid: tile width is fitted to the guest count and viewport between these.
export const GRID = {
  tileMinW: 84,
  tileMaxW: 176,
  tileMinH: 120,
  tileStep: 4,
  bagShare: 0.8, // bag width as a share of the tile width
  nameLineH: 22, // one line of the name under the bag
  tilePadY: 16, // top + bottom padding plus the bag-name gap
  tileGap: 8,
  groupGapX: 28,
  groupGapY: 18,
  headingH: 26,
};

// The bag's base size (concept 1); the reveal scales it up.
export const BAG = {
  w: 200,
  h: 270,
  revealVh: 0.55,
  stageFit: 0.9,
  seam: 0.235, // the jagged tear line, as a share of the bag height (matches the clip-paths in app.css)
};

// Reveal timings (ms) and motion values.
export const T = {
  grow: 450,
  shake: 900,
  tear: 600,
  tagFade: 200,
  drop: 700,
  dropDelay: 150,
  pop: 800,
  popDelay: 150,
  nameFade: 500,
  confettiAt: 700, // after the tear starts
  closeFade: 250,
  settle: 400,
  reducedFade: 300, // prefers-reduced-motion: opacity only
};

export const EASE = {
  out: 'cubic-bezier(0.23, 1, 0.32, 1)',
  inOut: 'cubic-bezier(0.77, 0, 0.175, 1)',
  tearOff: 'cubic-bezier(0.3, 0.6, 0.4, 1)',
  drop: 'cubic-bezier(0.55, 0, 1, 0.45)',
  spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
};

export const MOTION = {
  shakeDeg: [0, -6, 6, -9, 9, -6, 6, -3, 0],
  tearTop: 'translate(60px, -160px) rotate(35deg)',
  dropBottom: 'translateY(260px)',
  figFrom: 'translateY(120px) scale(0.6)',
  figPeak: 'translateY(-30px) scale(1.05)',
  figPeakAt: 0.7,
  nameFrom: 'translateY(12px)',
};

// Idle attract loop (ms); the bag, tear and pop reuse T, EASE and MOTION above.
export const ATTRACT = {
  backdropIn: 600,
  bagIn: 500,
  bagInDelay: 200,
  bagFrom: 'scale(0.9)',
  textIn: 400,
  textStart: 300,
  textStep: 150,
  tapLineAt: 900,
  holdSealed: 1200,
  holdFig: 3000,
  figOut: 400,
  bagBack: 500,
  exitFade: 300,
  tapGuard: 100, // after the pointer lifts, before the grid is tappable again
  reducedFade: 600,
  reducedHold: 2500,
  bagVhLandscape: 0.4,
  bagVhPortrait: 0.3,
  figMaxBags: 1.4, // fig height up to this many bag heights
};

export const CONFETTI = {
  pieces: 110,
  frames: 150,
  gravity: 0.25,
  speedMin: 6,
  speedMax: 15,
  spreadDeg: 140, // fan, centred straight up
  sizeMin: 6,
  sizeMax: 12,
  spinMax: 0.3,
  drag: 0.985,
  fadeFrom: 0.6, // start fading at this share of the frames
  colourVars: ['--mt-confetti-1', '--mt-confetti-2', '--mt-confetti-3', '--mt-confetti-4', '--mt-confetti-5'],
};

// Code staff type to reset every tick (keeps guests from resetting by accident).
export const RESET_CODE = '1907';

export const COPY = {
  statusAll: (n) => `All ${n} figs ready offline`,
  statusSome: (ready, total) => `${ready} of ${total} figs ready offline`,
  statusChecking: 'Checking offline figs…',
  statusNoCache: 'Offline storage is not available in this browser',
  resetAsk: (n) => (n === 1 ? 'Clear 1 tick? That bag goes back to sealed.' : `Clear all ${n} ticks? Every bag goes back to sealed.`),
  resetNone: 'No ticks to clear yet.',
  resetDone: 'All bags are sealed again.',
  resetWrong: 'Wrong code. Try again.',
  figAlt: (name) => `${name}'s minifig`,
  revealedSuffix: 'revealed',
  attract: {
    title: 'How to play',
    steps: [
      'Build the minifig you think we picked for you: head, hair, torso and legs.',
      'Place it on the plate with your name on.',
      'Then find your bag here and tap to reveal it. How close were you?',
    ],
    tap: 'Tap anywhere to start',
  },
  loadError: 'The guest list could not be loaded. Open the app once with a connection.',
};
