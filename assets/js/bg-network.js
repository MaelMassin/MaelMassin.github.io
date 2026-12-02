/**
 * Animation de fond interactive - Réseau de nœuds & paquets de données
 * Conçue pour s'intégrer automatiquement sur toutes les pages du portfolio
 * sans modifier main.css.
 *
 * Utilisation : ajouter juste avant </body> :
 *   - À la racine (index.html) :        <script src="assets/js/bg-network.js"></script>
 *   - Dans Compétence/ :                <script src="../assets/js/bg-network.js"></script>
 *   - Dans Compétence/ac-xxx/ :         <script src="../../assets/js/bg-network.js"></script>
 */

(function () {
  'use strict';

  // --- CONFIGURATION PERSONNALISABLE ---
  const CONFIG = {
    particleDensity: 14000,   // Plus le nombre est petit, plus il y a de nœuds
    maxParticles: 95,         // Plafond pour garder 60 FPS fluides
    minParticles: 30,
    linkDistance: 145,        // Distance max des liens entre deux nœuds (px)
    mouseDistance: 190,       // Rayon d'interaction avec la souris (px)
    baseSpeed: 0.45,          // Vitesse de déplacement des nœuds
    accentColor: null,        // Auto-détecté depuis --accent-color (fallback: #ff4d4f)
    secondaryColor: '#3b82f6',// Bleu réseau secondaire
    nodeOpacity: 0.75,
    lineOpacity: 0.25,
    mouseLineOpacity: 0.55,
    clickBurstCount: 4        // Nombre de petits paquets envoyés au clic
  };

  // Ne pas lancer deux fois si le script est inclus par erreur en double
  if (document.getElementById('bg-network-canvas')) return;

  // Récupération de la couleur d'accentuation depuis main.css
  function getAccentColor() {
    if (CONFIG.accentColor) return CONFIG.accentColor;
    const cssVar = getComputedStyle(document.documentElement)
      .getPropertyValue('--accent-color')
      .trim();
    return cssVar || '#ff4d4f';
  }

  // Conversion hex (#rrggbb) -> "r, g, b" pour gérer la transparence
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

  // Injection automatique du CSS nécessaire pour placer le fond proprement
  // au-dessus des arrière-plans de sections mais derrière tout le contenu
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
    const accentHex = getAccentColor();
    const accentRgb = hexToRgb(accentHex);
    const secondaryRgb = hexToRgb(CONFIG.secondaryColor);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let particles = [];
    let pulses = [];
    let animationId = null;

    const mouse = {
      x: null,
      y: null,
      active: false
    };

    class Particle {
      constructor(x, y, isTemporary = false) {
        this.x = x !== undefined ? x : Math.random() * width;
        this.y = y !== undefined ? y : Math.random() * height;
        const angle = Math.random() * Math.PI * 2;
        const speed = (Math.random() * 0.6 + 0.4) * CONFIG.baseSpeed * (isTemporary ? 2.2 : 1);
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.radius = isTemporary ? Math.random() * 1.5 + 1.5 : Math.random() * 1.8 + 1.2;
        this.isAccent = isTemporary || Math.random() < 0.35;
        this.isTemporary = isTemporary;
        this.life = isTemporary ? 1 : Infinity;
      }

      update() {
        this.x += this.vx;
        this.y += this.vy;

        // Légère attraction vers la souris
        if (mouse.active && !this.isTemporary) {
          const dx = mouse.x - this.x;
          const dy = mouse.y - this.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < CONFIG.mouseDistance && dist > 25) {
            this.x += (dx / dist) * 0.25;
            this.y += (dy / dist) * 0.25;
          }
        }

        // Rebond doux sur les bords
        if (this.x < 0 || this.x > width) this.vx *= -1;
        if (this.y < 0 || this.y > height) this.vy *= -1;

        this.x = Math.max(0, Math.min(width, this.x));
        this.y = Math.max(0, Math.min(height, this.y));

        if (this.isTemporary) {
          this.life -= 0.015;
        }
      }

      draw() {
        const alpha = this.isTemporary
          ? Math.max(0, this.life * CONFIG.nodeOpacity)
          : CONFIG.nodeOpacity;
        const rgb = this.isAccent ? accentRgb : secondaryRgb;

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
        ctx.fill();
      }
    }

    class ClickPulse {
      constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 6;
        this.maxRadius = 110;
        this.alpha = 0.55;
      }

      update() {
        this.radius += 2.6;
        this.alpha *= 0.94;
      }

      draw() {
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${accentRgb}, ${this.alpha})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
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

      if (particles.length === 0) {
        for (let i = 0; i < targetCount; i++) {
          particles.push(new Particle());
        }
      } else {
        // Ajuste le nombre de nœuds permanents lors du redimensionnement
        const permanent = particles.filter((p) => !p.isTemporary);
        const temp = particles.filter((p) => p.isTemporary);
        while (permanent.length < targetCount) permanent.push(new Particle());
        while (permanent.length > targetCount) permanent.pop();
        particles = permanent.concat(temp);
      }

      if (prefersReducedMotion) {
        renderFrame(false);
      }
    }

    function drawConnections() {
      const len = particles.length;
      for (let i = 0; i < len; i++) {
        const p1 = particles[i];

        // Liens entre nœuds proches
        for (let j = i + 1; j < len; j++) {
          const p2 = particles[j];
          const dx = p1.x - p2.x;
          const dy = p1.y - p2.y;
          const distSq = dx * dx + dy * dy;
          const maxDistSq = CONFIG.linkDistance * CONFIG.linkDistance;

          if (distSq < maxDistSq) {
            const dist = Math.sqrt(distSq);
            const fade = 1 - dist / CONFIG.linkDistance;
            const lifeFactor = Math.min(
              p1.isTemporary ? p1.life : 1,
              p2.isTemporary ? p2.life : 1
            );
            const alpha = fade * CONFIG.lineOpacity * lifeFactor;
            const rgb = p1.isAccent && p2.isAccent ? accentRgb : secondaryRgb;

            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }

        // Liens avec le curseur de la souris
        if (mouse.active) {
          const dx = p1.x - mouse.x;
          const dy = p1.y - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < CONFIG.mouseDistance) {
            const fade = 1 - dist / CONFIG.mouseDistance;
            const lifeFactor = p1.isTemporary ? p1.life : 1;
            const alpha = fade * CONFIG.mouseLineOpacity * lifeFactor;

            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.strokeStyle = `rgba(${accentRgb}, ${alpha})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }
      }
    }

    function renderFrame(shouldUpdate = true) {
      ctx.clearRect(0, 0, width, height);

      if (shouldUpdate) {
        for (let i = particles.length - 1; i >= 0; i--) {
          particles[i].update();
          if (particles[i].isTemporary && particles[i].life <= 0) {
            particles.splice(i, 1);
          }
        }

        for (let i = pulses.length - 1; i >= 0; i--) {
          pulses[i].update();
          if (pulses[i].alpha <= 0.02 || pulses[i].radius >= pulses[i].maxRadius) {
            pulses.splice(i, 1);
          }
        }
      }

      drawConnections();

      for (let i = 0; i < particles.length; i++) {
        particles[i].draw();
      }

      for (let i = 0; i < pulses.length; i++) {
        pulses[i].draw();
      }
    }

    function animate() {
      renderFrame(true);
      animationId = window.requestAnimationFrame(animate);
    }

    // Événements souris / tactile
    window.addEventListener('mousemove', (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    }, { passive: true });

    window.addEventListener('mouseleave', () => {
      mouse.active = false;
    });

    window.addEventListener('click', (e) => {
      if (prefersReducedMotion) return;
      pulses.push(new ClickPulse(e.clientX, e.clientY));
      for (let i = 0; i < CONFIG.clickBurstCount; i++) {
        particles.push(new Particle(e.clientX, e.clientY, true));
      }
    }, { passive: true });

    // Pause automatique quand l'onglet est caché (économise le CPU/batterie)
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
    if (!prefersReducedMotion) {
      animate();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
