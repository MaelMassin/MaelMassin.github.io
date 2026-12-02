/**
 * Animation de fond interactive - Réseau de nœuds avec physique d'attraction,
 * propulsion au relâchement et effets d'impact sur les bords.
 *
 * Emplacement : assets/js/bg-network.js
 */

(function () {
  'use strict';

  // --- CONFIGURATION PERSONNALISABLE ---
  const CONFIG = {
    particleDensity: 14000,   // Densité des nœuds selon la taille de l'écran
    maxParticles: 95,
    minParticles: 35,
    linkDistance: 145,        // Distance max des liens entre nœuds (px)
    mouseDistance: 190,       // Rayon d'interaction au survol (px)
    baseSpeed: 0.45,          // Vitesse de croisière normale

    // Attraction (clic maintenu) & Propulsion (relâchement)
    attractRadius: 420,       // Rayon de l'aimant quand on maintient le clic
    attractStrength: 0.95,    // Puissance d'aspiration
    maxChargeFrames: 90,      // Temps de charge max (~1.5s à 60 FPS)
    launchMinForce: 10,       // Force de lancer minimum (clic court)
    launchMaxForce: 26,       // Force de lancer maximum (clic maintenu)
    friction: 0.985,          // Décélération progressive après un lancer

    // Impacts sur les bords
    impactMinSpeed: 1.4,      // Vitesse min pour déclencher des étincelles
    bounceRestitution: 0.82,  // Rebond sur les bords (0.82 = perte légère d'énergie)

    // Couleurs
    accentColor: null,        // Auto-détecté depuis --accent-color (fallback: #ff4d4f)
    secondaryColor: '#3b82f6',
    nodeOpacity: 0.8,
    lineOpacity: 0.25,
    mouseLineOpacity: 0.55
  };

  if (document.getElementById('bg-network-canvas')) return;

  function getAccentColor() {
    if (CONFIG.accentColor) return CONFIG.accentColor;
    const cssVar = getComputedStyle(document.documentElement)
      .getPropertyValue('--accent-color')
      .trim();
    return cssVar || '#ff4d4f';
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    if (clean.length === 3) {
      const r = parseInt(clean[0] + clean[0], 16);
      const g = parseInt(clean[1] + clean[1], 16);
      const b = parseInt(clean[2] + clean[2], 16);
      return `${r}, ${g}, ${b}`;
    }
    const num = parseInt(clean, 16);
    if (isNaN(num)) return '255, 77, 79';
    return `${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}`;
  }

  function injectStyles() {
    const style = document.createElement('style');
    style.id = 'bg-network-styles';
    style.textContent = `
      #bg-network-canvas {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        pointer-events: none;
        z-index: 1;
      }
      main .container,
      main .container-fluid,
      #footer,
      .spiral-staircase {
        position: relative;
        z-index: 2;
      }
    `;
    document.head.appendChild(style);
  }

  function init() {
    injectStyles();

    const canvas = document.createElement('canvas');
    canvas.id = 'bg-network-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);

    const ctx = canvas.getContext('2d');
    const accentRgb = hexToRgb(getAccentColor());
    const secondaryRgb = hexToRgb(CONFIG.secondaryColor);
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles = [];
    let shockwaves = [];
    let wallImpacts = [];
    let sparks = [];
    let animationId = null;

    const mouse = {
      x: null,
      y: null,
      active: false,
      isDown: false,
      charge: 0 // 0 à 1 selon la durée du clic maintenu
    };

    // --- ÉTINCELLES D'IMPACT SUR LES BORDS ---
    class Spark {
      constructor(x, y, nx, ny, speed, rgb) {
        this.x = x;
        this.y = y;
        const baseAngle = Math.atan2(ny, nx);
        const spread = (Math.random() - 0.5) * 1.4;
        const angle = baseAngle + spread;
        const vel = (Math.random() * 0.55 + 0.35) * Math.min(speed * 0.65, 10);
        this.vx = Math.cos(angle) * vel;
        this.vy = Math.sin(angle) * vel;
        this.radius = Math.random() * 1.6 + 0.8;
        this.life = 1;
        this.decay = Math.random() * 0.03 + 0.035;
        this.rgb = rgb;
      }

      update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vx *= 0.94;
        this.vy *= 0.94;
        this.life -= this.decay;
      }

      draw() {
        if (this.life <= 0) return;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${this.rgb}, ${this.life})`;
        ctx.fill();
      }
    }

    // --- ONDE D'IMPACT SUR UN BORD ---
    class WallImpact {
      constructor(x, y, side, speed, rgb) {
        this.x = x;
        this.y = y;
        this.side = side; // 'left' | 'right' | 'top' | 'bottom'
        this.radius = 4;
        const intensity = Math.min(speed / 12, 1.5);
        this.maxRadius = 24 + intensity * 48;
        this.growth = 2 + intensity * 2.5;
        this.alpha = Math.min(0.35 + intensity * 0.55, 0.95);
        this.lineWidth = 1.2 + intensity * 1.5;
        this.rgb = rgb;
      }

      update() {
        this.radius += this.growth;
        this.alpha *= 0.9;
      }

      draw() {
        let startAngle = 0;
        let endAngle = Math.PI * 2;
        if (this.side === 'left') {
          startAngle = -Math.PI / 2;
          endAngle = Math.PI / 2;
        } else if (this.side === 'right') {
          startAngle = Math.PI / 2;
          endAngle = (Math.PI * 3) / 2;
        } else if (this.side === 'top') {
          startAngle = 0;
          endAngle = Math.PI;
        } else if (this.side === 'bottom') {
          startAngle = Math.PI;
          endAngle = Math.PI * 2;
        }

        // Demi-onde qui se propage depuis le mur
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, startAngle, endAngle);
        ctx.strokeStyle = `rgba(${this.rgb}, ${this.alpha})`;
        ctx.lineWidth = this.lineWidth;
        ctx.stroke();

        // Flash lumineux collé au bord
        const glowRadius = Math.max(6, this.radius * 0.45);
        const grad = ctx.createRadialGradient(this.x, this.y, 0, this.x, this.y, glowRadius);
        grad.addColorStop(0, `rgba(${this.rgb}, ${this.alpha * 0.65})`);
        grad.addColorStop(1, `rgba(${this.rgb}, 0)`);
        ctx.beginPath();
        ctx.arc(this.x, this.y, glowRadius, startAngle, endAngle);
        ctx.fillStyle = grad;
        ctx.fill();
      }
    }

    // --- ONDE DE CHOC AU RELÂCHEMENT DU CLIC ---
    class Shockwave {
      constructor(x, y, charge) {
        this.x = x;
        this.y = y;
        this.radius = 10;
        this.maxRadius = 110 + charge * 180;
        this.growth = 6 + charge * 8;
        this.alpha = 0.65 + charge * 0.3;
        this.lineWidth = 1.8 + charge * 2.2;
      }

      update() {
        this.radius += this.growth;
        this.alpha *= 0.91;
      }

      draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${accentRgb}, ${this.alpha})`;
        ctx.lineWidth = this.lineWidth;
        ctx.stroke();
      }
    }

    function triggerWallImpact(x, y, side, speed, rgb) {
      if (wallImpacts.length < 40) {
        wallImpacts.push(new WallImpact(x, y, side, speed, rgb));
      }

      if (speed >= CONFIG.impactMinSpeed) {
        let nx = 0;
        let ny = 0;
        if (side === 'left') nx = 1;
        if (side === 'right') nx = -1;
        if (side === 'top') ny = 1;
        if (side === 'bottom') ny = -1;

        const sparkCount = Math.min(10, Math.floor(2 + speed * 0.7));
        for (let i = 0; i < sparkCount; i++) {
          if (sparks.length < 180) {
            sparks.push(new Spark(x, y, nx, ny, speed, rgb));
          }
        }
      }
    }

    // --- NŒUDS / BOULES DU RÉSEAU ---
    class Particle {
      constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        const angle = Math.random() * Math.PI * 2;
        this.cruiseSpeed = (Math.random() * 0.6 + 0.4) * CONFIG.baseSpeed;
        this.vx = Math.cos(angle) * this.cruiseSpeed;
        this.vy = Math.sin(angle) * this.cruiseSpeed;
        this.radius = Math.random() * 2 + 1.5;
        this.isAccent = Math.random() < 0.38;
        this.prevX = this.x;
        this.prevY = this.y;
      }

      update() {
        this.prevX = this.x;
        this.prevY = this.y;

        if (mouse.active && mouse.isDown) {
          // Forte attraction vers le curseur quand le clic est maintenu
          const dx = mouse.x - this.x;
          const dy = mouse.y - this.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 0.001;

          if (dist < CONFIG.attractRadius) {
            const pull = (1 - dist / CONFIG.attractRadius) * CONFIG.attractStrength * (1 + mouse.charge * 1.4);
            const nx = dx / dist;
            const ny = dy / dist;

            // Aspiration + léger mouvement orbital pour éviter qu'elles ne s'empilent en 1 pixel
            this.vx += nx * pull - ny * pull * 0.22;
            this.vy += ny * pull + nx * pull * 0.22;

            // Amortissement proche du centre pour les garder groupées autour du curseur
            if (dist < 45) {
              this.vx *= 0.88;
              this.vy *= 0.88;
            }
          }
        } else {
          // Légère interaction au survol simple
          if (mouse.active) {
            const dx = mouse.x - this.x;
            const dy = mouse.y - this.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < CONFIG.mouseDistance && dist > 25) {
              this.x += (dx / dist) * 0.22;
              this.y += (dy / dist) * 0.22;
            }
          }

          // Retour progressif à la vitesse de croisière après un lancer
          const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
          if (currentSpeed > this.cruiseSpeed) {
            this.vx *= CONFIG.friction;
            this.vy *= CONFIG.friction;
          } else if (currentSpeed < this.cruiseSpeed * 0.85 && currentSpeed > 0.001) {
            this.vx *= 1.02;
            this.vy *= 1.02;
          }
        }

        // Plafond de vitesse pour éviter de traverser les murs
        const maxVel = 28;
        const speedNow = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (speedNow > maxVel) {
          this.vx = (this.vx / speedNow) * maxVel;
          this.vy = (this.vy / speedNow) * maxVel;
        }

        this.x += this.vx;
        this.y += this.vy;

        const rgb = this.isAccent ? accentRgb : secondaryRgb;

        // Détection des collisions avec les 4 bords de l'écran
        if (this.x <= this.radius) {
          const impactSpeed = Math.abs(this.vx);
          this.x = this.radius;
          this.vx = Math.abs(this.vx) * CONFIG.bounceRestitution;
          if (impactSpeed > 0.8) triggerWallImpact(0, this.y, 'left', impactSpeed, rgb);
        } else if (this.x >= width - this.radius) {
          const impactSpeed = Math.abs(this.vx);
          this.x = width - this.radius;
          this.vx = -Math.abs(this.vx) * CONFIG.bounceRestitution;
          if (impactSpeed > 0.8) triggerWallImpact(width, this.y, 'right', impactSpeed, rgb);
        }

        if (this.y <= this.radius) {
          const impactSpeed = Math.abs(this.vy);
          this.y = this.radius;
          this.vy = Math.abs(this.vy) * CONFIG.bounceRestitution;
          if (impactSpeed > 0.8) triggerWallImpact(this.x, 0, 'top', impactSpeed, rgb);
        } else if (this.y >= height - this.radius) {
          const impactSpeed = Math.abs(this.vy);
          this.y = height - this.radius;
          this.vy = -Math.abs(this.vy) * CONFIG.bounceRestitution;
          if (impactSpeed > 0.8) triggerWallImpact(this.x, height, 'bottom', impactSpeed, rgb);
        }
      }

      draw() {
        const rgb = this.isAccent ? accentRgb : secondaryRgb;
        const speed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);

        // Traînée lumineuse quand la boule est lancée rapidement
        if (speed > 2.5) {
          ctx.beginPath();
          ctx.moveTo(this.prevX, this.prevY);
          ctx.lineTo(this.x, this.y);
          ctx.strokeStyle = `rgba(${rgb}, ${Math.min(0.65, speed * 0.05)})`;
          ctx.lineWidth = this.radius * 1.1;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${CONFIG.nodeOpacity})`;
        ctx.fill();
      }
    }

    // Propulsion de toutes les boules proches au relâchement du clic
    function releaseLaunch() {
      if (!mouse.isDown) return;

      const charge = mouse.charge;
      const launchPower = CONFIG.launchMinForce + charge * (CONFIG.launchMaxForce - CONFIG.launchMinForce);
      const launchRadius = CONFIG.attractRadius * (1 + charge * 0.25);

      shockwaves.push(new Shockwave(mouse.x, mouse.y, charge));

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const dx = p.x - mouse.x;
        const dy = p.y - mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < launchRadius) {
          let nx, ny;
          if (dist < 1) {
            const randAngle = Math.random() * Math.PI * 2;
            nx = Math.cos(randAngle);
            ny = Math.sin(randAngle);
          } else {
            nx = dx / dist;
            ny = dy / dist;
          }

          // Plus la boule est proche du curseur, plus elle est éjectée fort
          const falloff = 1 - (dist / launchRadius) * 0.65;
          const force = launchPower * falloff * (0.85 + Math.random() * 0.35);

          p.vx = nx * force;
          p.vy = ny * force;
        }
      }

      mouse.isDown = false;
      mouse.charge = 0;
    }

    // Aura visuelle autour du curseur pendant l'attraction
    function drawAttractionAura() {
      if (!mouse.active || !mouse.isDown) return;

      const pulseRadius = 26 + mouse.charge * 34 + Math.sin(performance.now() * 0.015) * 4;

      const grad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, pulseRadius * 1.6);
      grad.addColorStop(0, `rgba(${accentRgb}, ${0.22 + mouse.charge * 0.25})`);
      grad.addColorStop(1, `rgba(${accentRgb}, 0)`);

      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, pulseRadius * 1.6, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, pulseRadius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${accentRgb}, ${0.35 + mouse.charge * 0.5})`;
      ctx.lineWidth = 1.5 + mouse.charge * 1.5;
      ctx.stroke();
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = Math.max(
        CONFIG.minParticles,
        Math.min(CONFIG.maxParticles, Math.floor((width * height) / CONFIG.particleDensity))
      );

      while (particles.length < targetCount) particles.push(new Particle());
      while (particles.length > targetCount) particles.pop();

      if (prefersReducedMotion) renderFrame(false);
    }

    function drawConnections() {
      const len = particles.length;
      const maxDistSq = CONFIG.linkDistance * CONFIG.linkDistance;
      const mouseRange = mouse.isDown ? CONFIG.attractRadius * 0.65 : CONFIG.mouseDistance;

      for (let i = 0; i < len; i++) {
        const p1 = particles[i];

        for (let j = i + 1; j < len; j++) {
          const p2 = particles[j];
          const dx = p1.x - p2.x;
          const dy = p1.y - p2.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < maxDistSq) {
            const dist = Math.sqrt(distSq);
            const alpha = (1 - dist / CONFIG.linkDistance) * CONFIG.lineOpacity;
            const rgb = p1.isAccent && p2.isAccent ? accentRgb : secondaryRgb;

            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }

        if (mouse.active) {
          const dx = p1.x - mouse.x;
          const dy = p1.y - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < mouseRange) {
            const boost = mouse.isDown ? 1 + mouse.charge * 0.6 : 1;
            const alpha = Math.min(0.9, (1 - dist / mouseRange) * CONFIG.mouseLineOpacity * boost);

            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.strokeStyle = `rgba(${accentRgb}, ${alpha})`;
            ctx.lineWidth = mouse.isDown ? 1.5 : 1.2;
            ctx.stroke();
          }
        }
      }
    }

    function renderFrame(shouldUpdate = true) {
      ctx.clearRect(0, 0, width, height);

      if (shouldUpdate) {
        if (mouse.isDown) {
          mouse.charge = Math.min(1, mouse.charge + 1 / CONFIG.maxChargeFrames);
        }

        for (let i = 0; i < particles.length; i++) {
          particles[i].update();
        }

        for (let i = shockwaves.length - 1; i >= 0; i--) {
          shockwaves[i].update();
          if (shockwaves[i].alpha <= 0.02 || shockwaves[i].radius >= shockwaves[i].maxRadius) {
            shockwaves.splice(i, 1);
          }
        }

        for (let i = wallImpacts.length - 1; i >= 0; i--) {
          wallImpacts[i].update();
          if (wallImpacts[i].alpha <= 0.02 || wallImpacts[i].radius >= wallImpacts[i].maxRadius) {
            wallImpacts.splice(i, 1);
          }
        }

        for (let i = sparks.length - 1; i >= 0; i--) {
          sparks[i].update();
          if (sparks[i].life <= 0) {
            sparks.splice(i, 1);
          }
        }
      }

      drawConnections();
      drawAttractionAura();

      for (let i = 0; i < particles.length; i++) particles[i].draw();
      for (let i = 0; i < shockwaves.length; i++) shockwaves[i].draw();
      for (let i = 0; i < wallImpacts.length; i++) wallImpacts[i].draw();
      for (let i = 0; i < sparks.length; i++) sparks[i].draw();
    }

    function animate() {
      renderFrame(true);
      animationId = window.requestAnimationFrame(animate);
    }

    // --- ÉVÉNEMENTS SOURIS ---
    window.addEventListener('mousemove', (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    }, { passive: true });

    window.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || prefersReducedMotion) return;
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
      mouse.isDown = true;
      mouse.charge = 0;
    }, { passive: true });

    window.addEventListener('mouseup', () => {
      if (prefersReducedMotion) return;
      releaseLaunch();
    }, { passive: true });

    window.addEventListener('mouseleave', () => {
      if (mouse.isDown) releaseLaunch();
      mouse.active = false;
    });

    window.addEventListener('blur', () => {
      mouse.isDown = false;
      mouse.charge = 0;
      mouse.active = false;
    });

    // --- SUPPORT TACTILE (MOBILE) ---
    window.addEventListener('touchstart', (e) => {
      if (prefersReducedMotion || !e.touches.length) return;
      mouse.x = e.touches[0].clientX;
      mouse.y = e.touches[0].clientY;
      mouse.active = true;
      mouse.isDown = true;
      mouse.charge = 0;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (!e.touches.length) return;
      mouse.x = e.touches[0].clientX;
      mouse.y = e.touches[0].clientY;
    }, { passive: true });

    window.addEventListener('touchend', () => {
      if (prefersReducedMotion) return;
      releaseLaunch();
      mouse.active = false;
    }, { passive: true });

    // Pause si l'onglet est caché
    document.addEventListener('visibilitychange', () => {
      if (prefersReducedMotion) return;
      if (document.hidden) {
        if (animationId) {
          cancelAnimationFrame(animationId);
          animationId = null;
        }
      } else if (!animationId) {
        animate();
      }
    });

    window.addEventListener('resize', resize);

    resize();
    if (!prefersReducedMotion) animate();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
