// Ceremony music: the one place for the track list, fades, timings and wording.
// Read by the page and by sw.js (importScripts). Bump VERSION after any shell change.
self.CEREMONY = {
  VERSION: '1',
  AUDIO_CACHE: 'ceremony-audio-v1',
  MUSIC_DIR: 'music/',
  // Fade lengths and guards, in milliseconds.
  FADE: {
    cross: 3000, // outgoing and incoming ramp together
    off: 3000, // pressing the playing button
    inFromSilence: 400, // nothing playing: avoids a click
    exitIn: 3000, // Exit always fades in
    next: 50, // next song in a sequence
    steal: 80, // a busy deck reused after rapid presses
    doubleTapGuard: 800, // a second tap this soon after a start is ignored
  },
  // Order matters: it is the button order. start is in seconds.
  CATEGORIES: [
    { id: 'seated', label: 'Being seated', sequence: true, start: 0, fadeIn: 'cross', tracks: [
      { file: '1-seated-1-limaginaire.mp3', title: "L'imaginaire" },
      { file: '1-seated-2-lights-are-on.mp3', title: 'Lights Are On' },
      { file: '1-seated-3-spring-1.mp3', title: 'Spring 1 (Max Richter)' },
      { file: '1-seated-4-le-symbolique.mp3', title: 'Le symbolique' },
    ] },
    { id: 'bridesmaids', label: 'Bridesmaids walking', sequence: false, start: 2.4, fadeIn: 'cross', tracks: [
      { file: '2-bridesmaids-le-reel.mp3', title: 'Le réel' },
    ] },
    { id: 'leigh', label: 'Leigh walking', sequence: false, start: 0, fadeIn: 'cross', tracks: [
      { file: '3-leigh-at-last.mp3', title: 'At Last' },
    ] },
    { id: 'register', label: 'Signing the register', sequence: true, start: 0, fadeIn: 'cross', tracks: [
      { file: '4-register-1-baby-im-yours.mp3', title: "Baby I'm Yours" },
      { file: '4-register-2-kiss-me.mp3', title: 'Kiss Me' },
      { file: '4-register-3-sunday-kind-of-love.mp3', title: 'A Sunday Kind of Love' },
    ] },
    { id: 'exit', label: 'Exit', sequence: false, start: 40, fadeIn: 'exitIn', tracks: [
      { file: '5-exit-happy-together.mp3', title: 'Happy Together' },
    ] },
  ],
  // Draft wording: the owner confirms it. Edit here only.
  COPY: {
    title: 'Ceremony music',
    subtitle: 'Jordan & Leigh · 11.12.26',
    guidance: {
      seated: 'Press as guests arrive. Plays 4 songs, then stops.',
      bridesmaids: 'Press when the bridesmaids are ready to walk in.',
      leigh: 'Press when Leigh is at the door, ready to walk in.',
      register: 'Press when the register signing starts. Plays 3 songs, then stops.',
      exit: 'Press as the couple turn to walk out.',
    },
    nowPlaying: 'Now playing: {title}',
    position: '({n} of {total})',
    stopHint: 'Tap again to stop',
    fading: 'Fading out…',
    statusLoading: 'Downloading music: {done} of {total}',
    statusDone: 'All {total} tracks ready offline',
    statusPartial: '{done} of {total} tracks ready: open on Wi-Fi to finish',
    resume: 'Tap anywhere to resume the music',
  },
};
