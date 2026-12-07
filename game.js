/* ============================================================
   Take Care of Chiikawa! — game logic
   A self-contained virtual pet game. No build step required.
   ============================================================ */
(() => {
  'use strict';

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const rand = (a, b) => a + Math.random() * (b - a);

  /* ------------------------- DATA ------------------------- */

  const CHARACTERS = {
    chiikawa: {
      name: 'Chiikawa', tag: 'Tiny & shy', desc: 'A little ball of fluff with a big heart.',
      tint: '#ffe4ed', quote: 'Chiikawa is doing its best!'
    },
    usagi: {
      name: 'Usagi', tag: 'Bouncy & bright', desc: 'Long ears, big jumps, endless energy!',
      tint: '#e7f0ff', quote: 'Usagi says: let\'s play!'
    },
    hachiware: {
      name: 'Hachiware', tag: 'Clever & calm', desc: 'The coolest little cat around town.',
      tint: '#ffeddc', quote: 'Hachiware gives a tiny nod.'
    }
  };

  const STATS = [
    { key: 'fullness', name: 'Fullness', icon: '🍚', color: '#ffb37c' },
    { key: 'happiness', name: 'Happiness', icon: '💖', color: '#ff8fb4' },
    { key: 'cleanliness', name: 'Cleanliness', icon: '🫧', color: '#7fd4ee' },
    { key: 'energy', name: 'Energy', icon: '⚡', color: '#c3a2f2' }
  ];

  const FOODS = [
    { id: 'berry', name: 'Berry', emoji: '🍓', price: 10, fill: 14, joy: 3 },
    { id: 'rice', name: 'Rice Ball', emoji: '🍙', price: 16, fill: 22, joy: 3 },
    { id: 'cookie', name: 'Cookie', emoji: '🍪', price: 20, fill: 18, joy: 9 },
    { id: 'pudding', name: 'Pudding', emoji: '🍮', price: 28, fill: 26, joy: 11 },
    { id: 'cake', name: 'Cake', emoji: '🍰', price: 40, fill: 32, joy: 16 },
    { id: 'feast', name: 'Big Feast', emoji: '🍱', price: 58, fill: 48, joy: 12 }
  ];

  const ACCESSORIES = [
    { id: 'bow', name: 'Pink Bow', emoji: '🎀', price: 45, desc: 'Extra cute!' },
    { id: 'hat', name: 'Straw Hat', emoji: '👒', price: 60, desc: 'Sunny day style.' },
    { id: 'scarf', name: 'Cozy Scarf', emoji: '🧣', price: 75, desc: 'Soft and warm.' },
    { id: 'sunglasses', name: 'Cool Shades', emoji: '🕶️', price: 90, desc: 'Very mysterious.' },
    { id: 'crown', name: 'Tiny Crown', emoji: '👑', price: 160, desc: 'For a little royal.' }
  ];

  const DECOR = [
    { id: 'rug', name: 'Cozy Rug', emoji: '🟣', price: 50, desc: 'A soft pink rug.' },
    { id: 'plant', name: 'Leafy Plant', emoji: '🪴', price: 65, desc: 'A friend for the room.' },
    { id: 'lamp', name: 'Warm Lamp', emoji: '💡', price: 90, desc: 'Glows at bedtime.' },
    { id: 'poster', name: 'Rainbow Art', emoji: '🌈', price: 110, desc: 'Brightens the wall.' }
  ];

  const WALLPAPERS = [
    { id: 'cream', name: 'Cream', color: '#fff6e9', price: 0 },
    { id: 'mint', name: 'Mint', color: '#e9f8ef', price: 40 },
    { id: 'peach', name: 'Peach', color: '#ffecdf', price: 40 },
    { id: 'sky', name: 'Sky', color: '#e7f4ff', price: 45 },
    { id: 'lilac', name: 'Lilac', color: '#f1ebff', price: 55 }
  ];

  const SAVE_KEY = 'take-care-of-chiikawa-save-v1';
  const TOKEN_KEY = 'take-care-of-chiikawa-token';

  // Where the FastAPI server lives.
  // - Opened from disk (file://) -> localhost:8000
  // - Served by FastAPI on port 8000 -> same origin (relative URLs)
  // - Served by any other static dev server (Live Server, etc.) -> localhost:8000,
  //   otherwise POSTs like /api/auth/register get a 405 from the static server.
  // A manual override can be saved as: localStorage['chiikawa_api_base'] = 'http://127.0.0.1:8000'
  function resolveApiBase() {
    try {
      const override = localStorage.getItem('chiikawa_api_base');
      if (override) return override.replace(/\/+$/, '');
    } catch (e) { /* storage may be disabled */ }
    if (location.protocol === 'file:') return 'http://127.0.0.1:8000';
    const localHost = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(location.hostname);
    if (localHost && (location.port === '8000' || location.port === '')) return '';
    return 'http://127.0.0.1:8000';
  }
  let API_BASE = resolveApiBase();
  const DECAY_STEP = 10; // seconds per decay tick

  /* ------------------------- STATE ------------------------- */

  function freshState() {
    return {
      character: null,
      name: '',
      coins: 120,
      level: 1,
      xp: 0,
      stats: { fullness: 72, happiness: 75, cleanliness: 78, energy: 80 },
      sleeping: false,
      ownedAccessories: [],
      equipped: null,
      ownedDecor: [],
      activeDecor: [],
      ownedWallpapers: ['cream'],
      wallpaper: 'cream',
      muted: false,
      musicOn: true,
      lastTick: Date.now(),
      lastDaily: '',
      bestStar: 0,
      bestBalloon: 0,
      bestCloud: 0,
      bestFood: 0,
      feedCount: 0,
      playCount: 0
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const base = freshState();
      const merged = { ...base, ...parsed };
      merged.stats = { ...base.stats, ...(parsed.stats || {}) };
      ['ownedAccessories', 'activeDecor', 'ownedDecor', 'ownedWallpapers'].forEach((k) => {
        if (!Array.isArray(merged[k])) merged[k] = base[k].slice();
      });
      if (!CHARACTERS[merged.character]) merged.character = null;
      return merged;
    } catch (e) {
      return null;
    }
  }

  let state = loadState() || freshState();
  let selectedChar = state.character;
  let currentTab = 'care';
  let tempMood = null;
  let tempMoodTimer = null;
  let patMood = false;
  let patMoodTimer = null;
  let lastMoodRendered = '';
  let lastSpriteRendered = '';
  let decayAccum = 0;
  let modalCleanup = null;
  let lastPat = 0;
  let mainPuppet = null;
  let account = null;
  let syncTimer = null;
  let authMode = 'login';

  function saveState() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* storage may be disabled */ }
    syncProfile();
  }

  /* ------------------------- REST API ------------------------- */

  async function requestApi(base, path, options, token) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    let res;
    try {
      res = await fetch(`${base}${path}`, { ...options, headers });
    } catch (e) {
      throw new Error('Cannot reach the game server. Run run_server.bat first.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail = typeof data.detail === 'string' ? data.detail : null;
      const err = new Error(detail || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function api(path, options = {}) {
    const token = localStorage.getItem(TOKEN_KEY);
    try {
      return await requestApi(API_BASE, path, options, token);
    } catch (e) {
      // A static dev server answers API paths with 404/405/501. Retry against
      // the FastAPI server (this is what fixes "405 Method Not Allowed").
      if (API_BASE === '' && [404, 405, 501].includes(e.status)) {
        API_BASE = 'http://127.0.0.1:8000';
        return requestApi(API_BASE, path, options, token);
      }
      if (e.status === 405) {
        throw new Error('This page is not being served by the game API. Open http://127.0.0.1:8000 (run run_server.bat) and try again.');
      }
      throw e;
    }
  }

  function profilePayload() {
    return {
      pet_name: petName(),
      character: state.character,
      level: state.level,
      xp: Math.round(state.xp),
      coins: Math.floor(state.coins),
      fullness: Math.round(state.stats.fullness),
      happiness: Math.round(state.stats.happiness),
      cleanliness: Math.round(state.stats.cleanliness),
      energy: Math.round(state.stats.energy),
      best_star: state.bestStar,
      best_balloon: state.bestBalloon,
      best_cloud: state.bestCloud,
      best_food: state.bestFood,
      feed_count: state.feedCount,
      play_count: state.playCount,
      last_daily: state.lastDaily || null
    };
  }

  function applyProfile(p) {
    state.character = CHARACTERS[p.character] ? p.character : null;
    state.name = p.pet_name || (state.character ? CHARACTERS[state.character].name : '');
    state.level = p.level || 1;
    state.xp = p.xp || 0;
    state.coins = p.coins ?? 120;
    state.stats = {
      fullness: p.fullness ?? 72,
      happiness: p.happiness ?? 75,
      cleanliness: p.cleanliness ?? 78,
      energy: p.energy ?? 80
    };
    state.bestStar = p.best_star || 0;
    state.bestBalloon = p.best_balloon || 0;
    state.bestCloud = p.best_cloud || 0;
    state.bestFood = p.best_food || 0;
    state.feedCount = p.feed_count || 0;
    state.playCount = p.play_count || 0;
    state.lastDaily = p.last_daily || '';
    state.lastTick = Date.now();
    decayAccum = 0;
  }

  function syncProfile() {
    if (!account) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      api('/api/save', { method: 'PUT', body: JSON.stringify(profilePayload()) }).catch(() => {});
    }, 600);
  }

  function submitScore(game, score) {
    if (!account) return;
    api('/api/highscores', {
      method: 'POST',
      body: JSON.stringify({ game_id: game.id, score })
    }).then((row) => {
      if (row.score > (state[game.bestKey] || 0)) {
        state[game.bestKey] = row.score;
        saveState();
        refreshGamesSheet();
      }
    }).catch(() => {});
  }

  async function loadAccountProfile() {
    const me = await api('/api/me');
    account = { id: me.id, username: me.username, created_at: me.created_at };
    const hasServerPet = !!(me.profile && me.profile.character);
    if (!hasServerPet && state.character) {
      await api('/api/save', { method: 'PUT', body: JSON.stringify(profilePayload()) });
      toast('Your pet was saved to your account!');
    } else if (hasServerPet) {
      applyProfile(me.profile);
      localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    }
    updateAccountUI();
    refreshAll(true);
  }

  function showGameScreen(greet) {
    $('#selectScreen').classList.remove('active');
    $('#gameScreen').classList.add('active');
    refreshAll(true);
    if (greet) speak(greet, 2400);
  }

  function updateAccountUI() {
    const label = account ? account.username : 'Sign in / Create account';
    const top = $('#accountBtn');
    if (top) top.title = account ? `${label} — signed in` : 'Sign in / Create account';
    const selectLabel = $('#accountLabelSelect');
    if (selectLabel) selectLabel.textContent = label;
  }

  /* ------------------------- AUDIO ------------------------- */

  let audioCtx = null;
  function ensureAudio() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function tone(freq, start, duration, type = 'sine', vol = 0.07) {
    if (state.muted) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + start);
    gain.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + start);
    osc.stop(ctx.currentTime + start + duration + 0.02);
  }

  const SOUNDS = {
    click: () => tone(620, 0, 0.09, 'sine', 0.045),
    pop: () => { tone(720, 0, 0.07, 'triangle', 0.06); tone(980, 0.05, 0.08, 'sine', 0.04); },
    yum: () => { tone(520, 0, 0.1, 'sine', 0.05); tone(700, 0.09, 0.12, 'sine', 0.05); tone(880, 0.19, 0.12, 'sine', 0.04); },
    coin: () => { tone(1050, 0, 0.07, 'square', 0.035); tone(1400, 0.07, 0.1, 'square', 0.03); },
    error: () => { tone(220, 0, 0.16, 'sawtooth', 0.035); },
    splash: () => { tone(360, 0, 0.14, 'sine', 0.05); tone(540, 0.08, 0.16, 'sine', 0.04); tone(760, 0.16, 0.14, 'sine', 0.035); },
    sleep: () => { tone(520, 0, 0.2, 'sine', 0.04); tone(390, 0.16, 0.25, 'sine', 0.04); },
    level: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.18, 'triangle', 0.055)); }
  };
  function sound(name) { if (SOUNDS[name]) SOUNDS[name](); }

  const music = new Audio('assets/soundtrack.mp3');
  music.loop = true;
  music.preload = 'auto';
  music.volume = 0.35;
  let musicStarted = false;

  function startMusic() {
    if (!state.musicOn || musicStarted) return;
    musicStarted = true;
    const played = music.play();
    if (played && played.catch) played.catch(() => { musicStarted = false; });
  }

  function syncMusic() {
    music.muted = !state.musicOn;
    const btn = $('#musicBtn');
    if (btn) btn.textContent = state.musicOn ? '🎵' : '🔕';
    if (state.musicOn) startMusic();
  }

  function toggleMusic() {
    state.musicOn = !state.musicOn;
    syncMusic();
    saveState();
  }

  /* ------------------------- CHARACTER ART ------------------------- */

  function accessorySVG(id, char) {
    switch (id) {
      case 'bow':
        return `<g><path d="M100 52 Q70 30 70 50 Q70 66 100 58 Q130 66 130 50 Q130 30 100 52 Z" fill="#ff9bb7" stroke="#e67197" stroke-width="2"/><circle cx="100" cy="52" r="8" fill="#ffc0d2" stroke="#e67197" stroke-width="2"/><path d="M96 56 q-5 14 -10 17 M104 56 q5 14 10 17" stroke="#ff9bb7" stroke-width="5" fill="none" stroke-linecap="round"/></g>`;
      case 'hat':
        return `<g><ellipse cx="100" cy="52" rx="64" ry="15" fill="#e8c98a" stroke="#c19b5f" stroke-width="2.5"/><path d="M56 52 Q60 10 100 10 Q140 10 144 52 Z" fill="#f2d89c" stroke="#c19b5f" stroke-width="2.5"/><path d="M57 46 Q100 58 143 46" stroke="#d97f6f" stroke-width="6" fill="none"/></g>`;
      case 'scarf': {
        const dy = { chiikawa: -38, usagi: -52, hachiware: -42 }[char] || -40;
        return `<g transform="translate(0 ${dy})"><path d="M56 148 Q100 176 144 148 L148 166 Q100 194 52 166 Z" fill="#ff9bb7" stroke="#e67197" stroke-width="2"/><path d="M128 168 L146 190 L132 194 L116 170 Z" fill="#f487a8" stroke="#e67197" stroke-width="2"/></g>`;
      }
      case 'sunglasses':
        return `<g><rect x="54" y="94" width="41" height="26" rx="11" fill="#44445c" stroke="#2f2f42" stroke-width="2"/><rect x="105" y="94" width="41" height="26" rx="11" fill="#44445c" stroke="#2f2f42" stroke-width="2"/><path d="M95 104 q5 -6 10 0" stroke="#44445c" stroke-width="4" fill="none"/><path d="M60 99 l10 -2 M111 99 l10 -2" stroke="#fff" stroke-width="3" opacity=".55" stroke-linecap="round"/></g>`;
      case 'crown':
        return `<g><path d="M60 48 L68 12 L86 34 L100 4 L114 34 L132 12 L140 48 Z" fill="#ffd978" stroke="#d9a63f" stroke-width="2.5" stroke-linejoin="round"/><rect x="60" y="42" width="80" height="11" rx="4" fill="#ffcf5e" stroke="#d9a63f" stroke-width="2"/><circle cx="100" cy="30" r="5" fill="#ff8fb4"/><circle cx="74" cy="38" r="3.5" fill="#8bd9f5"/><circle cx="126" cy="38" r="3.5" fill="#8bd9f5"/></g>`;
      default:
        return '';
    }
  }

  // Uploaded character art: one sprite per visual state.
  // Each bbox is the visible character area, used to crop/anchor sprites.
  const ART = {
    chiikawa: {
      idle: { src: 'assets/chiikawa.png', w: 262, h: 286, bbox: [5, 2, 256, 281] },
      sad: { src: 'assets/chiikawa_sad.png', w: 888, h: 992, bbox: [19, 25, 860, 983] },
      eat: { src: 'assets/chiikawa_eat.png', w: 917, h: 1001, bbox: [20, 25, 885, 971] },
      sleep: { src: 'assets/chiikawa_sleep.png', w: 648, h: 451, bbox: [4, 3, 642, 435] },
      pat: { src: 'assets/chiikawa_pat.png', w: 811, h: 903, bbox: [7, 12, 786, 883] },
      left: { src: 'assets/chiikawa_left.png', w: 1056, h: 1023, bbox: [16, 17, 1042, 1014] },
      right: { src: 'assets/chiikawa_right.png', w: 1064, h: 1035, bbox: [11, 21, 1040, 1019] }
    },
    usagi: {
      idle: { src: 'assets/usagi.png', w: 234, h: 332, bbox: [5, 6, 227, 324] },
      sad: { src: 'assets/usagi_sad.png', w: 364, h: 447, bbox: [6, 0, 354, 446] },
      eat: { src: 'assets/usagi_eat.png', w: 719, h: 986, bbox: [10, 12, 705, 974] },
      sleep: { src: 'assets/usagi_sleep.png', w: 375, h: 259, bbox: [2, 4, 370, 255] },
      pat: { src: 'assets/usagi_pat.png', w: 301, h: 456, bbox: [8, 4, 294, 447] },
      left: { src: 'assets/usagi_left.png', w: 370, h: 537, bbox: [4, 9, 362, 527] },
      right: { src: 'assets/usagi_right.png', w: 370, h: 533, bbox: [4, 7, 364, 525] }
    },
    hachiware: {
      idle: { src: 'assets/hachiware.png', w: 254, h: 294, bbox: [6, 0, 250, 287] },
      sad: { src: 'assets/hachiware_sad.png', w: 683, h: 753, bbox: [5, 10, 671, 744] },
      eat: { src: 'assets/hachiware_eat.png', w: 1066, h: 1320, bbox: [8, 18, 1044, 1303] },
      sleep: { src: 'assets/hachiware_sleep.png', w: 415, h: 367, bbox: [6, 4, 406, 356] },
      pat: { src: 'assets/hachiware_pat.png', w: 595, h: 709, bbox: [7, 9, 582, 700] },
      left: { src: 'assets/hachiware_left.png', w: 744, h: 833, bbox: [8, 16, 726, 824] },
      right: { src: 'assets/hachiware_right.png', w: 740, h: 836, bbox: [9, 9, 727, 820] }
    }
  };
  const MOOD_BADGE = { happy: '✨', sad: '🥺', eat: '😋' };

  const imageCache = {};
  function petImage(src) {
    if (!imageCache[src]) {
      const img = new Image();
      img.decoding = 'async';
      img.src = src;
      imageCache[src] = img;
    }
    return imageCache[src];
  }
  Object.values(ART).forEach((sprites) => Object.values(sprites).forEach((a) => petImage(a.src)));

  function artFor(char, sprite = 'idle') {
    const set = ART[char] || ART.chiikawa;
    return set[sprite] || set.idle;
  }

  /* The uploaded art is one still image per state. This puppet redraws the
     active sprite every frame in horizontal slices with offset/scale waves,
     giving the character a squashy, breathing, waddling motion. */
  class PetPuppet {
    constructor(canvas, char, sprite, mood) {
      this.canvas = canvas;
      this.char = char;
      this.sprite = sprite;
      this.mood = mood;
      this.ctx = canvas.getContext('2d');
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.img = petImage(artFor(char, sprite).src);
      this.crop = artFor(char, sprite).bbox;
      this.baseW = 0;
      this.baseH = 0;
      this.sized = false;
      this.setMood(mood);
      this.reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.start = performance.now();
      this.action = null;
      this.running = true;
      this.frame = this.frame.bind(this);
      this.raf = requestAnimationFrame(this.frame);
    }

    setMood(mood) {
      this.mood = mood;
      this.canvas.className = `pet-canvas mood-${mood}`;
    }

    setSprite(sprite) {
      if (this.sprite === sprite) return;
      this.sprite = sprite;
      this.img = petImage(artFor(this.char, sprite).src);
      this.crop = artFor(this.char, sprite).bbox;
      this.sized = false;
    }

    trigger(type) {
      const durations = { bounce: 850, wiggle: 650, eat: 1700, tapped: 520 };
      this.action = { type, start: performance.now(), dur: durations[type] || 600 };
    }

    destroy() {
      this.running = false;
      cancelAnimationFrame(this.raf);
    }

    sizeCanvas() {
      const [x0, y0, x1, y1] = this.crop;
      const w = Math.max(1, x1 - x0 + 1);
      const h = Math.max(1, y1 - y0 + 1);
      const scale = Math.min(1, 620 / Math.max(w, h));
      this.canvas.width = Math.max(1, Math.round(w * scale * this.dpr));
      this.canvas.height = Math.max(1, Math.round(h * scale * this.dpr));
      this.ctx.setTransform(this.dpr * scale, 0, 0, this.dpr * scale, 0, 0);
      this.baseW = w;
      this.baseH = h;
      this.sized = true;
    }

    params(t, now) {
      let speed = 2.1, amp = 3.4, wave = 3.2, sway = 0.9;
      let squash = 0.012, droop = 0, headTilt = 0, jump = 0;

      if (this.mood === 'happy') { speed = 3.2; amp = 5.2; sway = 1.6; squash = 0.022; }
      else if (this.mood === 'sad') { speed = 1.1; amp = 1.9; sway = 0.4; droop = 7; headTilt = -6; }
      else if (this.mood === 'sleep') { speed = 0.9; amp = 2.6; sway = 0.3; droop = 4; headTilt = -8; squash = 0.018; }
      else if (this.mood === 'eat') { speed = 5.5; amp = 2.4; sway = 0.7; squash = 0.028; }

      if (this.action) {
        const pr = (now - this.action.start) / this.action.dur;
        if (pr >= 1) this.action = null;
        else {
          const k = this.action.type;
          if (k === 'bounce') { jump = -46 * Math.sin(Math.PI * pr); squash += 0.09 * Math.sin(Math.PI * pr * 2); amp += 4; }
          else if (k === 'tapped') { squash += 0.13 * Math.sin(Math.PI * pr); jump = -12 * Math.sin(Math.PI * pr); }
          else if (k === 'wiggle') { sway += 11 * Math.sin(pr * Math.PI * 4) * (1 - pr); }
          else if (k === 'eat') { squash += 0.055 * Math.sin(pr * Math.PI * 12); }
        }
      }
      if (this.reducedMotion) {
        speed = 0; amp = 0; sway = 0; squash = 0; droop = 0; headTilt = 0; jump = 0;
      }
      return { speed, amp, wave, sway, squash, droop, headTilt, jump, swayPhase: 0.6 };
    }

    frame(now) {
      if (!this.running) return;
      if (this.img.complete && this.img.naturalWidth) {
        if (!this.sized) this.sizeCanvas();
        const W = this.baseW;
        const H = this.baseH;
        const [cropX, cropY] = this.crop;
        const ctx = this.ctx;
        ctx.clearRect(0, 0, W, H);
        const p = this.params((now - this.start) / 1000, now);
        const slices = 30;
        const sh = H / slices;
        for (let i = 0; i < slices; i++) {
          const y = i * sh;
          const ny = y / H;
          const phase = (now - this.start) / 1000 * p.speed + ny * p.wave;
          const env = 0.25 + 0.75 * Math.sin(ny * Math.PI);
          const dy = Math.sin(phase) * p.amp * env + p.droop * (1 - ny) + p.jump;
          const dx = Math.sin(phase * 0.75 + p.swayPhase) * p.sway * (0.4 + 0.6 * ny)
            + p.headTilt * Math.max(0, (0.42 - ny) / 0.42);
          const dw = W * (1 + p.squash * Math.sin(phase * 1.15));
          const srcH = Math.min(sh + 1, H - y);
          ctx.drawImage(this.img, cropX, cropY + y, W, srcH, dx - (dw - W) / 2, y + dy, dw, srcH);
        }
      }
      this.raf = requestAnimationFrame(this.frame);
    }
  }

  function overlayStyleFor(char, sprite) {
    const art = artFor(char, sprite);
    const [x0, y0, x1, y1] = art.bbox;
    // The puppet crops each sprite to its bbox, so the visible character is a
    // letterboxed bbox-sized rect inside the square stage.
    const w = Math.max(1, x1 - x0 + 1);
    const h = Math.max(1, y1 - y0 + 1);
    const max = Math.max(w, h);
    const width = (w / max) * 100;
    const height = (h / max) * 100;
    const left = (100 - width) / 2;
    const top = (100 - height) / 2;
    const pct = (v) => `${v.toFixed(2)}%`;
    return `left:${pct(left)};top:${pct(top)};width:${pct(width)};height:${pct(height)}`;
  }

  function accessoryOverlayHTML(char, sprite, accessory) {
    if (!accessory) return '';
    return `<div class="pet-accessory" style="${overlayStyleFor(char, sprite)}"><svg viewBox="0 0 200 200" preserveAspectRatio="none" aria-hidden="true">${accessorySVG(accessory, char)}</svg></div>`;
  }

  function updateAccessoryOverlay(container, char, sprite) {
    const el = container.querySelector('.pet-accessory');
    if (!el) return;
    el.setAttribute('style', overlayStyleFor(char, sprite));
  }

  function moodBadgeHTML(mood) {
    return MOOD_BADGE[mood] ? `<div class="mood-badge">${MOOD_BADGE[mood]}</div>` : '';
  }

  function croppedArtHTML(char, sprite = 'idle', mood = 'normal', accessory = null, className = '') {
    if (!ART[char]) char = 'chiikawa';
    const art = artFor(char, sprite);
    const [x0, y0, x1, y1] = art.bbox;
    const bw = Math.max(1, x1 - x0 + 1);
    const bh = Math.max(1, y1 - y0 + 1);
    const max = Math.max(bw, bh);
    // Letterbox the visible bbox inside a square container, then place the full image.
    const boxW = (bw / max) * 100;
    const boxH = (bh / max) * 100;
    const boxLeft = (100 - boxW) / 2;
    const boxTop = (100 - boxH) / 2;
    const imgW = (art.w / max) * 100;
    const imgH = (art.h / max) * 100;
    const imgLeft = boxLeft - (x0 / max) * 100;
    const imgTop = boxTop - (y0 / max) * 100;
    const label = CHARACTERS[char] ? CHARACTERS[char].name : 'Pet';
    return `<span class="pet-crop ${className}" aria-label="${esc(label)}" role="img">`
      + `<img class="pet-img mood-${mood}" src="${art.src}" alt="" draggable="false" `
      + `style="width:${imgW.toFixed(2)}%;height:${imgH.toFixed(2)}%;left:${imgLeft.toFixed(2)}%;top:${imgTop.toFixed(2)}%;">`
      + accessoryOverlayHTML(char, sprite, accessory) + moodBadgeHTML(mood)
      + `</span>`;
  }

  function characterArt(char, sprite = 'idle', mood = 'normal', accessory = null) {
    return croppedArtHTML(char, sprite, mood, accessory);
  }

  function mountPet(container, char, sprite, mood, accessory) {
    if (container._puppet) { container._puppet.destroy(); container._puppet = null; }
    const label = CHARACTERS[char] ? CHARACTERS[char].name : 'Pet';
    container.innerHTML = `<canvas class="pet-canvas" role="img" aria-label="${label}"></canvas>`
      + accessoryOverlayHTML(char, sprite, accessory) + moodBadgeHTML(mood);
    const puppet = new PetPuppet(container.querySelector('.pet-canvas'), CHARACTERS[char] ? char : 'chiikawa', sprite, mood);
    container._puppet = puppet;
    return puppet;
  }

  function updateMoodBadge(container, mood) {
    const old = container.querySelector('.mood-badge');
    if (old) old.remove();
    container.insertAdjacentHTML('beforeend', moodBadgeHTML(mood));
  }

  /* ------------------------- SELECT SCREEN ------------------------- */

  function renderSelectCards() {
    $('#characterCards').innerHTML = Object.entries(CHARACTERS).map(([id, c]) => `
      <button class="char-card ${selectedChar === id ? 'selected' : ''}" data-char="${id}" style="--card-tint:${c.tint}">
        <div class="char-card-art">${characterArt(id, 'idle', 'happy')}</div>
        <div class="char-card-name">${c.name}</div>
        <div class="char-card-desc">${c.desc}</div>
        <div class="char-card-tag">${c.tag}</div>
      </button>
    `).join('');

    $$('.char-card').forEach((card) => card.addEventListener('click', () => {
      selectedChar = card.dataset.char;
      ensureAudio();
      sound('pop');
      renderSelectCards();
      $('#startBtn').disabled = false;
    }));
    $('#startBtn').disabled = !selectedChar;
  }

  function startGame() {
    if (!selectedChar) return;
    const returning = !!state.character && state.character === selectedChar;
    if (!returning) {
      state.character = selectedChar;
      state.name = CHARACTERS[selectedChar].name;
      state.level = 1;
      state.xp = 0;
      state.coins = 120;
      state.stats = freshState().stats;
      state.sleeping = false;
      state.ownedAccessories = [];
      state.equipped = null;
      state.ownedDecor = [];
      state.activeDecor = [];
      state.ownedWallpapers = ['cream'];
      state.wallpaper = 'cream';
    }
    saveState();
    $('#selectScreen').classList.remove('active');
    $('#gameScreen').classList.add('active');
    refreshAll(true);
    speak(returning ? `Welcome back, ${esc(petName())}!` : `${CHARACTERS[selectedChar].quote} Let's be friends!`, 3200);
    sound('level');
  }

  function petName() {
    return state.name || (state.character ? CHARACTERS[state.character].name : 'Chiikawa');
  }

  function showSelectScreen() {
    $('#gameScreen').classList.remove('active');
    $('#selectScreen').classList.add('active');
    closeSheet();
    closeModal(true);
    renderSelectCards();
  }

  /* ------------------------- UI RENDER ------------------------- */

  function getMood() {
    if (state.sleeping) return 'sleep';
    if (tempMood === 'eat') return 'eat';
    const s = state.stats;
    if (s.happiness < 50 || s.fullness < 18 || s.cleanliness < 18 || s.energy < 15) return 'sad';
    if (s.happiness >= 72 && s.fullness >= 55 && s.cleanliness >= 45) return 'happy';
    return 'normal';
  }

  function getSprite() {
    if (state.sleeping) return 'sleep';
    if (patMood) return 'pat';
    if (tempMood === 'eat') return 'eat';
    if (state.stats.happiness < 50) return 'sad';
    return 'idle';
  }

  function moodInfo() {
    if (state.sleeping) return { face: '😴', text: 'Zzz... sweet dreams!' };
    const s = state.stats;
    if (s.fullness < 18) return { face: '🥺', text: 'My tummy is rumbling...' };
    if (s.cleanliness < 18) return { face: '🫧', text: 'I feel a bit yucky...' };
    if (s.energy < 15) return { face: '😪', text: 'So sleepy...' };
    if (s.happiness < 25) return { face: '😢', text: 'Can we play together?' };
    if (s.happiness < 50) return { face: '🥺', text: 'I feel a little lonely...' };
    if (s.happiness >= 72) return { face: '😊', text: "I'm so happy! ♡" };
    return { face: '🙂', text: 'Doing okay, thanks!' };
  }

  function tips() {
    const s = state.stats;
    if (s.fullness < 40) return 'A hungry pet needs a tasty snack!';
    if (s.cleanliness < 40) return 'Time for a bubbly bath!';
    if (s.energy < 40) return 'A little nap will help lots.';
    if (s.happiness < 40) return 'Try a minigame to cheer them up!';
    return 'Keep all bars high for a happy pet!';
  }

  function renderStats() {
    $('#statsList').innerHTML = STATS.map((st) => {
      const val = Math.round(state.stats[st.key]);
      return `<div class="stat-row">
        <div class="stat-icon">${st.icon}</div>
        <div>
          <div class="stat-top"><span>${st.name}</span><span class="stat-val">${val}%</span></div>
          <div class="stat-track"><div class="stat-fill ${val < 20 ? 'low' : ''}" style="width:${val}%;background:${st.color}"></div></div>
        </div>
      </div>`;
    }).join('');

    const m = moodInfo();
    $('#moodFace').textContent = m.face;
    $('#moodText').textContent = m.text;
    $('#careTip').textContent = tips();
    $('#coinCount').textContent = Math.floor(state.coins);
    $('#levelNum').textContent = state.level;
    $('#xpFill').style.width = `${clamp(state.xp / xpNeeded() * 100, 0, 100)}%`;
    $('#petNameDisplay').textContent = petName();
    $('#petSpeciesDisplay').textContent = state.character ? CHARACTERS[state.character].tag : '';
    $('#petNameCaption').textContent = petName();
    $('#petAvatarMini').innerHTML = characterArt(state.character, getSprite(), getMood(), state.equipped);

    const dailyDone = state.lastDaily === todayString();
    const daily = $('#dailyBtn');
    daily.classList.toggle('claimed', dailyDone);
    daily.disabled = dailyDone;
    $('#dailyLabel').textContent = dailyDone ? '✓ Gift claimed' : '🎁 Daily Gift';
  }

  function renderPet(force = false) {
    const mood = getMood();
    const sprite = getSprite();
    const rebuild = force || !mainPuppet || mainPuppet.char !== state.character
      || mainPuppet.accessory !== state.equipped;
    if (!rebuild && mood === lastMoodRendered && sprite === lastSpriteRendered) return;
    lastMoodRendered = mood;
    lastSpriteRendered = sprite;
    if (rebuild) {
      mainPuppet = mountPet($('#pet'), state.character, sprite, mood, state.equipped);
      mainPuppet.accessory = state.equipped;
    } else {
      mainPuppet.setSprite(sprite);
      mainPuppet.setMood(mood);
      updateAccessoryOverlay($('#pet'), state.character, sprite);
      updateMoodBadge($('#pet'), mood);
    }
  }

  function renderRoom() {
    const wp = WALLPAPERS.find((w) => w.id === state.wallpaper) || WALLPAPERS[0];
    $('#room').style.setProperty('--wallpaper', wp.color);
    DECOR.forEach((d) => {
      const el = $('#decor' + d.id.charAt(0).toUpperCase() + d.id.slice(1));
      if (el) el.classList.toggle('show', state.activeDecor.includes(d.id));
    });
    $('#room').classList.toggle('is-sleeping', state.sleeping);
    $('#sleepLabel').textContent = state.sleeping ? 'Wake Up' : 'Sleep';
    $('#sleepSub').textContent = state.sleeping ? 'Sweet dreams...' : 'Rest & recharge';
    $('#sleepBtn').classList.toggle('active-mode', state.sleeping);
  }

  function refreshAll(forcePet = false) {
    renderStats();
    renderPet(forcePet);
    renderRoom();
    updateNav();
  }

  function updateNav() {
    $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.tab === currentTab));
  }

  let speechTimer = null;
  function speak(text, ms = 2200) {
    const bubble = $('#speechBubble');
    bubble.textContent = text;
    bubble.classList.add('show');
    clearTimeout(speechTimer);
    speechTimer = setTimeout(() => bubble.classList.remove('show'), ms);
  }

  function fx(emoji, count = 5) {
    const layer = $('#fxLayer');
    for (let i = 0; i < count; i++) {
      const el = document.createElement('div');
      el.className = 'fx-item';
      el.textContent = emoji;
      el.style.left = `${rand(38, 62)}%`;
      el.style.top = `${rand(38, 60)}%`;
      el.style.animationDelay = `${i * 0.09}s`;
      layer.appendChild(el);
      setTimeout(() => el.remove(), 1800 + i * 90);
    }
  }

  function fxText(text) {
    const el = document.createElement('div');
    el.className = 'fx-item text';
    el.textContent = text;
    el.style.left = '50%';
    el.style.top = '42%';
    $('#fxLayer').appendChild(el);
    setTimeout(() => el.remove(), 1700);
  }

  function animatePet(cls) {
    if (mainPuppet) mainPuppet.trigger(cls);
  }

  function toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    $('#toastLayer').appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  function confetti() {
    const colors = ['#ff9bb7', '#ffd978', '#a8e3c9', '#a9d9f5', '#d7c4f5'];
    for (let i = 0; i < 46; i++) {
      const el = document.createElement('div');
      el.className = 'confetti';
      el.style.left = `${rand(0, 100)}%`;
      el.style.background = colors[i % colors.length];
      el.style.animationDuration = `${rand(1.6, 3.1)}s`;
      el.style.animationDelay = `${rand(0, 0.5)}s`;
      $('#confettiLayer').appendChild(el);
      setTimeout(() => el.remove(), 3900);
    }
  }

  /* ------------------------- PROGRESSION ------------------------- */

  function xpNeeded() { return 80 + (state.level - 1) * 45; }

  function addXp(amount) {
    state.xp += amount;
    let leveled = false;
    while (state.xp >= xpNeeded()) {
      state.xp -= xpNeeded();
      state.level += 1;
      const bonus = 20 + state.level * 10;
      state.coins += bonus;
      leveled = true;
      toast(`🎉 Level ${state.level}! +${bonus} coins`);
    }
    if (leveled) {
      sound('level');
      confetti();
      animatePet('bounce', 800);
      speak(`Level ${state.level}! You're the best!`, 2600);
    }
  }

  function addStat(key, amount) {
    state.stats[key] = clamp(state.stats[key] + amount, 0, 100);
  }

  function canAct() {
    if (state.sleeping) {
      toast('Shhh... your pet is sleeping. Wake them first!');
      sound('error');
      return false;
    }
    return true;
  }

  function spend(n) {
    if (state.coins < n) {
      toast('Not enough coins! Try a minigame.');
      sound('error');
      return false;
    }
    state.coins -= n;
    sound('coin');
    return true;
  }

  /* ------------------------- MODAL / SHEET ------------------------- */

  function openModal(html, onClose) {
    closeModal(true);
    const layer = $('#modalLayer');
    layer.innerHTML = `<div class="modal-backdrop"></div><div class="modal">${html}</div>`;
    modalCleanup = onClose || null;
    layer.querySelector('.modal-backdrop').addEventListener('click', () => closeModal());
    layer.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', () => closeModal()));
    return layer.querySelector('.modal');
  }

  function closeModal(silent = false) {
    const cleanup = modalCleanup;
    modalCleanup = null;
    $('#modalLayer').innerHTML = '';
    if (cleanup) cleanup();
    if (!silent) sound('click');
  }

  function modalShell(title, sub, body) {
    return `<button class="icon-btn modal-close" data-close-modal aria-label="Close">✕</button>
      <h2 class="modal-title">${title}</h2><p class="modal-sub">${sub}</p>${body}`;
  }

  function openSheet(name) {
    currentTab = name;
    updateNav();
    if (name === 'care') { closeSheet(); return; }
    const titles = { games: '🎮 Minigames', shop: '🛍️ Shop', room: '🪴 My Room' };
    $('#sheetTitle').textContent = titles[name];
    const body = $('#sheetBody');
    if (name === 'games') renderGamesSheet(body);
    if (name === 'shop') renderShopSheet(body);
    if (name === 'room') renderRoomSheet(body);
    $('#sheet').classList.add('show');
    $('#sheetBackdrop').classList.add('show');
    sound('click');
  }

  function closeSheet() {
    $('#sheet').classList.remove('show');
    $('#sheetBackdrop').classList.remove('show');
  }

  /* ------------------------- VISIT FRIENDS ------------------------- */

  const VISIT_LINES = [
    'Hi! Thanks for visiting me ♡',
    'Hehe, that tickles!',
    'Let\'s be friends!',
    'I\'m so happy you came by!',
    'Come play again soon, okay?'
  ];

  async function openVisits() {
    if (!account) {
      toast('Sign in to visit other players\' pets.');
      openAccount();
      return;
    }
    const loading = openModal(modalShell('🏡 Pet Neighborhood', 'Looking for other players...',
      '<div class="visit-loading">Fetching pets...</div>'));
    let pets;
    try {
      pets = await api('/api/pets');
    } catch (e) {
      if (!loading.isConnected) return;
      if (e.status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        account = null;
        updateAccountUI();
        toast('Please sign in again.');
        openAccount();
        return;
      }
      openModal(modalShell('🏡 Pet Neighborhood', 'The neighborhood is quiet right now.',
        `<div class="visit-empty">${esc(e.message || 'Could not load pets. Please try again.')}</div>
        <div class="modal-actions"><button class="mini-btn grey" data-close-modal>Close</button></div>`));
      return;
    }
    if (!loading.isConnected) return;
    renderVisitList(pets);
  }

  function renderVisitList(pets) {
    const cards = pets.map((p) => {
      const char = CHARACTERS[p.character] ? p.character : 'chiikawa';
      return `<button class="visit-card" data-visit="${p.player_id}">
        <span class="visit-thumb">${croppedArtHTML(char, 'idle', 'normal')}</span>
        <span class="visit-name">${esc(p.pet_name || 'Pet')}</span>
        <span class="visit-owner">by ${esc(p.username)}</span>
        <span class="visit-level">Level ${p.level}</span>
      </button>`;
    }).join('');
    const modal = openModal(modalShell('🏡 Pet Neighborhood',
      pets.length ? 'Visit a pet and say hello. Every pet loves a friendly face!' : 'No other pets have moved in yet.',
      `<div class="visit-toolbar"><span>${pets.length} pet${pets.length === 1 ? '' : 's'} nearby</span>
        <button class="mini-btn grey" id="visitRefresh">Refresh</button></div>
      ${pets.length ? `<div class="visit-grid">${cards}</div>` : '<div class="visit-empty">Invite a friend to create an account and play, then their pet will show up here!</div>'}
      <p class="visit-note">Visiting is just for saying hi — their pet\'s stats stay safe.</p>`));

    modal.querySelectorAll('[data-visit]').forEach((btn) => btn.addEventListener('click', () => {
      const pet = pets.find((p) => String(p.player_id) === btn.dataset.visit);
      if (pet) openVisitPet(pet);
    }));
    modal.querySelector('#visitRefresh').addEventListener('click', () => openVisits());
  }

  function openVisitPet(pet) {
    const char = CHARACTERS[pet.character] ? pet.character : 'chiikawa';
    const mood = pet.happiness < 50 ? 'sad' : 'happy';
    const sprite = mood === 'sad' ? 'sad' : 'idle';
    const statRows = STATS.map((s) => {
      const value = clamp(Math.round(pet[s.key] ?? 0), 0, 100);
      return `<div class="visit-stat">
        <div class="visit-stat-top"><span>${s.icon} ${s.name}</span><b>${value}</b></div>
        <div class="stat-track"><div class="stat-fill" style="width:${value}%;background:${s.color}"></div></div>
      </div>`;
    }).join('');

    const body = `<div class="visit-room">
        <div class="visit-room-deco">☁️ ✨ ☁️</div>
        <div class="visit-pet" id="visitPet"></div>
        <div class="visit-say" id="visitSay">Hi! Thanks for visiting me ♡</div>
      </div>
      <div class="visit-stats">${statRows}</div>
      <div class="modal-actions">
        <button class="mini-btn green" id="visitPat">💕 Say hi</button>
        <button class="mini-btn grey" id="visitBack">‹ All pets</button>
      </div>
      <p class="visit-note">Pet sitting with ${esc(pet.username)} · Level ${pet.level}</p>`;

    let puppet = null;
    const modal = openModal(modalShell(`${esc(pet.pet_name || 'Pet')}'s home`,
      `A cozy visit with ${esc(pet.username)}'s little friend.`, body),
      () => { if (puppet) puppet.destroy(); });
    puppet = mountPet(modal.querySelector('#visitPet'), char, sprite, mood);

    let line = 0;
    modal.querySelector('#visitPat').addEventListener('click', () => {
      puppet.trigger('tapped');
      const say = modal.querySelector('#visitSay');
      say.textContent = VISIT_LINES[line % VISIT_LINES.length];
      line += 1;
      say.classList.remove('pop');
      void say.offsetWidth;
      say.classList.add('pop');
      sound('pop');
    });
    modal.querySelector('#visitBack').addEventListener('click', () => openVisits());
  }

  /* ------------------------- FEED ------------------------- */

  function openFeed() {
    if (!canAct()) return;
    const body = `<div class="food-grid">${FOODS.map((f) => `
      <button class="food-card" data-food="${f.id}">
        <div class="food-emoji">${f.emoji}</div>
        <div class="food-name">${f.name}</div>
        <div class="food-effect">+${f.fill} fullness · +${f.joy} joy</div>
        <span class="price-tag">🪙 ${f.price}</span>
      </button>`).join('')}</div>`;
    const modal = openModal(modalShell('Time to eat!', 'Pick a treat for your little friend.', body));

    modal.querySelectorAll('[data-food]').forEach((btn) => btn.addEventListener('click', () => {
      const food = FOODS.find((f) => f.id === btn.dataset.food);
      if (!spend(food.price)) return;
      addStat('fullness', food.fill);
      addStat('happiness', food.joy);
      state.feedCount += 1;
      addXp(8);
      tempMood = 'eat';
      clearTimeout(tempMoodTimer);
      tempMoodTimer = setTimeout(() => { tempMood = null; lastMoodRendered = ''; renderPet(true); renderStats(); }, 1700);
      renderPet(true);
      animatePet('eat', 1800);
      fx(food.emoji, 4);
      speak(`Nom nom! ${food.name} is yummy!`);
      sound('yum');
      closeModal(true);
      saveState();
      refreshAll();
    }));
  }

  /* ------------------------- WASH ------------------------- */

  function openWash() {
    if (!canAct()) return;
    const spots = [[26, 34], [68, 30], [44, 66], [78, 62], [20, 68], [55, 48]];
    const dirt = spots.map((p, i) => `<div class="dirt-spot" data-spot="${i}" style="left:${p[0]}%;top:${p[1]}%">🦠</div>`).join('');
    const bubbles = Array.from({ length: 9 }, (_, i) => `<div class="bubble" style="left:${rand(5, 90)}%;bottom:${rand(0, 40)}%;width:${rand(14, 34)}px;height:${rand(14, 34)}px;animation-delay:${i * 0.3}s"></div>`).join('');
    const body = `<div class="wash-area">${bubbles}<div class="pet"></div>${dirt}</div>
      <p class="modal-sub" style="margin-top:12px">Tap all the dirty spots to scrub them away!</p>`;
    let washPuppet = null;
    const modal = openModal(modalShell('Bubble Bath!', 'Scrub-a-dub-dub, clean little pet.', body),
      () => { if (washPuppet) washPuppet.destroy(); });
    washPuppet = mountPet(modal.querySelector('.wash-area .pet'), state.character, 'idle', 'happy', state.equipped);
    let cleaned = 0;
    const total = spots.length;

    modal.querySelectorAll('[data-spot]').forEach((el) => el.addEventListener('click', () => {
      const r = el.getBoundingClientRect();
      const pop = document.createElement('div');
      pop.className = 'mg-pop';
      pop.textContent = '🫧';
      pop.style.left = `${r.left - modal.getBoundingClientRect().left}px`;
      pop.style.top = `${r.top - modal.getBoundingClientRect().top}px`;
      modal.appendChild(pop);
      setTimeout(() => pop.remove(), 650);
      el.remove();
      cleaned += 1;
      sound('splash');
      if (cleaned === total) {
        addStat('cleanliness', 36);
        addStat('happiness', 9);
        state.coins += 6;
        addXp(16);
        sound('coin');
        confetti();
        speak('So fresh and clean! ✨');
        closeModal(true);
        saveState();
        refreshAll();
        toast('✨ Sparkling clean! +6 coins');
      }
    }));
  }

  /* ------------------------- SLEEP ------------------------- */

  function toggleSleep() {
    state.sleeping = !state.sleeping;
    sound(state.sleeping ? 'sleep' : 'click');
    if (state.sleeping) {
      speak('Goodnight... zzz', 2500);
      toast(' Lights out — energy is restoring 💤');
    } else {
      speak('Good morning! ☀️', 2400);
      lastMoodRendered = '';
    }
    saveState();
    refreshAll();
  }

  /* ------------------------- PETTING ------------------------- */

  function patPet() {
    const now = Date.now();
    if (now - lastPat < 450) return;
    lastPat = now;
    if (state.sleeping) { toast('Shhh... let them rest.'); return; }
    addStat('happiness', 2);
    patMood = true;
    clearTimeout(patMoodTimer);
    patMoodTimer = setTimeout(() => { patMood = false; renderPet(); renderStats(); }, 900);
    animatePet('tapped', 480);
    fx('💕', 3);
    speak(['Hehe! ♡', 'That tickles!', 'More pats please!', '♡ ♡ ♡'][Math.floor(rand(0, 4))], 1500);
    sound('pop');
    addXp(1);
    saveState();
    refreshAll();
  }

  /* ------------------------- MINIGAMES ------------------------- */

  const GAMES = [
    {
      id: 'skyjump', name: 'Sky Jump', emoji: '☁️', kind: 'jump',
      desc: 'Tap left or right to steer your pet as they bounce up the clouds!',
      duration: 18000, bestKey: 'bestStar'
    },
    {
      id: 'skyhop', name: 'Sky Hop', emoji: '🌤️', kind: 'hop',
      desc: 'Tap left or right to hop up the clouds. Don\'t fall!',
      duration: 18000, bestKey: 'bestBalloon'
    },
    {
      id: 'cloudpass', name: 'Cloud Pass', emoji: '🌥️', kind: 'cloud',
      desc: 'Tap to flap and slip through the cloud gates. How far can you fly?',
      duration: 20000, bestKey: 'bestCloud'
    },
    {
      id: 'fooddrop', name: 'Food Drop', emoji: '🍎', kind: 'food',
      desc: 'Slide left and right to catch the falling snacks — watch out for bombs!',
      duration: 20000, bestKey: 'bestFood'
    }
  ];

  function renderGamesSheet(body) {
    body.innerHTML = `<p class="section-note">Play together to earn coins, happiness and XP. Every score is a new memory! ♡</p>
      <div class="grid-cards">${GAMES.map((g) => `
        <div class="game-card">
          <div class="shop-art" style="font-size:46px">${g.emoji}</div>
          <div class="shop-name">${g.name}</div>
          <div class="shop-desc">${g.desc}</div>
          <span class="price-tag">Best: ${state[g.bestKey]}</span>
          <button class="mini-btn" data-game="${g.id}">Play!</button>
        </div>`).join('')}</div>
      <h3 class="subheading">🏆 Global high scores</h3>
      <div class="leaderboard" id="leaderboardList">Loading...</div>`;
    body.querySelectorAll('[data-game]').forEach((b) => b.addEventListener('click', () => {
      if (!canAct()) { closeSheet(); return; }
      closeSheet();
      startMinigame(GAMES.find((g) => g.id === b.dataset.game));
    }));
    loadLeaderboard(body);
  }

  function refreshGamesSheet() {
    const sheet = $('#sheet');
    const body = $('#sheetBody');
    if (sheet && sheet.classList.contains('show') && currentTab === 'games' && body) {
      renderGamesSheet(body);
    }
  }

  async function loadLeaderboard(body) {
    const el = body.querySelector('#leaderboardList');
    if (!el) return;
    if (!account) {
      el.innerHTML = '<p class="section-note">Sign in to save your scores and see the global leaderboard.</p>';
      return;
    }
    try {
      const [jump, hop, cloud, food] = await Promise.all([
        api('/api/leaderboard?game_id=skyjump&limit=5'),
        api('/api/leaderboard?game_id=skyhop&limit=5'),
        api('/api/leaderboard?game_id=cloudpass&limit=5'),
        api('/api/leaderboard?game_id=fooddrop&limit=5')
      ]);
      const list = (title, emoji, rows) => `<div class="lb-col"><h4>${emoji} ${title}</h4>
        ${rows.length
          ? rows.map((r) => `<div class="lb-row"><span>${r.rank}. ${esc(r.username)}</span><b>${r.score}</b></div>`).join('')
          : '<div class="lb-row empty">No scores yet — be the first!</div>'}
      </div>`;
      el.innerHTML = `<div class="lb-cols">${list('Sky Jump', '☁️', jump)}${list('Sky Hop', '🌤️', hop)}${list('Cloud Pass', '🌥️', cloud)}${list('Food Drop', '🍎', food)}</div>`;
    } catch (e) {
      el.innerHTML = '<p class="section-note">Leaderboard is unavailable right now.</p>';
    }
  }

  function minigameBody(game, areaClass, inner) {
    return `<div class="mg-hud"><span>Score: <b id="mgScore">0</b></span><span>Time: <b id="mgTime">${Math.ceil(game.duration / 1000)}</b>s</span></div>
      <div class="minigame-area ${areaClass}" id="mgArea">${inner}
        <div class="mg-start"><h3>${game.emoji} ${game.name}</h3>
          <p>${game.desc}</p>
          <button class="mini-btn" id="mgBegin">Start!</button>
        </div>
      </div>`;
  }

  function finishMinigame(game, score) {
    const coins = Math.max(6, Math.round(score * 1.6));
    const joy = clamp(Math.round(score * 1.5), 0, 26);
    state.coins += coins;
    addStat('happiness', joy);
    addXp(score * 3 + 5);
    state.playCount += 1;
    const isBest = score > state[game.bestKey];
    if (isBest) state[game.bestKey] = score;
    submitScore(game, score);
    sound('coin');
    if (isBest && score > 0) confetti();
    saveState();
    refreshAll();

    const result = `<div style="text-align:center;padding:8px 0 4px">
      <div style="font-size:60px">${isBest ? '🏆' : game.emoji}</div>
      <h2 class="modal-title">${isBest ? 'New best score!' : 'Great job!'}</h2>
      <p class="modal-sub">You scored <b>${score}</b> points in ${game.name}.</p>
      <div class="shop-card" style="max-width:240px;margin:0 auto">
        <div class="shop-name">Rewards earned</div>
        <div style="display:flex;gap:14px;font-weight:700;font-size:15px">
          <span>🪙 ${coins}</span><span>💖 +${joy}</span><span>✨ +${score * 3 + 5} XP</span>
        </div>
      </div>
      <div class="modal-actions">
        <button class="mini-btn grey" data-close-modal>Close</button>
        <button class="mini-btn" id="mgAgain">Play Again</button>
      </div>
    </div>`;
    const resultModal = openModal(result);
    resultModal.querySelector('#mgAgain').addEventListener('click', () => startMinigame(game));
  }

  function startMinigame(game) {
    if (game.kind === 'jump') startSkyJump(game);
    else if (game.kind === 'hop') startSkyHop(game);
    else if (game.kind === 'cloud') startCloudPass(game);
    else startFoodDrop(game);
  }

  /* Your pet bounces up moving clouds. Tap left or right to steer. */
  function startSkyJump(game) {
    const body = minigameBody(game, 'sky-jump', `<div class="sky-world">
      <div class="sky-pet" id="skyPet">${characterArt(state.character, 'idle')}</div>
    </div>`);
    let raf = null;
    let timer = null;
    let countdown = null;
    let running = false;
    let ended = false;
    let last = 0;
    let cameraY = 0;
    let score = 0;
    let seconds = Math.ceil(game.duration / 1000);
    let stop = () => {};

    const modal = openModal(modalShell(game.name, 'Tap left or right — your pet jumps on their own!', body), () => stop());
    const area = modal.querySelector('#mgArea');
    const world = modal.querySelector('.sky-world');
    const petEl = modal.querySelector('#skyPet');
    const scoreEl = modal.querySelector('#mgScore');
    const timeEl = modal.querySelector('#mgTime');
    const begin = modal.querySelector('#mgBegin');
    const W = area.clientWidth || 360;
    const H = area.clientHeight || 330;
    const petW = 62;
    const petH = 62;
    const gravity = 1050;
    const jumpV = 560;
    const pet = { x: W / 2, y: 0, vy: 0 };
    let targetX = pet.x;
    let topY = 0;
    const platforms = [];

    function addPlatform(x, y, w) {
      const el = document.createElement('div');
      el.className = 'sky-platform';
      el.style.width = `${w}px`;
      world.appendChild(el);
      const p = { x, y, w, el };
      platforms.push(p);
      return p;
    }

    function ensurePlatforms() {
      while (topY < pet.y + H * 1.6) {
        topY += rand(58, 100);
        const prev = platforms[platforms.length - 1];
        const x = clamp((prev ? prev.x : W / 2 - 45) + rand(-110, 110), 6, W - 106);
        addPlatform(x, topY, rand(76, 104));
      }
    }

    function render() {
      petEl.style.left = `${pet.x - petW / 2}px`;
      petEl.style.top = `${H - (pet.y - cameraY) - petH}px`;
      platforms.forEach((p) => {
        p.el.style.left = `${p.x}px`;
        p.el.style.top = `${H - (p.y - cameraY)}px`;
      });
    }

    let currentDir = 'idle';
    function setDir(dir) {
      if (dir === currentDir) return;
      currentDir = dir;
      petEl.innerHTML = characterArt(state.character, dir);
    }

    function end() {
      if (ended) return;
      stop();
      finishMinigame(game, score);
    }

    stop = () => {
      running = false;
      ended = true;
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearInterval(countdown);
      document.removeEventListener('pointerup', resetDir);
      document.removeEventListener('pointercancel', resetDir);
      document.removeEventListener('pointerleave', resetDir);
    };

    function resetDir() {
      if (!running) return;
      setDir('idle');
    }

    function frame(now) {
      if (!running) return;
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      const prevY = pet.y;
      pet.vy -= gravity * dt;
      pet.y += pet.vy * dt;
      pet.x += (targetX - pet.x) * Math.min(1, dt * 9);

      if (pet.vy <= 0) {
        for (const p of platforms) {
          if (prevY >= p.y - 2 && pet.y <= p.y
            && pet.x + petW / 2 > p.x && pet.x - petW / 2 < p.x + p.w) {
            pet.y = p.y;
            pet.vy = jumpV;
            sound('pop');
            break;
          }
        }
      }

      cameraY = Math.max(0, pet.y - H * 0.42);
      score = Math.max(score, Math.floor(pet.y / 10));
      scoreEl.textContent = score;
      ensurePlatforms();
      while (platforms.length > 2 && platforms[0].y < cameraY - 100) {
        platforms[0].el.remove();
        platforms.shift();
      }
      render();
      if (pet.y < cameraY - 60) { end(); return; }
      raf = requestAnimationFrame(frame);
    }

    area.addEventListener('pointerdown', (e) => {
      if (!running) return;
      const r = area.getBoundingClientRect();
      const localX = clamp(e.clientX - r.left, petW / 2, W - petW / 2);
      targetX = localX;
      setDir(localX < r.width / 2 ? 'left' : 'right');
    });
    document.addEventListener('pointerup', resetDir);
    document.addEventListener('pointercancel', resetDir);
    document.addEventListener('pointerleave', resetDir);

    begin.addEventListener('click', () => {
      begin.closest('.mg-start').remove();
      running = true;
      last = performance.now();
      pet.vy = jumpV;
      sound('click');
      raf = requestAnimationFrame(frame);
      timer = setTimeout(end, game.duration);
      countdown = setInterval(() => {
        seconds -= 1;
        timeEl.textContent = Math.max(0, seconds);
      }, 1000);
    });

    addPlatform(W / 2 - 45, 0, 90);
    ensurePlatforms();
    render();
  }

  /* Your pet hops up the clouds. Tap the left or right side to jump that way. */
  function startSkyHop(game) {
    const body = minigameBody(game, 'sky-hop', `<div class="sky-world">
      <div class="sky-pet" id="skyPet">${characterArt(state.character, 'idle')}</div>
    </div>`);
    let raf = null;
    let timer = null;
    let countdown = null;
    let running = false;
    let ended = false;
    let last = 0;
    let cameraY = 0;
    let score = 0;
    let seconds = Math.ceil(game.duration / 1000);
    let stop = () => {};

    const modal = openModal(modalShell(game.name, 'Tap left or right — hop up the clouds and don\'t fall!', body), () => stop());
    const area = modal.querySelector('#mgArea');
    const world = modal.querySelector('.sky-world');
    const petEl = modal.querySelector('#skyPet');
    const scoreEl = modal.querySelector('#mgScore');
    const timeEl = modal.querySelector('#mgTime');
    const begin = modal.querySelector('#mgBegin');
    const W = area.clientWidth || 360;
    const H = area.clientHeight || 330;
    const petW = 58;
    const petH = 58;
    const platW = 96;
    const leftX = clamp(W * 0.27, 8, W - platW * 2 - 16);
    const rightX = clamp(W * 0.73, platW + 16, W - platW - 8);
    const gapY = 62;
    const hopDur = 260;
    const gravity = 1300;
    const pet = { x: W / 2, y: 0 };
    let cameraTarget = 0;
    let currentRow = 0;
    let topY = 0;
    let hopping = false;
    let hopAnim = null;
    let falling = false;
    let fallV = 0;
    const rows = [];

    function platformEl(x, y, w) {
      const el = document.createElement('div');
      el.className = 'sky-platform';
      el.style.width = `${w}px`;
      world.appendChild(el);
      return { x, y, w, el };
    }

    function addRow(y, left, right) {
      const row = { y, left: null, right: null };
      if (left) row.left = platformEl(leftX, y, platW);
      if (right) row.right = platformEl(rightX, y, platW);
      rows.push(row);
      topY = y;
      return row;
    }

    function ensureRows() {
      while (topY < pet.y + H * 1.8) {
        const both = rows.length < 4 || Math.random() < 0.35;
        const left = both || Math.random() < 0.5;
        const right = both || !left;
        addRow(topY + gapY, left, right);
      }
    }

    function render() {
      petEl.style.left = `${pet.x - petW / 2}px`;
      petEl.style.top = `${H - (pet.y - cameraY) - petH}px`;
      rows.forEach((row) => {
        [row.left, row.right].forEach((p) => {
          if (!p) return;
          p.el.style.left = `${p.x}px`;
          p.el.style.top = `${H - (p.y - cameraY)}px`;
        });
      });
    }

    let currentDir = 'idle';
    let dirTimer = null;
    function setDir(dir, holdMs = 0) {
      if (dirTimer) { clearTimeout(dirTimer); dirTimer = null; }
      if (dir !== currentDir) {
        currentDir = dir;
        petEl.innerHTML = characterArt(state.character, dir);
      }
      if (holdMs > 0) {
        dirTimer = setTimeout(() => { dirTimer = null; setDir('idle'); }, holdMs);
      }
    }

    function doHop(side) {
      if (!running || hopping || falling) return;
      const next = rows[currentRow + 1];
      if (!next) return;
      const target = side === 'left' ? next.left : next.right;
      const x = side === 'left' ? leftX + platW / 2 : rightX + platW / 2;
      setDir(side === 'left' ? 'left' : 'right', 320);
      hopping = true;
      hopAnim = {
        fromX: pet.x, toX: x, fromY: pet.y, toY: next.y,
        start: performance.now(), ok: !!target
      };
      sound(target ? 'pop' : 'error');
    }

    function keyHop(e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      doHop(e.key === 'ArrowLeft' ? 'left' : 'right');
    }

    function end() {
      if (ended) return;
      stop();
      finishMinigame(game, score);
    }

    stop = () => {
      running = false;
      ended = true;
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearInterval(countdown);
      if (dirTimer) clearTimeout(dirTimer);
      document.removeEventListener('keydown', keyHop);
      document.removeEventListener('keyup', keyRelease);
      document.removeEventListener('pointerup', pointerResetDir);
      document.removeEventListener('pointercancel', pointerResetDir);
      document.removeEventListener('pointerleave', pointerResetDir);
    };

    function keyRelease(e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      if (!hopping) setDir('idle');
    }

    function pointerResetDir() {
      if (!hopping) setDir('idle');
    }

    function frame(now) {
      if (!running) return;
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;

      if (hopping && hopAnim) {
        const t = clamp((now - hopAnim.start) / hopDur, 0, 1);
        const ease = t * t * (3 - 2 * t);
        pet.x = hopAnim.fromX + (hopAnim.toX - hopAnim.fromX) * ease;
        pet.y = hopAnim.fromY + (hopAnim.toY - hopAnim.fromY) * ease;
        if (t >= 1) {
          hopping = false;
          if (hopAnim.ok) {
            currentRow += 1;
            score += 1;
            scoreEl.textContent = score;
            sound('coin');
            ensureRows();
          } else {
            falling = true;
            fallV = 0;
          }
          hopAnim = null;
        }
      } else if (falling) {
        fallV -= gravity * dt;
        pet.y += fallV * dt;
      }

      cameraTarget = Math.max(0, pet.y - H * 0.34);
      cameraY += (cameraTarget - cameraY) * Math.min(1, dt * 10);
      ensureRows();
      while (rows.length > 5 && rows[0].y < cameraY - 100) {
        const row = rows.shift();
        currentRow = Math.max(0, currentRow - 1);
        [row.left, row.right].forEach((p) => { if (p) p.el.remove(); });
      }
      render();
      if (falling && pet.y < cameraY - 80) { end(); return; }
      raf = requestAnimationFrame(frame);
    }

    area.addEventListener('pointerdown', (e) => {
      const r = area.getBoundingClientRect();
      doHop(e.clientX - r.left < r.width / 2 ? 'left' : 'right');
    });
    document.addEventListener('keydown', keyHop);
    document.addEventListener('keyup', keyRelease);
    document.addEventListener('pointerup', pointerResetDir);
    document.addEventListener('pointercancel', pointerResetDir);
    document.addEventListener('pointerleave', pointerResetDir);

    begin.addEventListener('click', () => {
      begin.closest('.mg-start').remove();
      running = true;
      last = performance.now();
      sound('click');
      raf = requestAnimationFrame(frame);
      timer = setTimeout(end, game.duration);
      countdown = setInterval(() => {
        seconds -= 1;
        timeEl.textContent = Math.max(0, seconds);
      }, 1000);
    });

    platformEl(W / 2 - 65, 0, 130);
    rows.push({ y: 0, left: null, right: null });
    ensureRows();
    render();
  }

  /* Flappy-style: tap to flap through the gaps between cloud gates. */
  function startCloudPass(game) {
    const body = minigameBody(game, 'cloud-pass', `<div class="cloud-world">
      <div class="cloud-pet" id="cloudPet">${characterArt(state.character, 'right')}</div>
    </div>`);
    let raf = null;
    let timer = null;
    let countdown = null;
    let running = false;
    let ended = false;
    let last = 0;
    let score = 0;
    let seconds = Math.ceil(game.duration / 1000);
    let stop = () => {};

    const modal = openModal(modalShell(game.name, 'Tap the sky (or press space) to flap. Fly through the cloud gaps!', body), () => stop());
    const area = modal.querySelector('#mgArea');
    const world = modal.querySelector('.cloud-world');
    const petEl = modal.querySelector('#cloudPet');
    const scoreEl = modal.querySelector('#mgScore');
    const timeEl = modal.querySelector('#mgTime');
    const begin = modal.querySelector('#mgBegin');
    const W = area.clientWidth || 360;
    const H = area.clientHeight || 330;
    const petW = 54;
    const petH = 54;
    const gravity = 1150;
    const flapV = -390;
    const gateW = 58;
    const pet = { x: clamp(W * 0.26, 74, W * 0.4), y: H / 2, vy: 0 };
    const gates = [];
    let rightmost = W + 40;

    function spawnGate() {
      const gapH = clamp(164 - score * 3, 112, 164);
      const margin = gapH / 2 + 28;
      const gapC = rand(margin, H - margin);
      const gate = {
        x: rightmost, gapC, gapH, scored: false,
        topEl: document.createElement('div'), botEl: document.createElement('div')
      };
      gate.topEl.className = 'cloud-gate';
      gate.botEl.className = 'cloud-gate';
      gate.topEl.style.width = `${gateW}px`;
      gate.botEl.style.width = `${gateW}px`;
      world.appendChild(gate.topEl);
      world.appendChild(gate.botEl);
      gates.push(gate);
      rightmost += rand(210, 260);
    }

    function render() {
      petEl.style.left = `${pet.x - petW / 2}px`;
      petEl.style.top = `${pet.y - petH / 2}px`;
      petEl.style.transform = `rotate(${clamp(pet.vy / 16, -18, 55)}deg)`;
      gates.forEach((g) => {
        const gapTop = g.gapC - g.gapH / 2;
        const gapBottom = g.gapC + g.gapH / 2;
        g.topEl.style.left = `${g.x}px`;
        g.topEl.style.top = '0px';
        g.topEl.style.height = `${Math.max(0, gapTop)}px`;
        g.botEl.style.left = `${g.x}px`;
        g.botEl.style.top = `${gapBottom}px`;
        g.botEl.style.height = `${Math.max(0, H - gapBottom)}px`;
      });
    }

    function end() {
      if (ended) return;
      stop();
      finishMinigame(game, score);
    }

    stop = () => {
      running = false;
      ended = true;
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearInterval(countdown);
      document.removeEventListener('keydown', keyFlap);
    };

    function flap() {
      if (!running) return;
      pet.vy = flapV;
      sound('pop');
    }

    function keyFlap(e) {
      if (e.key !== ' ' && e.key !== 'Spacebar' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      flap();
    }

    function frame(now) {
      if (!running) return;
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;
      pet.vy += gravity * dt;
      pet.y += pet.vy * dt;
      if (pet.y < petH / 2) { pet.y = petH / 2; pet.vy = 0; }

      const speed = Math.min(235, 155 + score * 3);
      gates.forEach((g) => { g.x -= speed * dt; });
      rightmost -= speed * dt;
      if (rightmost < W + 120) spawnGate();

      let dead = false;
      for (const g of gates) {
        const gapTop = g.gapC - g.gapH / 2;
        const gapBottom = g.gapC + g.gapH / 2;
        const overlapX = pet.x + petW / 2 > g.x + 6 && pet.x - petW / 2 < g.x + gateW - 6;
        if (overlapX && (pet.y - petH / 2 < gapTop || pet.y + petH / 2 > gapBottom)) {
          dead = true;
          break;
        }
        if (!g.scored && g.x + gateW < pet.x - petW / 2) {
          g.scored = true;
          score += 1;
          scoreEl.textContent = score;
          sound('coin');
        }
      }

      while (gates.length && gates[0].x + gateW < -20) {
        const g = gates.shift();
        g.topEl.remove();
        g.botEl.remove();
      }

      render();
      if (dead || pet.y + petH / 2 > H) { end(); return; }
      raf = requestAnimationFrame(frame);
    }

    area.addEventListener('pointerdown', (e) => { e.preventDefault(); flap(); });
    document.addEventListener('keydown', keyFlap);

    begin.addEventListener('click', () => {
      begin.closest('.mg-start').remove();
      running = true;
      last = performance.now();
      pet.vy = flapV * 0.7;
      sound('click');
      raf = requestAnimationFrame(frame);
      timer = setTimeout(end, game.duration);
      countdown = setInterval(() => {
        seconds -= 1;
        timeEl.textContent = Math.max(0, seconds);
      }, 1000);
    });

    spawnGate();
    spawnGate();
    render();
  }

  /* Catch the falling snacks, dodge the bombs. Slide left and right. */
  function startFoodDrop(game) {
    const body = minigameBody(game, 'food-drop', `<div class="food-world">
      <div class="food-pet" id="foodPet"><span class="food-basket">🧺</span>${characterArt(state.character, 'idle')}</div>
    </div>`);
    let raf = null;
    let timer = null;
    let countdown = null;
    let running = false;
    let ended = false;
    let last = 0;
    let score = 0;
    let seconds = Math.ceil(game.duration / 1000);
    let stop = () => {};
    let spawnAcc = 0;
    let targetX = 0;
    const keys = { left: false, right: false };
    const items = [];
    const FOODS = ['🍎', '🍓', '🍰', '🍪', '🍞', '🍙', '🍣', '🍩', '🥕', '🍇'];

    const modal = openModal(modalShell(game.name, 'Slide left and right to catch snacks. Bombs cost points!', body), () => stop());
    const area = modal.querySelector('#mgArea');
    const world = modal.querySelector('.food-world');
    const petEl = modal.querySelector('#foodPet');
    const scoreEl = modal.querySelector('#mgScore');
    const timeEl = modal.querySelector('#mgTime');
    const begin = modal.querySelector('#mgBegin');
    const W = area.clientWidth || 360;
    const H = area.clientHeight || 330;
    const petW = 88;
    const pet = { x: W / 2 };
    targetX = W / 2;

    function spawnItem() {
      const bombChance = Math.min(0.28, 0.12 + score * 0.006);
      const isBomb = Math.random() < bombChance;
      const emoji = isBomb ? '💣' : FOODS[Math.floor(rand(0, FOODS.length))];
      const value = isBomb ? -2 : (emoji === '🍰' || emoji === '🍩' ? 2 : 1);
      const el = document.createElement('div');
      el.className = `food-item${isBomb ? ' bomb' : ''}`;
      el.textContent = emoji;
      world.appendChild(el);
      items.push({
        x: rand(26, W - 26), y: -30, vy: rand(110, 165) + Math.min(70, score * 2),
        el, value, bomb: isBomb
      });
    }

    function popText(x, y, text) {
      const el = document.createElement('span');
      el.className = 'mg-pop';
      el.textContent = text;
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      world.appendChild(el);
      setTimeout(() => el.remove(), 650);
    }

    function render() {
      petEl.style.left = `${pet.x - petW / 2}px`;
      items.forEach((it) => {
        it.el.style.left = `${it.x - 16}px`;
        it.el.style.top = `${it.y}px`;
      });
    }

    function end() {
      if (ended) return;
      stop();
      finishMinigame(game, Math.max(0, score));
    }

    stop = () => {
      running = false;
      ended = true;
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearInterval(countdown);
      document.removeEventListener('keydown', keyMove);
      document.removeEventListener('keyup', keyRelease);
    };

    function keyMove(e) {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
      else return;
      e.preventDefault();
    }

    function keyRelease(e) {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
      else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
    }

    function moveTo(clientX) {
      const r = area.getBoundingClientRect();
      targetX = clamp(clientX - r.left, petW / 2, W - petW / 2);
    }

    function frame(now) {
      if (!running) return;
      const dt = Math.min(0.032, (now - last) / 1000 || 0.016);
      last = now;

      if (keys.left) targetX -= 300 * dt;
      if (keys.right) targetX += 300 * dt;
      targetX = clamp(targetX, petW / 2, W - petW / 2);
      pet.x += (targetX - pet.x) * Math.min(1, dt * 14);

      spawnAcc += dt * 1000;
      const every = Math.max(340, 650 - score * 8);
      while (spawnAcc >= every) {
        spawnAcc -= every;
        spawnItem();
      }

      const catchTop = H - 104;
      for (let i = items.length - 1; i >= 0; i -= 1) {
        const it = items[i];
        it.y += it.vy * dt;
        const caught = it.y > catchTop && Math.abs(it.x - pet.x) < petW / 2 - 6;
        if (caught) {
          score = Math.max(0, score + it.value);
          scoreEl.textContent = score;
          popText(it.x, it.y, it.bomb ? '💥' : `+${it.value}`);
          if (it.bomb) { sound('error'); world.classList.remove('shake'); void world.offsetWidth; world.classList.add('shake'); }
          else sound('coin');
          it.el.remove();
          items.splice(i, 1);
        } else if (it.y > H + 30) {
          it.el.remove();
          items.splice(i, 1);
        }
      }

      render();
      raf = requestAnimationFrame(frame);
    }

    area.addEventListener('pointerdown', (e) => { e.preventDefault(); moveTo(e.clientX); });
    area.addEventListener('pointermove', (e) => { moveTo(e.clientX); });
    document.addEventListener('keydown', keyMove);
    document.addEventListener('keyup', keyRelease);

    begin.addEventListener('click', () => {
      begin.closest('.mg-start').remove();
      running = true;
      last = performance.now();
      sound('click');
      spawnItem();
      raf = requestAnimationFrame(frame);
      timer = setTimeout(end, game.duration);
      countdown = setInterval(() => {
        seconds -= 1;
        timeEl.textContent = Math.max(0, seconds);
      }, 1000);
    });

    render();
  }

  /* ------------------------- SHOP ------------------------- */

  function renderShopSheet(body) {
    const accCards = ACCESSORIES.map((a) => {
      const owned = state.ownedAccessories.includes(a.id);
      const equipped = state.equipped === a.id;
      return `<div class="shop-card">
        <div class="shop-art">${a.emoji}</div>
        <div class="shop-name">${a.name}</div>
        <div class="shop-desc">${a.desc}</div>
        ${owned
          ? `<button class="mini-btn ${equipped ? 'equipped' : 'green'}" data-acc="${a.id}">${equipped ? '✓ Wearing' : 'Wear it'}</button>`
          : `<span class="price-tag">🪙 ${a.price}</span><button class="mini-btn" data-buy-acc="${a.id}">Buy</button>`}
      </div>`;
    }).join('');

    const decorCards = DECOR.map((d) => {
      const owned = state.ownedDecor.includes(d.id);
      const active = state.activeDecor.includes(d.id);
      return `<div class="shop-card">
        <div class="shop-art">${d.emoji}</div>
        <div class="shop-name">${d.name}</div>
        <div class="shop-desc">${d.desc}</div>
        ${owned
          ? `<button class="mini-btn ${active ? 'green' : 'grey'}" data-decor="${d.id}">${active ? '✓ In room' : 'Place it'}</button>`
          : `<span class="price-tag">🪙 ${d.price}</span><button class="mini-btn" data-buy-decor="${d.id}">Buy</button>`}
      </div>`;
    }).join('');

    body.innerHTML = `<p class="section-note">You have <b>🪙 ${Math.floor(state.coins)}</b>. Buy cute things for your pet and their room!</p>
      <h3 class="subheading">👗 Accessories</h3><div class="grid-cards">${accCards}</div>
      <h3 class="subheading">🪴 Room decorations</h3><div class="grid-cards">${decorCards}</div>`;

    body.querySelectorAll('[data-buy-acc]').forEach((b) => b.addEventListener('click', () => {
      const item = ACCESSORIES.find((a) => a.id === b.dataset.buyAcc);
      if (!spend(item.price)) return;
      state.ownedAccessories.push(item.id);
      state.equipped = item.id;
      toast(`Bought ${item.name}! Your pet looks adorable!`);
      speak('Ooh, pretty! ♡', 2200);
      sound('level');
      saveState(); refreshAll(true); renderShopSheet(body);
    }));

    body.querySelectorAll('[data-acc]').forEach((b) => b.addEventListener('click', () => {
      state.equipped = state.equipped === b.dataset.acc ? null : b.dataset.acc;
      sound('pop');
      saveState(); refreshAll(true); renderShopSheet(body);
    }));

    body.querySelectorAll('[data-buy-decor]').forEach((b) => b.addEventListener('click', () => {
      const item = DECOR.find((d) => d.id === b.dataset.buyDecor);
      if (!spend(item.price)) return;
      state.ownedDecor.push(item.id);
      state.activeDecor.push(item.id);
      toast(`${item.name} is now in your room!`);
      sound('level');
      saveState(); refreshAll(); renderShopSheet(body);
    }));

    body.querySelectorAll('[data-decor]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.decor;
      if (state.activeDecor.includes(id)) {
        state.activeDecor = state.activeDecor.filter((x) => x !== id);
      } else {
        state.activeDecor.push(id);
      }
      sound('pop');
      saveState(); refreshAll(); renderShopSheet(body);
    }));
  }

  /* ------------------------- ROOM ------------------------- */

  function renderRoomSheet(body) {
    const decorRows = DECOR.filter((d) => state.ownedDecor.includes(d.id)).map((d) => {
      const active = state.activeDecor.includes(d.id);
      return `<div class="shop-card">
        <div class="shop-art">${d.emoji}</div><div class="shop-name">${d.name}</div>
        <button class="mini-btn ${active ? 'green' : 'grey'}" data-toggle-decor="${d.id}">${active ? '✓ In room' : 'Place it'}</button>
      </div>`;
    }).join('') || '<p class="section-note">No decorations yet — find some in the Shop! 🛍️</p>';

    const swatches = WALLPAPERS.map((w) => {
      const owned = state.ownedWallpapers.includes(w.id);
      const selected = state.wallpaper === w.id;
      return `<button class="swatch ${selected ? 'selected' : ''}" data-wall="${w.id}"
        style="background:${w.color}" title="${w.name}${owned ? '' : ` (🪙 ${w.price})`}">
        ${owned ? '' : '<span style="left:-8px;right:-8px">🔒 ' + w.price + '</span>'}
      </button>`;
    }).join('');

    body.innerHTML = `<p class="section-note">Make the room feel like home. Tap a decoration to place or remove it.</p>
      <h3 class="subheading">🪴 Your decorations</h3><div class="grid-cards">${decorRows}</div>
      <h3 class="subheading">🎨 Wallpaper</h3><div class="swatch-row">${swatches}</div>`;

    body.querySelectorAll('[data-toggle-decor]').forEach((b) => b.addEventListener('click', () => {
      const id = b.dataset.toggleDecor;
      state.activeDecor = state.activeDecor.includes(id)
        ? state.activeDecor.filter((x) => x !== id)
        : [...state.activeDecor, id];
      sound('pop'); saveState(); refreshAll(); renderRoomSheet(body);
    }));

    body.querySelectorAll('[data-wall]').forEach((b) => b.addEventListener('click', () => {
      const w = WALLPAPERS.find((x) => x.id === b.dataset.wall);
      if (!state.ownedWallpapers.includes(w.id)) {
        if (!spend(w.price)) return;
        state.ownedWallpapers.push(w.id);
        toast(`${w.name} wallpaper unlocked!`);
      }
      state.wallpaper = w.id;
      sound('pop'); saveState(); refreshAll(); renderRoomSheet(body);
    }));
  }

  /* ------------------------- PLAYER ACCOUNT ------------------------- */

  function openAccount() {
    if (account) { openProfile(); return; }
    authMode = 'login';
    const body = `<div class="auth-box">
      <div class="auth-tabs">
        <button class="mini-btn" id="authTabLogin">Sign in</button>
        <button class="mini-btn grey" id="authTabRegister">Create account</button>
      </div>
      <label class="auth-field">Username
        <input class="name-input" id="authUser" maxlength="32" autocomplete="username" placeholder="your name" />
      </label>
      <label class="auth-field">Password
        <input class="name-input" id="authPass" type="password" maxlength="72" autocomplete="current-password" placeholder="••••••" />
      </label>
      <button class="mini-btn green" id="authSubmit">Sign in</button>
      <p class="section-note" id="authNote">An account saves your pet and high scores online. You can still play without one.</p>
    </div>`;
    const modal = openModal(modalShell('👤 Player account', 'Keep your pet and best scores safe.', body));
    const note = modal.querySelector('#authNote');
    const submit = modal.querySelector('#authSubmit');
    const loginTab = modal.querySelector('#authTabLogin');
    const registerTab = modal.querySelector('#authTabRegister');

    const setMode = (mode) => {
      authMode = mode;
      submit.textContent = mode === 'login' ? 'Sign in' : 'Create account';
      loginTab.className = `mini-btn ${mode === 'login' ? '' : 'grey'}`;
      registerTab.className = `mini-btn ${mode === 'register' ? '' : 'grey'}`;
      note.textContent = mode === 'login'
        ? 'Welcome back! Your saved pet and scores will load.'
        : 'Choose a username and password. Your current pet becomes your saved pet.';
    };
    loginTab.addEventListener('click', () => setMode('login'));
    registerTab.addEventListener('click', () => setMode('register'));

    const doAuth = async () => {
      const username = modal.querySelector('#authUser').value.trim();
      const password = modal.querySelector('#authPass').value;
      if (!username || !password) { note.textContent = 'Please enter a username and password.'; return; }
      submit.disabled = true;
      note.textContent = 'Connecting...';
      try {
        const data = await api(`/api/auth/${authMode === 'login' ? 'login' : 'register'}`, {
          method: 'POST',
          body: JSON.stringify({ username, password })
        });
        localStorage.setItem(TOKEN_KEY, data.token);
        note.textContent = 'Account ready! Loading your pet...';
        await loadAccountProfile();
        closeModal(true);
        updateAccountUI();
        sound('level');
        toast(`👤 Signed in as ${account.username}`);
        if (state.character) showGameScreen(`Welcome back, ${esc(account.username)}! ♡`);
      } catch (e) {
        note.textContent = e.message || 'Could not connect to the server.';
        toast(e.message || 'Could not connect to the server.');
        sound('error');
      } finally {
        submit.disabled = false;
      }
    };
    submit.addEventListener('click', doAuth);
    modal.querySelector('#authPass').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') doAuth();
    });
  }

  function openProfile() {
    if (!account) { openAccount(); return; }
    const body = `<div class="profile-box">
      <div class="profile-head">
        <div class="profile-avatar">👤</div>
        <div><div class="profile-name">${esc(account.username)}</div>
        <div class="profile-sub">Player account · saved online</div></div>
      </div>
      <div class="profile-grid">
        <div><span>Pet</span><b>${esc(petName())}</b></div>
        <div><span>Level</span><b>${state.level}</b></div>
        <div><span>Coins</span><b>🪙 ${Math.floor(state.coins)}</b></div>
        <div><span>Character</span><b>${esc(state.character ? CHARACTERS[state.character].name : '—')}</b></div>
        <div><span>☁️ Sky Jump best</span><b>${state.bestStar}</b></div>
        <div><span>🌤️ Sky Hop best</span><b>${state.bestBalloon}</b></div>
        <div><span>🌥️ Cloud Pass best</span><b>${state.bestCloud}</b></div>
        <div><span>🍎 Food Drop best</span><b>${state.bestFood}</b></div>
        <div><span>Meals served</span><b>${state.feedCount}</b></div>
        <div><span>Games played</span><b>${state.playCount}</b></div>
      </div>
      <div class="modal-actions">
        <button class="mini-btn green" id="syncNow">Sync now</button>
        <button class="mini-btn grey" id="logoutBtn">Log out</button>
      </div>
    </div>`;
    const modal = openModal(modalShell('My profile', 'Your pet profile and high scores, stored in the database.', body));

    modal.querySelector('#syncNow').addEventListener('click', async () => {
      const btn = modal.querySelector('#syncNow');
      btn.disabled = true;
      try {
        const jobs = [api('/api/save', { method: 'PUT', body: JSON.stringify(profilePayload()) })];
        if (state.bestStar > 0) jobs.push(api('/api/highscores', { method: 'POST', body: JSON.stringify({ game_id: 'skyjump', score: state.bestStar }) }));
        if (state.bestBalloon > 0) jobs.push(api('/api/highscores', { method: 'POST', body: JSON.stringify({ game_id: 'skyhop', score: state.bestBalloon }) }));
        if (state.bestCloud > 0) jobs.push(api('/api/highscores', { method: 'POST', body: JSON.stringify({ game_id: 'cloudpass', score: state.bestCloud }) }));
        if (state.bestFood > 0) jobs.push(api('/api/highscores', { method: 'POST', body: JSON.stringify({ game_id: 'fooddrop', score: state.bestFood }) }));
        await Promise.all(jobs);
        toast('✅ Profile synced!');
        sound('coin');
        closeModal(true);
      } catch (e) {
        toast(e.message || 'Sync failed.');
        btn.disabled = false;
      }
    });

    modal.querySelector('#logoutBtn').addEventListener('click', async () => {
      try { await api('/api/auth/logout', { method: 'POST' }); } catch (e) { /* offline */ }
      localStorage.removeItem(TOKEN_KEY);
      account = null;
      updateAccountUI();
      closeModal(true);
      toast('Signed out. Your pet stays saved on this device.');
      sound('click');
      refreshGamesSheet();
    });
  }

  /* ------------------------- DAILY GIFT / SETTINGS ------------------------- */

  function todayString() {
    const d = new Date();
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
  }

  function claimDaily() {
    if (state.lastDaily === todayString()) { toast('Come back tomorrow for another gift!'); return; }
    state.lastDaily = todayString();
    const coins = rand(40, 80) | 0;
    state.coins += coins;
    addStat('happiness', 6);
    addXp(12);
    confetti();
    sound('coin');
    toast(`🎁 Daily gift: +${coins} coins!`);
    speak('A present! Thank you! ♡', 2600);
    saveState(); refreshAll();
  }

  function openSettings() {
    const body = `<div style="display:flex;flex-direction:column;gap:14px">
      <label style="font-weight:600;font-size:14px">Pet's name
        <input class="name-input" id="settingName" maxlength="18" value="${esc(petName())}" />
      </label>
      <button class="mini-btn green" id="saveName">Save Name</button>
      <button class="mini-btn grey" id="toggleSound">Sound: ${state.muted ? 'Off' : 'On'}</button>
      <button class="mini-btn grey" id="changeChar">Change Character</button>
      <button class="mini-btn grey" id="resetGame" style="background:#ffe0e6;color:#b85477">Reset Game</button>
    </div>`;
    const modal = openModal(modalShell('Settings', 'A few little things you can change.', body));

    modal.querySelector('#saveName').addEventListener('click', () => {
      const name = modal.querySelector('#settingName').value.trim().slice(0, 18);
      if (name) state.name = name;
      saveState(); refreshAll(); closeModal();
      toast('Name saved!');
    });
    modal.querySelector('#toggleSound').addEventListener('click', (e) => {
      state.muted = !state.muted;
      e.target.textContent = `Sound: ${state.muted ? 'Off' : 'On'}`;
      $('#soundBtn').textContent = state.muted ? '🔇' : '🔊';
      saveState();
      if (!state.muted) sound('pop');
    });
    modal.querySelector('#changeChar').addEventListener('click', () => {
      const warn = `<div style="text-align:center">
        <div style="font-size:52px">🐾</div>
        <h2 class="modal-title">Pick a new friend?</h2>
        <p class="modal-sub">Choosing a different character starts a fresh save. Your current pet's coins and items will be replaced.</p>
        <div class="modal-actions">
          <button class="mini-btn grey" data-close-modal>Keep my pet</button>
          <button class="mini-btn" id="confirmChar">Continue</button>
        </div></div>`;
      openModal(warn);
      $('#confirmChar').addEventListener('click', () => {
        saveState();
        closeModal(true);
        showSelectScreen();
      });
    });
    modal.querySelector('#resetGame').addEventListener('click', () => {
      const confirmHtml = `<div style="text-align:center">
        <div style="font-size:52px">⚠️</div>
        <h2 class="modal-title">Reset everything?</h2>
        <p class="modal-sub">All coins, items and progress will be lost.</p>
        <div class="modal-actions">
          <button class="mini-btn grey" data-close-modal>Cancel</button>
          <button class="mini-btn" id="confirmReset">Yes, reset</button>
        </div></div>`;
      openModal(confirmHtml);
      $('#confirmReset').addEventListener('click', async () => {
        localStorage.removeItem(SAVE_KEY);
        state = freshState();
        selectedChar = null;
        if (account) {
          try { await api('/api/save', { method: 'DELETE' }); } catch (e) { /* server offline */ }
        }
        closeModal(true);
        showSelectScreen();
        toast('Game has been reset.');
      });
    });
  }

  function rename() {
    const body = `<input class="name-input" id="renameInput" maxlength="18" value="${esc(petName())}" />
      <div class="modal-actions"><button class="mini-btn" id="renameSave">Save</button></div>`;
    const modal = openModal(modalShell('A new name', 'What should we call your pet?', body));
    const input = modal.querySelector('#renameInput');
    input.focus(); input.select();
    const doSave = () => {
      const name = input.value.trim().slice(0, 18);
      if (name) state.name = name;
      saveState(); refreshAll(); closeModal(); sound('pop');
    };
    modal.querySelector('#renameSave').addEventListener('click', doSave);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSave(); });
  }

  /* ------------------------- TIMER ------------------------- */

  function decay() {
    const s = state.stats;
    if (state.sleeping) {
      addStat('energy', 4);
      addStat('fullness', -0.35);
      addStat('happiness', -0.2);
      addStat('cleanliness', -0.25);
    } else {
      addStat('fullness', -1.5);
      addStat('happiness', -1.1);
      addStat('cleanliness', -0.85);
      addStat('energy', -0.9);
    }
    renderStats();
    renderPet();
  }

  function tick() {
    if (!$('#gameScreen').classList.contains('active')) { state.lastTick = Date.now(); return; }
    const now = Date.now();
    const delta = clamp((now - state.lastTick) / 1000, 0, 60 * 60);
    state.lastTick = now;
    decayAccum += delta;
    let didDecay = false;
    while (decayAccum >= DECAY_STEP) {
      decayAccum -= DECAY_STEP;
      decay();
      didDecay = true;
    }
    if (didDecay) saveState();
  }

  /* ------------------------- EVENTS ------------------------- */

  function bindEvents() {
    $('#startBtn').addEventListener('click', startGame);

    $$('.action-btn').forEach((b) => b.addEventListener('click', () => {
      const a = b.dataset.action;
      if (a === 'feed') openFeed();
      if (a === 'play') openSheet('games');
      if (a === 'visit') openVisits();
      if (a === 'wash') openWash();
      if (a === 'sleep') toggleSleep();
      if (a === 'shop') openSheet('shop');
    }));

    $$('.nav-btn').forEach((b) => b.addEventListener('click', () => openSheet(b.dataset.tab)));
    $('#sheetClose').addEventListener('click', () => { closeSheet(); updateNav(); currentTab = 'care'; updateNav(); sound('click'); });
    $('#sheetBackdrop').addEventListener('click', () => { closeSheet(); currentTab = 'care'; updateNav(); });

    $('#pet').addEventListener('click', patPet);
    $('#pet').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); patPet(); } });
    $('#renameBtn').addEventListener('click', rename);
    $('#dailyBtn').addEventListener('click', claimDaily);
    $('#settingsBtn').addEventListener('click', openSettings);
    $('#accountBtn').addEventListener('click', openAccount);
    const accSel = $('#accountBtnSelect');
    if (accSel) accSel.addEventListener('click', openAccount);
    $('#soundBtn').addEventListener('click', () => {
      state.muted = !state.muted;
      $('#soundBtn').textContent = state.muted ? '🔇' : '🔊';
      saveState();
      if (!state.muted) sound('pop');
    });
    $('#musicBtn').addEventListener('click', toggleMusic);
    document.addEventListener('pointerdown', startMusic);
    document.addEventListener('keydown', startMusic);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if ($('#modalLayer').innerHTML) closeModal();
        else if ($('#sheet').classList.contains('show')) { closeSheet(); currentTab = 'care'; updateNav(); }
      }
    });

    document.addEventListener('visibilitychange', () => { if (document.hidden) saveState(); });
    window.addEventListener('pagehide', saveState);
    setInterval(tick, 1000);
  }

  /* ------------------------- BOOT ------------------------- */

  async function boot() {
    bindEvents();
    $('#soundBtn').textContent = state.muted ? '🔇' : '🔊';
    syncMusic();
    updateAccountUI();
    renderSelectCards();

    const token = localStorage.getItem(TOKEN_KEY);
    if (token) {
      try {
        await loadAccountProfile();
        updateAccountUI();
        if (state.character) {
          selectedChar = state.character;
          showGameScreen(`Hi again, ${petName()}! ♡`);
          return;
        }
      } catch (e) {
        if (e.status === 401) {
          localStorage.removeItem(TOKEN_KEY);
          account = null;
          updateAccountUI();
        }
      }
    }

    if (state.character) {
      selectedChar = state.character;
      showGameScreen(`Hi again, ${petName()}! ♡`);
    } else {
      renderSelectCards();
    }
  }

  boot();
})();
