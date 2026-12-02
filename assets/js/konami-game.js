/**
 * PACKET INVADERS - Easter Egg Arcade (Code Konami + Touches tactiles)
 * Emplacement : assets/js/konami-game.js
 * Déclenchement : ↑ ↑ ↓ ↓ ← → ← → B A (n'importe où sur la page)
 * Test rapide en console F12 : openPacketInvaders()
 */

(function () {
  'use strict';

  if (window.__packetInvadersLoaded) return;
  window.__packetInvadersLoaded = true;

  console.log(
    '%c[FIREWALL] Système en veille... Essaye le code Konami (↑ ↑ ↓ ↓ ← → ← → B A) !',
    'color: #ff4d4f; font-family: monospace; font-weight: bold;'
  );

  // --- DÉTECTION DU CODE KONAMI ---
  const KONAMI = [
    'arrowup', 'arrowup', 'arrowdown', 'arrowdown',
    'arrowleft', 'arrowright', 'arrowleft', 'arrowright',
    'b', 'a'
  ];
  let konamiIndex = 0;

  window.addEventListener('keydown', (e) => {
    if (isOpen) return;
    const key = e.key.toLowerCase();
    if (key === KONAMI[konamiIndex]) {
      konamiIndex++;
      if (konamiIndex === KONAMI.length) {
        konamiIndex = 0;
        openGame();
      }
    } else {
      konamiIndex = key === KONAMI[0] ? 1 : 0;
    }
  });

  // --- AUDIO RÉTRO 8-BIT (WEB AUDIO API) ---
  let audioCtx = null;
  let muted = false;

  function ensureAudio() {
    if (muted) return null;
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function playTone(freq, duration, type = 'square', volume = 0.08, slideTo = null) {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  const SFX = {
    unlock: () => {
      [523, 659, 784, 1046].forEach((f, i) =>
        setTimeout(() => playTone(f, 0.09, 'square', 0.07), i * 65)
      );
    },
    shoot: () => playTone(760, 0.07, 'square', 0.05, 280),
    enemyHit: () => playTone(260, 0.11, 'sawtooth', 0.07, 70),
    falsePositive: () => {
      playTone(190, 0.14, 'sawtooth', 0.1, 90);
      setTimeout(() => playTone(130, 0.18, 'sawtooth', 0.1, 70), 90);
    },
    legitPass: () => playTone(880, 0.08, 'sine', 0.05, 1180),
    playerHit: () => playTone(160, 0.35, 'sawtooth', 0.12, 40),
    waveClear: () => {
      [440, 554, 659, 880].forEach((f, i) =>
        setTimeout(() => playTone(f, 0.12, 'triangle', 0.09), i * 85)
      );
    },
    gameOver: () => {
      [330, 294, 247, 196].forEach((f, i) =>
        setTimeout(() => playTone(f, 0.2, 'sawtooth', 0.08), i * 140)
      );
    }
  };

  // --- VARIABLES GLOBALES DU JEU ---
  const W = 720;
  const H = 500;
  const STORAGE_KEY = 'packet_invaders_highscore';

  let isOpen = false;
  let modalEl = null;
  let canvas = null;
  let ctx = null;
  let rafId = null;
  let lastTime = 0;
  let accumulator = 0;
  const FIXED_STEP = 1000 / 60; // Vitesse verrouillée à 60 FPS même sur écran 120/144/240 Hz

  let state = 'start'; // 'start' | 'playing' | 'gameover'
  let score = 0;
  let highScore = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
  let lives = 3;
  let wave = 1;
  let frameCount = 0;
  let screenShake = 0;

  const keys = {};

  const player = {
    x: W / 2 - 26,
    y: H - 44,
    w: 52,
    h: 18,
    speed: 5.5,
    cooldown: 0,
    invuln: 0
  };

  let bullets = [];
  let enemyBullets = [];
  let enemies = [];
  let enemyDir = 1;
  let enemyBaseSpeed = 0.7;
  let shields = [];
  let legitPackets = [];
  let particles = [];
  let floatTexts = [];

  const ENEMY_TYPES = {
    ransom: { label: 'RANSOM', color: '#a855f7', pts: 30, w: 38, h: 24 },
    trojan: { label: 'TROJAN', color: '#ff4d4f', pts: 20, w: 36, h: 24 },
    ddos:   { label: 'DDoS',   color: '#f97316', pts: 10, w: 34, h: 22 }
  };

  // --- CRÉATION DE L'INTERFACE MODALE & TOUCHES TACTILES ---
  function injectStyles() {
    if (document.getElementById('pi-arcade-styles')) return;
    const style = document.createElement('style');
    style.id = 'pi-arcade-styles';
    style.textContent = `
      #pi-modal {
        position: fixed;
        inset: 0;
        z-index: 999999;
        background: rgba(6, 8, 12, 0.92);
        backdrop-filter: blur(8px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        font-family: 'Courier New', monospace;
        color: #ededed;
        user-select: none;
        -webkit-user-select: none;
      }
      #pi-cabinet {
        background: #141414;
        border: 2px solid #ff4d4f;
        border-radius: 14px;
        box-shadow: 0 0 40px rgba(255, 77, 79, 0.25), inset 0 0 20px rgba(0, 0, 0, 0.8);
        padding: 14px;
        max-width: 760px;
        width: 100%;
      }
      #pi-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 10px;
        gap: 10px;
        flex-wrap: wrap;
      }
      #pi-title {
        font-size: 1rem;
        font-weight: 700;
        letter-spacing: 1.5px;
        color: #ff4d4f;
        margin: 0;
      }
      #pi-controls-top {
        display: flex;
        gap: 8px;
      }
      .pi-btn {
        background: #1f1f1f;
        color: #ededed;
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 6px;
        padding: 5px 10px;
        font-family: inherit;
        font-size: 0.8rem;
        cursor: pointer;
        transition: 0.2s;
      }
      .pi-btn:hover {
        border-color: #ff4d4f;
        color: #ff4d4f;
      }
      #pi-canvas-wrap {
        position: relative;
        border-radius: 8px;
        overflow: hidden;
        border: 1px solid rgba(255, 255, 255, 0.12);
        background: #0a0c10;
      }
      #pi-canvas {
        display: block;
        width: 100%;
        height: auto;
        touch-action: none;
      }
      /* Barre de touches tactiles / arcade */
      #pi-touch-pad {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-top: 12px;
        touch-action: none;
      }
      .pi-pad-group {
        display: flex;
        gap: 10px;
      }
      .pi-touch-btn {
        background: #1e222b;
        color: #ededed;
        border: 1.5px solid rgba(59, 130, 246, 0.55);
        border-radius: 10px;
        min-width: 64px;
        height: 48px;
        padding: 0 18px;
        font-family: inherit;
        font-size: 1.15rem;
        font-weight: 700;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        touch-action: none;
        transition: transform 0.08s, background 0.12s, box-shadow 0.12s;
      }
      .pi-touch-btn:active,
      .pi-touch-btn.is-pressed {
        background: rgba(59, 130, 246, 0.3);
        box-shadow: 0 0 14px rgba(59, 130, 246, 0.5);
        transform: scale(0.95);
      }
      .pi-touch-fire {
        border-color: #ff4d4f;
        background: rgba(255, 77, 79, 0.16);
        color: #ff4d4f;
        font-size: 0.95rem;
        letter-spacing: 1px;
        min-width: 130px;
      }
      .pi-touch-fire:active,
      .pi-touch-fire.is-pressed {
        background: #ff4d4f;
        color: #ffffff;
        box-shadow: 0 0 16px rgba(255, 77, 79, 0.65);
      }
      #pi-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-top: 10px;
        font-size: 0.76rem;
        color: #a1a1aa;
        flex-wrap: wrap;
        gap: 8px;
      }
      #pi-footer strong { color: #ededed; }
      .pi-legit-hint { color: #10b981; font-weight: 700; }

      @media (max-width: 576px) {
        .pi-touch-btn {
          min-width: 58px;
          height: 52px;
          padding: 0 14px;
        }
        .pi-touch-fire {
          min-width: 115px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function bindHoldButton(btn, keyName, onPressExtra) {
    const press = (e) => {
      e.preventDefault();
      btn.classList.add('is-pressed');
      if (onPressExtra) onPressExtra();
      keys[keyName] = true;
    };
    const release = (e) => {
      if (e) e.preventDefault();
      btn.classList.remove('is-pressed');
      keys[keyName] = false;
    };

    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointerleave', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function buildModal() {
    injectStyles();
    modalEl = document.createElement('div');
    modalEl.id = 'pi-modal';
    modalEl.innerHTML = `
      <div id="pi-cabinet">
        <div id="pi-header">
          <h2 id="pi-title">⚡ PACKET INVADERS // FIREWALL DEFENSE</h2>
          <div id="pi-controls-top">
            <button class="pi-btn" id="pi-mute-btn" type="button">🔊 Son : ON</button>
            <button class="pi-btn" id="pi-close-btn" type="button">✕ Quitter (Esc)</button>
          </div>
        </div>
        <div id="pi-canvas-wrap">
          <canvas id="pi-canvas" width="${W}" height="${H}"></canvas>
        </div>
        <div id="pi-touch-pad">
          <div class="pi-pad-group">
            <button class="pi-touch-btn" id="pi-btn-left" type="button" aria-label="Gauche">◀</button>
            <button class="pi-touch-btn" id="pi-btn-right" type="button" aria-label="Droite">▶</button>
          </div>
          <button class="pi-touch-btn pi-touch-fire" id="pi-btn-fire" type="button" aria-label="Tirer">⚡ TIRER</button>
        </div>
        <div id="pi-footer">
          <span><strong>← / →</strong> (ou Q / D) : Déplacer &nbsp;|&nbsp; <strong>Espace</strong> : Filtrer</span>
          <span class="pi-legit-hint">⚠️ Ne tire pas sur les paquets verts (HTTPS) !</span>
        </div>
      </div>
    `;
    document.body.appendChild(modalEl);

    canvas = modalEl.querySelector('#pi-canvas');
    ctx = canvas.getContext('2d');

    // Tap/clic sur le canvas pour démarrer ou rejouer
    canvas.addEventListener('pointerdown', (e) => {
      if (state === 'start' || state === 'gameover') {
        e.preventDefault();
        startNewGame();
      }
    });

    // Liaison des touches tactiles
    bindHoldButton(modalEl.querySelector('#pi-btn-left'), 'arrowleft');
    bindHoldButton(modalEl.querySelector('#pi-btn-right'), 'arrowright');
    bindHoldButton(modalEl.querySelector('#pi-btn-fire'), ' ', () => {
      if (state === 'start' || state === 'gameover') {
        startNewGame();
      }
    });

    const muteBtn = modalEl.querySelector('#pi-mute-btn');
    muteBtn.addEventListener('click', () => {
      muted = !muted;
      muteBtn.textContent = muted ? '🔇 Son : OFF' : '🔊 Son : ON';
      muteBtn.blur();
    });

    modalEl.querySelector('#pi-close-btn').addEventListener('click', closeGame);
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) closeGame();
    });
  }

  // --- INITIALISATION DES VAGUES & BOUCLIERS ---
  function createShields() {
    shields = [];
    const shieldCount = 3;
    const blockW = 10;
    const blockH = 8;
    const cols = 7;
    const rows = 3;
    const shieldW = cols * blockW;
    const spacing = (W - shieldCount * shieldW) / (shieldCount + 1);

    for (let s = 0; s < shieldCount; s++) {
      const startX = spacing + s * (shieldW + spacing);
      const startY = H - 102;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (r === rows - 1 && (c === 2 || c === 3 || c === 4)) continue;
          shields.push({
            x: startX + c * blockW,
            y: startY + r * blockH,
            w: blockW - 1,
            h: blockH - 1,
            hp: 2
          });
        }
      }
    }
  }

  function spawnWave(waveNum) {
    enemies = [];
    enemyBullets = [];
    legitPackets = [];
    enemyDir = 1;
    enemyBaseSpeed = 0.65 + (waveNum - 1) * 0.2;

    const layout = ['ransom', 'trojan', 'trojan', 'ddos'];
    const cols = 8;
    const gapX = 64;
    const gapY = 42;
    const offsetX = (W - (cols - 1) * gapX) / 2;
    const offsetY = 68;

    layout.forEach((typeKey, row) => {
      const spec = ENEMY_TYPES[typeKey];
      for (let col = 0; col < cols; col++) {
        enemies.push({
          type: typeKey,
          x: offsetX + col * gapX - spec.w / 2,
          y: offsetY + row * gapY,
          w: spec.w,
          h: spec.h,
          color: spec.color,
          pts: spec.pts,
          label: spec.label,
          alive: true
        });
      }
    });
  }

  function startNewGame() {
    score = 0;
    lives = 3;
    wave = 1;
    frameCount = 0;
    bullets = [];
    particles = [];
    floatTexts = [];
    player.x = W / 2 - player.w / 2;
    player.cooldown = 0;
    player.invuln = 0;
    createShields();
    spawnWave(wave);
    state = 'playing';
    SFX.unlock();
  }

  // --- EFFETS VISUELS ---
  function spawnExplosion(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = Math.random() * 3.5 + 1;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        size: Math.random() * 3 + 1.5,
        color,
        life: 1
      });
    }
  }

  function addFloatText(x, y, text, color) {
    floatTexts.push({ x, y, text, color, life: 1 });
  }

  function rectHit(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function updateHighScore() {
    if (score > highScore) {
      highScore = score;
      localStorage.setItem(STORAGE_KEY, String(highScore));
    }
  }

  // --- LOGIQUE DE MISE À JOUR ---
  function update() {
    frameCount++;
    if (screenShake > 0) screenShake *= 0.85;

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.03;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = floatTexts.length - 1; i >= 0; i--) {
      const t = floatTexts[i];
      t.y -= 0.8;
      t.life -= 0.022;
      if (t.life <= 0) floatTexts.splice(i, 1);
    }

    if (state !== 'playing') return;

    if (keys['arrowleft'] || keys['q'] || keys['a']) {
      player.x = Math.max(14, player.x - player.speed);
    }
    if (keys['arrowright'] || keys['d']) {
      player.x = Math.min(W - player.w - 14, player.x + player.speed);
    }

    if (player.cooldown > 0) player.cooldown--;
    if (player.invuln > 0) player.invuln--;

    if ((keys[' '] || keys['arrowup']) && player.cooldown === 0) {
      bullets.push({
        x: player.x + player.w / 2 - 2,
        y: player.y - 10,
        w: 4,
        h: 12,
        vy: -8
      });
      player.cooldown = 14;
      SFX.shoot();
    }

    if (frameCount % 260 === 140 && legitPackets.length < 1) {
      const fromLeft = Math.random() < 0.5;
      const tags = ['HTTPS', 'TLS 1.3', 'SSH OK', 'DNS'];
      legitPackets.push({
        x: fromLeft ? -56 : W + 10,
        y: 34 + Math.random() * 14,
        w: 54,
        h: 20,
        vx: (fromLeft ? 1 : -1) * (1.8 + Math.min(wave * 0.15, 1.5)),
        label: tags[Math.floor(Math.random() * tags.length)]
      });
    }

    for (let i = legitPackets.length - 1; i >= 0; i--) {
      const lp = legitPackets[i];
      lp.x += lp.vx;
      if (lp.x < -70 || lp.x > W + 70) {
        score += 15;
        updateHighScore();
        addFloatText(W / 2, 54, 'TRAFIC LÉGITIME PASSÉ +15', '#10b981');
        SFX.legitPass();
        legitPackets.splice(i, 1);
      }
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.y += b.vy;
      if (b.y + b.h < 0) {
        bullets.splice(i, 1);
        continue;
      }

      let hit = false;
      for (let s = shields.length - 1; s >= 0; s--) {
        if (rectHit(b, shields[s])) {
          shields[s].hp--;
          if (shields[s].hp <= 0) shields.splice(s, 1);
          bullets.splice(i, 1);
          hit = true;
          break;
        }
      }
      if (hit) continue;

      for (let l = legitPackets.length - 1; l >= 0; l--) {
        if (rectHit(b, legitPackets[l])) {
          const lp = legitPackets[l];
          score = Math.max(0, score - 50);
          screenShake = 8;
          spawnExplosion(lp.x + lp.w / 2, lp.y + lp.h / 2, '#10b981', 18);
          addFloatText(lp.x + lp.w / 2, lp.y + 10, 'FAUX POSITIF ! -50', '#10b981');
          SFX.falsePositive();
          legitPackets.splice(l, 1);
          bullets.splice(i, 1);
          hit = true;
          break;
        }
      }
      if (hit) continue;

      for (let e = 0; e < enemies.length; e++) {
        const en = enemies[e];
        if (en.alive && rectHit(b, en)) {
          en.alive = false;
          score += en.pts;
          updateHighScore();
          spawnExplosion(en.x + en.w / 2, en.y + en.h / 2, en.color, 14);
          addFloatText(en.x + en.w / 2, en.y, `+${en.pts}`, en.color);
          SFX.enemyHit();
          bullets.splice(i, 1);
          break;
        }
      }
    }

    const aliveEnemies = enemies.filter((e) => e.alive);
    if (aliveEnemies.length === 0) {
      wave++;
      SFX.waveClear();
      addFloatText(W / 2, H / 2, `VAGUE ${wave} DÉTECTÉE !`, '#3b82f6');
      spawnWave(wave);
      return;
    }

    const speedBoost = 1 + (1 - aliveEnemies.length / enemies.length) * 2.1;
    const stepX = enemyBaseSpeed * speedBoost * enemyDir;

    let hitEdge = false;
    for (const en of aliveEnemies) {
      en.x += stepX;
      if (en.x <= 12 || en.x + en.w >= W - 12) {
        hitEdge = true;
      }
    }

    if (hitEdge) {
      enemyDir *= -1;
      for (const en of aliveEnemies) {
        en.y += 18;
        if (en.y + en.h >= player.y) {
          lives = 0;
          triggerGameOver();
          return;
        }
      }
    }

    const fireChance = Math.min(0.014 + wave * 0.004, 0.045);
    if (Math.random() < fireChance && enemyBullets.length < 4 + wave) {
      const shooter = aliveEnemies[Math.floor(Math.random() * aliveEnemies.length)];
      enemyBullets.push({
        x: shooter.x + shooter.w / 2 - 2.5,
        y: shooter.y + shooter.h,
        w: 5,
        h: 12,
        vy: 3.4 + Math.min(wave * 0.25, 2.5),
        color: shooter.color
      });
    }

    for (let i = enemyBullets.length - 1; i >= 0; i--) {
      const eb = enemyBullets[i];
      eb.y += eb.vy;
      if (eb.y > H) {
        enemyBullets.splice(i, 1);
        continue;
      }

      let hitShield = false;
      for (let s = shields.length - 1; s >= 0; s--) {
        if (rectHit(eb, shields[s])) {
          shields[s].hp--;
          if (shields[s].hp <= 0) shields.splice(s, 1);
          spawnExplosion(eb.x, eb.y, '#3b82f6', 6);
          enemyBullets.splice(i, 1);
          hitShield = true;
          break;
        }
      }
      if (hitShield) continue;

      if (player.invuln === 0 && rectHit(eb, player)) {
        enemyBullets.splice(i, 1);
        lives--;
        player.invuln = 75;
        screenShake = 12;
        spawnExplosion(player.x + player.w / 2, player.y + player.h / 2, '#ff4d4f', 22);
        SFX.playerHit();
        if (lives <= 0) {
          triggerGameOver();
          return;
        }
      }
    }
  }

  function triggerGameOver() {
    state = 'gameover';
    updateHighScore();
    SFX.gameOver();
  }

  // --- RENDU GRAPHIQUE ---
  function drawGrid() {
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.07)';
    ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += 36) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  }

  function drawHUD() {
    ctx.fillStyle = '#ededed';
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE: ${String(score).padStart(5, '0')}`, 14, 22);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#3b82f6';
    ctx.fillText(`VAGUE ${wave}  |  RECORD: ${String(highScore).padStart(5, '0')}`, W / 2, 22);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#ff4d4f';
    ctx.fillText(`INTÉGRITÉ: ${'♥'.repeat(Math.max(0, lives))}`, W - 14, 22);
  }

  function drawPlayer() {
    if (player.invuln > 0 && Math.floor(player.invuln / 5) % 2 === 0) return;

    ctx.save();
    ctx.shadowColor = '#3b82f6';
    ctx.shadowBlur = 10;

    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(player.x, player.y + 6, player.w, player.h - 6);
    ctx.fillStyle = '#60a5fa';
    ctx.fillRect(player.x + player.w / 2 - 7, player.y, 14, 8);
    ctx.fillStyle = '#ff4d4f';
    ctx.fillRect(player.x + player.w / 2 - 2, player.y + 9, 4, 4);

    ctx.restore();
  }

  function drawEnemy(en) {
    ctx.save();
    ctx.strokeStyle = en.color;
    ctx.fillStyle = 'rgba(20, 20, 20, 0.9)';
    ctx.lineWidth = 1.8;

    ctx.fillRect(en.x, en.y, en.w, en.h);
    ctx.strokeRect(en.x, en.y, en.w, en.h);

    const wig = Math.floor(frameCount / 20) % 2 === 0 ? 0 : 2;
    ctx.fillStyle = en.color;
    ctx.fillRect(en.x + 4, en.y - 4 + wig, 4, 4);
    ctx.fillRect(en.x + en.w - 8, en.y - 4 + (2 - wig), 4, 4);

    ctx.font = 'bold 9px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(en.label, en.x + en.w / 2, en.y + 15);
    ctx.restore();
  }

  function drawLegitPacket(lp) {
    ctx.save();
    ctx.shadowColor = '#10b981';
    ctx.shadowBlur = 10;
    ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
    ctx.strokeStyle = '#10b981';
    ctx.lineWidth = 2;
    ctx.fillRect(lp.x, lp.y, lp.w, lp.h);
    ctx.strokeRect(lp.x, lp.y, lp.w, lp.h);

    ctx.fillStyle = '#10b981';
    ctx.font = 'bold 10px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(lp.label, lp.x + lp.w / 2, lp.y + 13);
    ctx.restore();
  }

  function drawOverlayScreen(title, subtitle, lines, cta) {
    ctx.fillStyle = 'rgba(6, 8, 12, 0.8)';
    ctx.fillRect(0, 0, W, H);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff4d4f';
    ctx.font = 'bold 34px "Courier New", monospace';
    ctx.fillText(title, W / 2, H / 2 - 80);

    ctx.fillStyle = '#3b82f6';
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.fillText(subtitle, W / 2, H / 2 - 46);

    ctx.font = '13px "Courier New", monospace';
    lines.forEach((line, idx) => {
      ctx.fillStyle = line.color || '#d9d9d9';
      ctx.fillText(line.text, W / 2, H / 2 - 4 + idx * 24);
    });

    if (Math.floor(frameCount / 28) % 2 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px "Courier New", monospace';
      ctx.fillText(cta, W / 2, H / 2 + 125);
    }
  }

  function draw() {
    ctx.save();
    if (screenShake > 0.5) {
      ctx.translate(
        (Math.random() - 0.5) * screenShake,
        (Math.random() - 0.5) * screenShake
      );
    }

    ctx.fillStyle = '#0a0c10';
    ctx.fillRect(0, 0, W, H);
    drawGrid();

    for (const s of shields) {
      ctx.fillStyle = s.hp === 2 ? '#3b82f6' : 'rgba(59, 130, 246, 0.45)';
      ctx.fillRect(s.x, s.y, s.w, s.h);
    }

    for (const lp of legitPackets) drawLegitPacket(lp);

    for (const en of enemies) {
      if (en.alive) drawEnemy(en);
    }

    ctx.fillStyle = '#38bdf8';
    for (const b of bullets) {
      ctx.fillRect(b.x, b.y, b.w, b.h);
    }

    for (const eb of enemyBullets) {
      ctx.fillStyle = eb.color;
      ctx.fillRect(eb.x, eb.y, eb.w, eb.h);
    }

    if (state === 'playing') drawPlayer();

    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.font = 'bold 12px "Courier New", monospace';
    ctx.textAlign = 'center';
    for (const t of floatTexts) {
      ctx.globalAlpha = Math.max(0, t.life);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;

    drawHUD();

    if (state === 'start') {
      drawOverlayScreen(
        'PACKET INVADERS',
        'CODE KONAMI VALIDÉ — ACCÈS PARE-FEU AUTORISÉ',
        [
          { text: 'RANSOM (30 pts)  •  TROJAN (20 pts)  •  DDoS (10 pts)', color: '#ededed' },
          { text: 'Détruis les malwares avant qu’ils n’atteignent ton réseau.', color: '#a1a1aa' },
          { text: 'Laisse passer les paquets verts HTTPS (+15 pts), sinon -50 pts !', color: '#10b981' }
        ],
        '[ ESPACE / TIRER / TOUCHER L’ÉCRAN POUR DÉMARRER ]'
      );
    } else if (state === 'gameover') {
      drawOverlayScreen(
        'SYSTÈME COMPROMIS',
        `SCORE FINAL : ${score}  |  MEILLEUR SCORE : ${highScore}`,
        [
          { text: `Tu as résisté jusqu’à la vague ${wave}.`, color: '#d9d9d9' }
        ],
        '[ ESPACE / TIRER / TOUCHER L’ÉCRAN POUR REJOUER ]'
      );
    }

    ctx.restore();
  }

  function loop(now) {
    if (!isOpen) return;
    if (!lastTime) lastTime = now;
    const elapsed = Math.min(now - lastTime, 100); // Évite les sauts si l'onglet était en pause
    lastTime = now;
    accumulator += elapsed;

    while (accumulator >= FIXED_STEP) {
      update();
      accumulator -= FIXED_STEP;
    }

    draw();
    rafId = window.requestAnimationFrame(loop);
  }

  // --- GESTION DES TOUCHES CLAVIER ---
  function onKeyDown(e) {
    if (!isOpen) return;
    const k = e.key.toLowerCase();

    if (k === 'escape') {
      closeGame();
      return;
    }

    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) {
      e.preventDefault();
    }

    if ((state === 'start' || state === 'gameover') && (k === ' ' || k === 'enter')) {
      startNewGame();
      return;
    }

    keys[k] = true;
  }

  function onKeyUp(e) {
    if (!isOpen) return;
    keys[e.key.toLowerCase()] = false;
  }

  // --- OUVERTURE / FERMETURE ---
  function openGame() {
    if (isOpen) return;
    isOpen = true;
    state = 'start';
    frameCount = 0;
    lastTime = 0;
    accumulator = 0;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (!modalEl) buildModal();
    modalEl.style.display = 'flex';
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    SFX.unlock();
    rafId = window.requestAnimationFrame(loop);
  }

  function closeGame() {
    if (!isOpen) return;
    isOpen = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    Object.keys(keys).forEach((k) => delete keys[k]);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    if (modalEl) modalEl.style.display = 'none';
  }

  window.openPacketInvaders = openGame;
})();
