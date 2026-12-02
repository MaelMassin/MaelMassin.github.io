/**
 * Portfolio de Maël Massin — Moteur d'Animations & Interactions v3.0
 */
(function () {
  "use strict";

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouchDevice = window.matchMedia("(hover: none)").matches || navigator.maxTouchPoints > 0;

  /* -----------------------------------------------------------
   * 1. Preloader cinématique rapide
   * ----------------------------------------------------------- */
  function hidePreloader() {
    const preloader = document.querySelector("#preloader");
    if (!preloader || preloader.classList.contains("loaded")) return;
    preloader.classList.add("loaded");
    setTimeout(() => preloader.remove(), 600);
  }
  window.addEventListener("load", () => setTimeout(hidePreloader, 220));
  setTimeout(hidePreloader, 1800); // Sécurité si une ressource externe est lente

  /* -----------------------------------------------------------
   * 2. Barre de progression de scroll
   * ----------------------------------------------------------- */
  let progressBar = document.querySelector(".scroll-progress-bar");
  if (!progressBar) {
    progressBar = document.createElement("div");
    progressBar.className = "scroll-progress-bar";
    document.body.prepend(progressBar);
  }

  function updateScrollUI() {
    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? Math.min(100, (scrollTop / docHeight) * 100) : 0;
    progressBar.style.width = pct + "%";

    // Header scrolled state
    if (scrollTop > 60) {
      document.body.classList.add("scrolled");
    } else {
      document.body.classList.remove("scrolled");
    }

    // Scroll top button
    const scrollTopBtn = document.querySelector(".scroll-top");
    if (scrollTopBtn) {
      scrollTopBtn.classList.toggle("active", scrollTop > 220);
    }
  }

  window.addEventListener("scroll", updateScrollUI, { passive: true });
  window.addEventListener("load", updateScrollUI);

  /* -----------------------------------------------------------
   * 3. Menu Mobile & Scroll Top
   * ----------------------------------------------------------- */
  const mobileNavToggleBtn = document.querySelector(".mobile-nav-toggle");
  function toggleMobileNav() {
    document.body.classList.toggle("mobile-nav-active");
    if (mobileNavToggleBtn) {
      mobileNavToggleBtn.classList.toggle("bi-list");
      mobileNavToggleBtn.classList.toggle("bi-x");
    }
  }
  if (mobileNavToggleBtn) {
    mobileNavToggleBtn.addEventListener("click", toggleMobileNav);
  }

  document.querySelectorAll(".navmenu a").forEach((link) => {
    link.addEventListener("click", () => {
      if (document.body.classList.contains("mobile-nav-active")) {
        toggleMobileNav();
      }
    });
  });

  const scrollTopBtn = document.querySelector(".scroll-top");
  if (scrollTopBtn) {
    scrollTopBtn.addEventListener("click", (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  /* -----------------------------------------------------------
   * 4. Navmenu Scrollspy
   * ----------------------------------------------------------- */
  const navLinks = document.querySelectorAll(".navmenu a[href*='#']");
  function navmenuScrollspy() {
    const pos = window.scrollY + 220;
    navLinks.forEach((link) => {
      const hashIndex = link.href.indexOf("#");
      if (hashIndex === -1) return;
      const hash = link.href.slice(hashIndex);
      if (hash.length <= 1) return;
      const section = document.querySelector(hash);
      if (!section) return;
      if (pos >= section.offsetTop && pos <= section.offsetTop + section.offsetHeight) {
        navLinks.forEach((l) => l.classList.remove("active"));
        link.classList.add("active");
      }
    });
  }
  window.addEventListener("scroll", navmenuScrollspy, { passive: true });
  window.addEventListener("load", navmenuScrollspy);

  /* -----------------------------------------------------------
   * 5. Cursor Ambient Aura & Card Spotlight + 3D Tilt
   * ----------------------------------------------------------- */
  if (!prefersReducedMotion && !isTouchDevice) {
    const aura = document.createElement("div");
    aura.className = "cursor-aura";
    document.body.appendChild(aura);

    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight / 2;
    let curX = targetX;
    let curY = targetY;
    let auraVisible = false;

    window.addEventListener("mousemove", (e) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (!auraVisible) {
        auraVisible = true;
        aura.style.opacity = "1";
      }
    }, { passive: true });

    document.addEventListener("mouseleave", () => {
      auraVisible = false;
      aura.style.opacity = "0";
    });

    function animateAura() {
      curX += (targetX - curX) * 0.14;
      curY += (targetY - curY) * 0.14;
      aura.style.left = curX + "px";
      aura.style.top = curY + "px";
      requestAnimationFrame(animateAura);
    }
    requestAnimationFrame(animateAura);

    // Spotlight on cards
    const spotlightSelectors = ".profile-card, .portfolio-card, .exp-card, .timeline-content";
    document.querySelectorAll(spotlightSelectors).forEach((card) => {
      card.addEventListener("mousemove", (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        card.style.setProperty("--mouse-x", x + "px");
        card.style.setProperty("--mouse-y", y + "px");
      });
    });

    // Subtle 3D Tilt on marked elements
    document.querySelectorAll("[data-tilt]").forEach((el) => {
      el.addEventListener("mousemove", (e) => {
        const rect = el.getBoundingClientRect();
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        const maxTilt = parseFloat(el.getAttribute("data-tilt-max") || "7");
        el.style.transform = `perspective(1000px) rotateX(${(-py * maxTilt).toFixed(2)}deg) rotateY(${(px * maxTilt).toFixed(2)}deg) translateY(-6px)`;
      });

      el.addEventListener("mouseleave", () => {
        el.style.transform = "";
      });
    });
  }

  /* -----------------------------------------------------------
   * 6. Scroll Reveal Observer + Stagger
   * ----------------------------------------------------------- */
  const revealTargets = document.querySelectorAll(
    ".reveal-up, .section-title, .profile-card, .exp-card, .timeline-item, .portfolio-card, .ac-list-btn, .ac-section"
  );

  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    revealTargets.forEach((el) => {
      if (!el.classList.contains("reveal-up")) {
        el.classList.add("reveal-up");
      }
    });

    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revealObserver.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: "0px 0px -40px 0px" }
    );

    const revealVisibleInViewport = () => {
      const triggerY = window.innerHeight * 0.96;
      revealTargets.forEach((el) => {
        if (el.classList.contains("is-visible")) return;
        const rect = el.getBoundingClientRect();
        if (rect.top <= triggerY) {
          el.classList.add("is-visible");
          revealObserver.unobserve(el);
        }
      });
    };

    revealTargets.forEach((el, index) => {
      // Stagger discret par groupe
      const delay = (index % 4) * 70;
      el.style.transitionDelay = delay + "ms";
      revealObserver.observe(el);
    });

    window.addEventListener("scroll", revealVisibleInViewport, { passive: true });
    window.addEventListener("load", revealVisibleInViewport);
  } else {
    revealTargets.forEach((el) => el.classList.add("is-visible"));
  }

  /* -----------------------------------------------------------
   * 7. Barres de Compétences Animées au Scroll
   * ----------------------------------------------------------- */
  const skillBars = document.querySelectorAll(".progress-bar[data-width]");
  if (skillBars.length > 0) {
    const animateSkill = (bar) => {
      const target = bar.getAttribute("data-width") || "0%";
      bar.style.width = target;
      const item = bar.closest(".skill-item");
      const percentEl = item ? item.querySelector(".skill-percent") : null;
      const targetNum = parseInt(target, 10);
      if (percentEl && !isNaN(targetNum) && !prefersReducedMotion) {
        let current = 0;
        const step = Math.max(1, Math.ceil(targetNum / 28));
        const timer = setInterval(() => {
          current += step;
          if (current >= targetNum) {
            current = targetNum;
            clearInterval(timer);
          }
          percentEl.textContent = current + "%";
        }, 28);
      }
    };

    if ("IntersectionObserver" in window) {
      const skillObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              animateSkill(entry.target);
              skillObserver.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.3 }
      );
      skillBars.forEach((bar) => {
        bar.style.width = "0%";
        skillObserver.observe(bar);
      });
    } else {
      skillBars.forEach(animateSkill);
    }
  }

  /* -----------------------------------------------------------
   * 8. Compteurs Animés (Hero Metrics)
   * ----------------------------------------------------------- */
  document.querySelectorAll("[data-count-to]").forEach((el) => {
    const target = parseInt(el.getAttribute("data-count-to"), 10);
    const suffix = el.getAttribute("data-count-suffix") || "";
    if (isNaN(target) || prefersReducedMotion) {
      el.textContent = target + suffix;
      return;
    }
    let val = 0;
    const duration = 900;
    const startTime = performance.now();
    function stepCount(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      val = Math.round(eased * target);
      el.textContent = val + suffix;
      if (progress < 1) requestAnimationFrame(stepCount);
    }
    requestAnimationFrame(stepCount);
  });

  /* -----------------------------------------------------------
   * 9. Cyber Scramble Effect sur [data-scramble]
   * ----------------------------------------------------------- */
  const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&*";
  function scrambleText(el) {
    if (prefersReducedMotion) return;
    const original = el.getAttribute("data-original") || el.textContent;
    el.setAttribute("data-original", original);
    let iteration = 0;
    const interval = setInterval(() => {
      el.textContent = original
        .split("")
        .map((ch, idx) => {
          if (ch === " ") return " ";
          if (idx < iteration) return original[idx];
          return CHARS[Math.floor(Math.random() * CHARS.length)];
        })
        .join("");
      iteration += 0.6;
      if (iteration >= original.length) {
        el.textContent = original;
        clearInterval(interval);
      }
    }, 26);
  }

  document.querySelectorAll("[data-scramble]").forEach((el) => {
    setTimeout(() => scrambleText(el), 350);
    el.addEventListener("mouseenter", () => scrambleText(el));
  });

  /* -----------------------------------------------------------
   * 10. Init Typed.js & AOS si présents
   * ----------------------------------------------------------- */
  window.addEventListener("load", () => {
    if (typeof AOS !== "undefined") {
      AOS.init({
        duration: 700,
        easing: "ease-out-cubic",
        once: true,
        mirror: false
      });
    }

    const selectTyped = document.querySelector(".typed");
    if (selectTyped && typeof Typed !== "undefined") {
      const raw = selectTyped.getAttribute("data-typed-items") || "";
      const strings = raw.split(",").map((s) => s.trim()).filter(Boolean);
      if (strings.length > 0) {
        new Typed(".typed", {
          strings,
          loop: true,
          typeSpeed: 65,
          backSpeed: 35,
          backDelay: 2100
        });
      }
    }
  });

  /* -----------------------------------------------------------
   * 11. Lightbox automatique sur les images de preuves & rendus
   * ----------------------------------------------------------- */
  const zoomableImages = document.querySelectorAll(".proof-placeholder img, .zoomable-media");
  if (zoomableImages.length > 0) {
    const modal = document.createElement("div");
    modal.className = "img-lightbox-modal";
    modal.innerHTML = `
      <button class="img-lightbox-close" aria-label="Fermer">&times;</button>
      <img src="" alt="Aperçu agrandi">
    `;
    document.body.appendChild(modal);

    const modalImg = modal.querySelector("img");
    const closeBtn = modal.querySelector(".img-lightbox-close");

    const closeModal = () => modal.classList.remove("open");
    closeBtn.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeModal();
    });

    zoomableImages.forEach((img) => {
      img.style.cursor = "zoom-in";
      img.addEventListener("click", (e) => {
        e.stopPropagation();
        modalImg.src = img.src;
        modalImg.alt = img.alt || "Aperçu";
        modal.classList.add("open");
      });
    });
  }

  /* -----------------------------------------------------------
   * 12. Rendre toute la zone image des cartes portfolio cliquable
   * ----------------------------------------------------------- */
  document.querySelectorAll(".portfolio-card .portfolio-image-container").forEach((box) => {
    const link = box.querySelector(".portfolio-actions a[href]");
    if (!link) return;
    box.style.cursor = "pointer";
    box.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      window.location.href = link.getAttribute("href");
    });
  });
})();
