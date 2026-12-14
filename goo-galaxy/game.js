// Goo Galaxy — a color-sort puzzle for YouTube Playables.
// Tap a pod to pick up the top goo, tap another pod to pour it.
// Goo can only go on the same color or into an empty pod. One color per pod wins.
// (In the code a pod is called a "jar" and a goo blob a "jelly".)
(() => {
  'use strict';

  // ---------- Settings you can tweak ----------
  // (Jar size, empty jars and difficulty curve are in puzzle.js)
  const CAP = Puzzle.CAP;
  const FREE_UNDOS = 5;          // undos per level before a rewarded ad
  const INTERSTITIAL_EVERY = 2;  // show an interstitial after every N completed levels
  const SAVE_VERSION = 1;

  const GAME_NAME = 'Goo Galaxy';

  // Theme. One color per goo type; needs at least Puzzle.MAX_COLORS entries.
  const COLORS = ['#ff3cac', '#ffd60a', '#1e90ff', '#00f5d4', '#b15cff',
                  '#ff7b00', '#7cff6b', '#ff3b3b', '#c0c8d8', '#a0522d'];
  const THEME = {
    skyInner: '#1a1f5c', skyOuter: '#02030a',
    accent: '#00f5d4',        // selection, hints, finished pods
    gold: '#ffd60a',          // titles
    panel: '#141a4a',
    rewardButton: 'rgba(177,92,255,0.45)',
    nextButton: '#b15cff',
  };

  // Fixed star field (same every time), drawn behind the pods.
  const STARS = Array.from({ length: 90 }, (_, i) => {
    const r = (n) => ((Math.sin(i * 12.9898 + n * 78.233) * 43758.5453) % 1 + 1) % 1;
    return { x: r(1), y: r(2), s: 0.6 + r(3) * 1.6, p: r(4) * Math.PI * 2 };
  });

  // ---------- Text (English + Hindi) ----------
  const STRINGS = {
    en: {
      level: 'Level', undo: 'Undo', restart: 'Restart', addJar: '+ Pod',
      complete: 'Level complete!', next: 'Next', loading: 'Loading…',
      hint: 'Tap a pod, then tap where to pour. One color per pod!',
      noMoves: 'No moves left. Try Undo or + Pod', jarUsed: 'Extra pod already used',
      adFailed: 'No ad available right now', moves: 'Moves',
    },
    hi: {
      level: 'लेवल', undo: 'वापस', restart: 'फिर से', addJar: '+ पॉड',
      complete: 'लेवल पूरा!', next: 'आगे', loading: 'लोड हो रहा है…',
      hint: 'पॉड पर टैप करो, फिर जहाँ डालना है वहाँ। हर पॉड में एक रंग!',
      noMoves: 'कोई चाल नहीं बची। वापस या + पॉड आज़माओ', jarUsed: 'अतिरिक्त पॉड इस्तेमाल हो चुका',
      adFailed: 'अभी कोई ऐड उपलब्ध नहीं', moves: 'चालें',
    },
  };
  let T = STRINGS.en;

  // ---------- Canvas ----------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (S.jars.length) S.layout = computeLayout();
  }

  // ---------- Game state ----------
  const S = {
    level: 1, best: 0,
    jars: [], history: [], sel: -1,
    undos: FREE_UNDOS, extraJarUsed: false, moves: 0,
    won: false, paused: false, ready: false, adShowing: false,
    time: 0, anims: [], particles: [],
    toast: '', toastUntil: 0,
    layout: null, buttons: [],
  };

  // ---------- Puzzle rules live in puzzle.js ----------
  const { topRun, canMove, applyMove, isUniformFull, isSolved, hasUsefulMove, generateLevel } = Puzzle;
  const top = (j) => j[j.length - 1];

  function startLevel() {
    S.jars = generateLevel(S.level);
    S.history = [];
    S.sel = -1;
    S.undos = FREE_UNDOS;
    S.extraJarUsed = false;
    S.moves = 0;
    S.won = false;
    S.anims = [];
    S.particles = [];
    S.layout = computeLayout();
  }

  // ---------- Saving (YouTube cloud save only) ----------
  async function loadProgress() {
    const raw = await YT.loadData();
    if (!raw) return;
    try {
      const d = JSON.parse(raw);
      // Accept saves from any older version without crashing.
      if (Number.isInteger(d.level) && d.level >= 1) S.level = d.level;
      if (Number.isInteger(d.best) && d.best >= 0) S.best = d.best;
    } catch (e) {
      YT.logError('bad save data');
    }
  }

  function saveProgress() {
    YT.saveData(JSON.stringify({ v: SAVE_VERSION, level: S.level, best: S.best }));
  }

  // ---------- Sound (generated, no audio files) ----------
  const Sound = {
    ctx: null,
    enabled: true,
    unlock() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      this.sync();
    },
    sync() {
      if (!this.ctx) return;
      if (this.enabled && !S.paused) this.ctx.resume().catch(() => {});
      else this.ctx.suspend().catch(() => {});
    },
    tone(freq, dur, type = 'sine', vol = 0.15, delay = 0) {
      if (!this.enabled || S.paused || !this.ctx) return;
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    },
    pick() { this.tone(700, 0.08, 'triangle', 0.12); },
    drop() { this.tone(360, 0.12, 'sine', 0.18); },
    nope() { this.tone(150, 0.15, 'square', 0.06); },
    jarDone() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.18, 'triangle', 0.1, i * 0.06)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.12, i * 0.1)); },
  };

  // ---------- Layout ----------
  function computeLayout() {
    const n = S.jars.length;
    const landscape = W > H * 1.2;
    const areaTop = H * 0.17;
    const areaBottom = H - 104;
    const availH = areaBottom - areaTop;
    const availW = W * 0.94;

    let rows = landscape ? (n <= 8 ? 1 : 2) : (n <= 5 ? 1 : n <= 12 ? 2 : 3);
    const perRow = Math.ceil(n / rows);

    let jarW = Math.min(78, (availW / perRow) * 0.7);
    let r = jarW * 0.4;
    let jarH = CAP * r * 2 + r * 0.9;
    const need = rows * jarH + rows * r * 3;
    if (need > availH) {
      const k = availH / need;
      jarW *= k; r *= k; jarH *= k;
    }
    const rowGap = r * 3;
    const totalH = rows * jarH + (rows - 1) * rowGap;
    let y = areaTop + (availH - totalH) / 2 + r * 1.2;

    const jars = [];
    let idx = 0;
    for (let row = 0; row < rows; row++) {
      const cnt = Math.min(perRow, n - idx);
      const gap = Math.min(jarW * 0.65, (availW - cnt * jarW) / (cnt + 1));
      const rowW = cnt * jarW + (cnt - 1) * gap;
      let x = (W - rowW) / 2;
      for (let i = 0; i < cnt; i++) {
        jars.push({ x, y, w: jarW, h: jarH });
        x += jarW + gap;
        idx++;
      }
      y += jarH + rowGap;
    }
    return { jars, r };
  }

  function slotPos(jarIndex, slot) {
    const j = S.layout.jars[jarIndex];
    const r = S.layout.r;
    return { x: j.x + j.w / 2, y: j.y + j.h - r * 0.45 - r - slot * r * 2 };
  }

  function liftedPos(jarIndex) {
    const j = S.layout.jars[jarIndex];
    return { x: j.x + j.w / 2, y: j.y - S.layout.r * 1.3 };
  }

  // ---------- Input ----------
  function toast(msg) {
    S.toast = msg;
    S.toastUntil = S.time + 2.2;
  }

  function onPointer(e) {
    Sound.unlock();
    if (!S.ready || S.paused || S.adShowing) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    for (const b of S.buttons) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        if (!b.disabled) b.action();
        return;
      }
    }
    // A tap while jellies are still flying finishes the animation at once,
    // so fast players never lose a tap.
    if (S.anims.length) { S.anims = []; afterAnimations(); }
    if (S.won) return;

    const r = S.layout.r;
    const hit = S.layout.jars.findIndex((j) =>
      x >= j.x - r * 0.4 && x <= j.x + j.w + r * 0.4 && y >= j.y - r * 2.5 && y <= j.y + j.h + r * 0.4);
    if (hit < 0) { S.sel = -1; return; }
    tapJar(hit);
  }

  function tapJar(i) {
    if (S.sel < 0) {
      if (S.jars[i].length === 0 || isUniformFull(S.jars[i])) { Sound.nope(); return; }
      S.sel = i;
      Sound.pick();
      return;
    }
    if (S.sel === i) { S.sel = -1; return; }
    if (!canMove(S.jars, S.sel, i)) {
      Sound.nope();
      // Switch selection if the tapped jar has jellies.
      S.sel = S.jars[i].length && !isUniformFull(S.jars[i]) ? i : -1;
      return;
    }
    makeMove(S.sel, i);
  }

  function makeMove(a, b) {
    S.history.push(S.jars.map((j) => j.slice()));
    const from = liftedPos(a);
    const startSlot = S.jars[b].length;
    const color = top(S.jars[a]);
    const n = applyMove(S.jars, a, b);
    for (let k = 0; k < n; k++) {
      const to = slotPos(b, startSlot + k);
      S.anims.push({ jar: b, slot: startSlot + k, color, from, to, start: S.time + k * 0.05, dur: 0.22 });
    }
    S.sel = -1;
    S.moves++;
    Sound.drop();
    if (isUniformFull(S.jars[b])) setTimeout(() => Sound.jarDone(), 200);
  }

  function afterAnimations() {
    if (isSolved(S.jars)) {
      S.won = true;
      S.best = Math.max(S.best, S.level);
      S.level += 1;
      saveProgress();
      YT.sendScore(S.best);
      Sound.win();
      burst();
    } else if (!hasUsefulMove(S.jars)) {
      toast(T.noMoves);
    }
  }

  // ---------- Buttons ----------
  async function onUndo() {
    if (!S.history.length) return;
    S.anims = [];
    if (S.undos <= 0) {
      const ok = await withAd(() => YT.showRewarded('undo-plus-5'));
      if (ok) S.undos += FREE_UNDOS; else toast(T.adFailed);
      return;
    }
    S.jars = S.history.pop();
    S.undos--;
    S.sel = -1;
  }

  function onRestart() {
    S.level = S.won ? S.level - 1 : S.level;
    startLevel();
  }

  async function onAddJar() {
    if (S.extraJarUsed) { toast(T.jarUsed); return; }
    const ok = await withAd(() => YT.showRewarded('extra-pod'));
    if (!ok) { toast(T.adFailed); return; }
    S.extraJarUsed = true;
    S.jars.push([]);
    S.history = S.history.map((h) => { h.push([]); return h; });
    S.layout = computeLayout();
  }

  async function onNext() {
    const completed = S.level - 1;
    if (completed >= INTERSTITIAL_EVERY && completed % INTERSTITIAL_EVERY === 0) {
      await withAd(() => YT.showInterstitial());
    }
    startLevel();
  }

  async function withAd(fn) {
    S.adShowing = true;
    Sound.ctx && Sound.ctx.suspend().catch(() => {});
    try { return await fn(); }
    finally { S.adShowing = false; Sound.sync(); }
  }

  // ---------- Effects ----------
  function burst() {
    for (let i = 0; i < 90; i++) {
      S.particles.push({
        x: W / 2, y: H * 0.45,
        vx: (Math.random() - 0.5) * 520, vy: -Math.random() * 520 - 120,
        c: COLORS[i % COLORS.length], life: 1.6 + Math.random(), s: 4 + Math.random() * 5,
      });
    }
  }

  // ---------- Drawing ----------
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawBackground() {
    const g = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.8);
    g.addColorStop(0, THEME.skyInner);
    g.addColorStop(1, THEME.skyOuter);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff';
    for (const st of STARS) {
      ctx.globalAlpha = 0.35 + 0.45 * Math.sin(S.time * 1.5 + st.p) ** 2;
      ctx.beginPath();
      ctx.arc(st.x * W, st.y * H, st.s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function isLight(hex) {
    const n = parseInt(hex.slice(1), 16);
    return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 170;
  }

  // Small symbol on each color so color-blind players can still play.
  function drawGlyph(c, x, y, r) {
    const s = r * 0.32;
    const ink = isLight(COLORS[c]) ? 'rgba(10,12,40,0.75)' : 'rgba(255,255,255,0.85)';
    ctx.save();
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    ctx.lineWidth = Math.max(1.5, r * 0.11);
    ctx.lineCap = 'round';
    ctx.beginPath();
    switch (c) {
      case 0: ctx.arc(x, y, s * 0.7, 0, Math.PI * 2); ctx.fill(); break;
      case 1: ctx.moveTo(x, y - s); ctx.lineTo(x + s, y + s * 0.8); ctx.lineTo(x - s, y + s * 0.8); ctx.closePath(); ctx.fill(); break;
      case 2: ctx.rect(x - s * 0.8, y - s * 0.8, s * 1.6, s * 1.6); ctx.fill(); break;
      case 3: ctx.moveTo(x, y - s); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.lineTo(x - s, y); ctx.closePath(); ctx.fill(); break;
      case 4: ctx.arc(x, y, s * 0.8, 0, Math.PI * 2); ctx.stroke(); break;
      case 5: ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.moveTo(x, y - s); ctx.lineTo(x, y + s); ctx.stroke(); break;
      case 6: ctx.moveTo(x - s * 0.8, y - s * 0.8); ctx.lineTo(x + s * 0.8, y + s * 0.8); ctx.moveTo(x + s * 0.8, y - s * 0.8); ctx.lineTo(x - s * 0.8, y + s * 0.8); ctx.stroke(); break;
      case 7: ctx.arc(x - s * 0.5, y, s * 0.4, 0, Math.PI * 2); ctx.arc(x + s * 0.5, y, s * 0.4, 0, Math.PI * 2); ctx.fill(); break;
      case 8: ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.stroke(); break;
      default: ctx.moveTo(x - s, y + s * 0.6); ctx.lineTo(x, y - s * 0.6); ctx.lineTo(x + s, y + s * 0.6); ctx.stroke(); break;
    }
    ctx.restore();
  }

  function drawJelly(c, x, y, r, wobble = 0) {
    const rx = r * (1 + wobble * 0.08);
    const ry = r * (1 - wobble * 0.08);
    const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.1);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.25, COLORS[c]);
    g.addColorStop(1, shade(COLORS[c], -0.35));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, y, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    drawGlyph(c, x, y + r * 0.08, r);
  }

  function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const f = (v) => Math.max(0, Math.min(255, Math.round(v + v * amt)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }

  function drawJars() {
    const r = S.layout.r;
    const hidden = new Set(S.anims.map((a) => `${a.jar}:${a.slot}`));
    S.layout.jars.forEach((j, i) => {
      const done = isUniformFull(S.jars[i]);
      // glass pod, glowing when selected or finished
      const glow = i === S.sel || done;
      roundRect(j.x, j.y, j.w, j.h, j.w * 0.48);
      ctx.fillStyle = done ? 'rgba(0,245,212,0.14)' : 'rgba(140,170,255,0.10)';
      ctx.fill();
      ctx.save();
      if (glow) { ctx.shadowColor = THEME.accent; ctx.shadowBlur = r * 0.9; }
      ctx.lineWidth = Math.max(2, r * 0.12);
      ctx.strokeStyle = glow ? THEME.accent : 'rgba(170,190,255,0.55)';
      ctx.stroke();
      ctx.restore();
      // shine on the glass
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      roundRect(j.x + j.w * 0.14, j.y + j.h * 0.08, j.w * 0.12, j.h * 0.55, j.w * 0.06);
      ctx.fill();

      const jar = S.jars[i];
      const liftCount = i === S.sel ? topRun(jar) : 0;
      jar.forEach((c, k) => {
        if (hidden.has(`${i}:${k}`)) return;
        let p = slotPos(i, k);
        if (k >= jar.length - liftCount) {
          const l = liftedPos(i);
          p = { x: l.x, y: l.y - (k - (jar.length - liftCount)) * r * 0.5 + Math.sin(S.time * 6) * r * 0.08 };
        }
        drawJelly(c, p.x, p.y, r);
      });
    });
  }

  function drawAnims() {
    const r = S.layout.r;
    for (const a of S.anims) {
      const t = Math.max(0, Math.min(1, (S.time - a.start) / a.dur));
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const x = a.from.x + (a.to.x - a.from.x) * e;
      const y = a.from.y + (a.to.y - a.from.y) * e - Math.sin(Math.PI * t) * r * 2;
      drawJelly(a.color, x, y, r, Math.sin(Math.PI * t));
    }
  }

  function drawText(text, x, y, size, color = '#fff', weight = 700, align = 'center') {
    ctx.font = `${weight} ${size}px system-ui, "Noto Sans Devanagari", sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  function addButton(label, x, y, w, h, action, opts = {}) {
    S.buttons.push({ x, y, w, h, action, disabled: !!opts.disabled });
    roundRect(x, y, w, h, h * 0.35);
    ctx.fillStyle = opts.disabled ? 'rgba(255,255,255,0.08)' : (opts.color || 'rgba(255,255,255,0.16)');
    ctx.fill();
    drawText(label, x + w / 2, y + h / 2, Math.min(18, h * 0.38), opts.disabled ? 'rgba(255,255,255,0.35)' : '#fff');
  }

  function drawHud() {
    const titleSize = Math.min(34, W * 0.08);
    drawText(`${T.level} ${S.won ? S.level - 1 : S.level}`, W / 2, H * 0.06, titleSize);
    drawText(`${T.moves}: ${S.moves}`, W / 2, H * 0.06 + titleSize * 0.95, Math.min(15, W * 0.04), 'rgba(255,255,255,0.6)', 500);
    if (S.level <= 2 && !S.won) {
      drawText(T.hint, W / 2, H * 0.135, Math.min(14, W * 0.036), THEME.accent, 500);
    }

    if (S.won) return;
    const bw = Math.min(118, (W - 48) / 3), bh = 50, gap = 12;
    const total = bw * 3 + gap * 2;
    const x0 = (W - total) / 2, y = H - bh - 28;
    const undoLabel = S.undos > 0 ? `↶ ${T.undo} (${S.undos})` : `▶ ${T.undo} +${FREE_UNDOS}`;
    addButton(undoLabel, x0, y, bw, bh, onUndo, { disabled: !S.history.length });
    addButton(`⟳ ${T.restart}`, x0 + bw + gap, y, bw, bh, onRestart);
    addButton(`▶ ${T.addJar}`, x0 + (bw + gap) * 2, y, bw, bh, onAddJar,
      { disabled: S.extraJarUsed, color: THEME.rewardButton });
  }

  function drawWin() {
    if (!S.won) return;
    ctx.fillStyle = 'rgba(2,3,10,0.6)';
    ctx.fillRect(0, 0, W, H);
    const pw = Math.min(320, W * 0.85), ph = 200;
    const px = (W - pw) / 2, py = H * 0.38 - ph / 2;
    roundRect(px, py, pw, ph, 24);
    ctx.fillStyle = THEME.panel;
    ctx.fill();
    ctx.save();
    ctx.shadowColor = THEME.accent;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = THEME.accent;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
    drawText(T.complete, W / 2, py + 60, Math.min(30, pw * 0.1), THEME.gold);
    addButton(`${T.next} ▶`, W / 2 - 80, py + 115, 160, 56, onNext, { color: THEME.nextButton });
  }

  function drawParticles(dt) {
    S.particles = S.particles.filter((p) => (p.life -= dt) > 0);
    for (const p of S.particles) {
      p.vy += 700 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.globalAlpha = Math.min(1, p.life);
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y, p.s, p.s);
    }
    ctx.globalAlpha = 1;
  }

  function drawToast() {
    if (S.time > S.toastUntil) return;
    const a = Math.min(1, (S.toastUntil - S.time) * 2);
    ctx.globalAlpha = a;
    const w = Math.min(W * 0.9, 380), h = 40, x = (W - w) / 2, y = H - 140;
    roundRect(x, y, w, h, 20);
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fill();
    drawText(S.toast, W / 2, y + h / 2, Math.min(15, W * 0.038), '#fff', 500);
    ctx.globalAlpha = 1;
  }

  function drawLoading() {
    drawBackground();
    drawText(GAME_NAME, W / 2, H * 0.42, Math.min(44, W * 0.11), THEME.gold);
    drawText(T.loading, W / 2, H * 0.52, 18, 'rgba(255,255,255,0.75)', 500);
  }

  // ---------- Main loop ----------
  let raf = 0;
  let last = 0;

  function frame(now) {
    raf = 0;
    if (S.paused) return;
    const dt = Math.min(0.05, (now - (last || now)) / 1000);
    last = now;
    S.time += dt;

    if (S.anims.length) {
      S.anims = S.anims.filter((a) => S.time < a.start + a.dur);
      if (!S.anims.length) afterAnimations();
    }

    S.buttons = [];
    drawBackground();
    drawHud();
    drawJars();
    drawAnims();
    drawToast();
    drawWin();
    drawParticles(dt);

    raf = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (!raf && !S.paused) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  // ---------- Boot ----------
  async function boot() {
    resize();
    drawLoading();
    YT.firstFrameReady();

    // Local testing only (ignored on YouTube): index.html?level=22&lang=hi
    const params = YT.inEnv ? new URLSearchParams() : new URLSearchParams(location.search);
    const lang = (params.get('lang') || await YT.getLanguage()).toLowerCase();
    T = lang.startsWith('hi') ? STRINGS.hi : STRINGS.en;
    document.documentElement.lang = lang.startsWith('hi') ? 'hi' : 'en';
    drawLoading();

    // MUST finish loadData before any saveData call.
    await loadProgress();
    const testLevel = parseInt(params.get('level'), 10);
    if (testLevel >= 1) S.level = testLevel;

    Sound.enabled = YT.isAudioEnabled();
    YT.onAudioEnabledChange((on) => { Sound.enabled = on; Sound.sync(); });
    YT.onPause(() => {
      S.paused = true;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      Sound.sync();
      if (S.ready) saveProgress();
    });
    YT.onResume(() => {
      S.paused = false;
      Sound.sync();
      startLoop();
    });

    window.addEventListener('resize', resize);
    canvas.addEventListener('pointerdown', onPointer);

    startLevel();
    S.ready = true;
    startLoop();
    YT.gameReady();
  }

  boot().catch((e) => YT.logError(String(e)));
})();
