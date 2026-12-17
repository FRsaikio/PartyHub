/* PartyHub — couche 3D (script classique, chargé après partyhub-fx.js).
   - Inclinaison : les éléments 3D suivent la souris ou le doigt (variables --rx / --ry, reflet --gx / --gy).
   - Logo en relief : le logo est découpé en pièces posées à différentes profondeurs.
   - Scène : la page entière (logo, titre, décor) suit la souris, ou l'inclinaison du téléphone.
   - Apparitions : les cartes arrivent du fond de l'écran quand elles entrent dans la vue.
   Tout reste en CSS (transformations GPU) : rien de lourd pour les téléphones.
   Avec « réduire les animations », rien n'est activé (la page garde son rendu à plat). */
(() => {
  const root = document.documentElement;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  root.classList.add("has-3d");

  // Ce qui s'incline sous le curseur / le doigt, et de combien de degrés au maximum
  const TILT = [
    [".game-card", 16],
    [".ph-brand-logo", 28],
    [".mode-card", 12],
    [".v22-stat-card", 10],
    [".profile-card", 5],
    [".stat-chip", 14],
    [".question-card", 5],
    ["[data-tilt]", 10]
  ];
  // Grandes cartes pleines de boutons : inclinaison à la souris seulement (au doigt, on joue)
  const MOUSE_ONLY = ".question-card, .profile-card";
  const SELECTOR = TILT.map(([s]) => s).join(",");
  const strengthOf = el => (TILT.find(([s]) => el.matches(s)) || [0, 10])[1];

  function setTilt(el, x, y) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const px = Math.min(1, Math.max(0, (x - r.left) / r.width));
    const py = Math.min(1, Math.max(0, (y - r.top) / r.height));
    const k = strengthOf(el);
    el.style.setProperty("--rx", `${((0.5 - py) * k).toFixed(2)}deg`);
    el.style.setProperty("--ry", `${((px - 0.5) * k).toFixed(2)}deg`);
    el.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
  }

  function resetTilt(el) {
    el.classList.remove("is-tilting", "is-pressed");
    el.style.removeProperty("--rx");
    el.style.removeProperty("--ry");
  }

  let current = null;
  let frame = 0;
  let last = null;

  document.addEventListener("pointermove", event => {
    last = event;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const e = last;
      // Scène : toute la page suit légèrement la souris (souris seulement, le doigt sert à défiler)
      if (e.pointerType === "mouse") {
        root.style.setProperty("--sx", ((e.clientX / innerWidth) - 0.5).toFixed(3));
        root.style.setProperty("--sy", ((e.clientY / innerHeight) - 0.5).toFixed(3));
      }
      const el = e.target instanceof Element ? e.target.closest(SELECTOR) : null;
      if (current && current !== el) resetTilt(current);
      current = el;
      if (!el || (e.pointerType !== "mouse" && !el.classList.contains("is-pressed"))) return;
      el.classList.add("is-tilting");
      setTilt(el, e.clientX, e.clientY);
    });
  }, { passive: true });

  document.addEventListener("pointerleave", () => { if (current) resetTilt(current); current = null; });

  // Au doigt : la carte touchée avance vers toi et penche vers le doigt, puis revient en place
  document.addEventListener("pointerdown", event => {
    const el = event.target instanceof Element ? event.target.closest(SELECTOR) : null;
    if (!el || (event.pointerType !== "mouse" && el.matches(MOUSE_ONLY))) return;
    el.classList.add("is-pressed", "is-tilting");
    setTilt(el, event.clientX, event.clientY);
    current = el;
  }, { passive: true });

  const release = () => {
    document.querySelectorAll(".is-pressed").forEach(el => {
      el.classList.remove("is-pressed");
      if (matchMedia("(hover: none)").matches) resetTilt(el);
    });
  };
  document.addEventListener("pointerup", release, { passive: true });
  document.addEventListener("pointercancel", release, { passive: true });

  // ---------- Inclinaison du téléphone (gyroscope) ----------
  // Android : direct. iPhone : il faut une autorisation, demandée quand on touche le logo.
  let gyroOn = false;
  function onOrientation(e) {
    if (e.gamma == null || e.beta == null) return;
    const gx = Math.max(-1, Math.min(1, e.gamma / 30));
    const gy = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
    root.style.setProperty("--sx", (gx / 2).toFixed(3));
    root.style.setProperty("--sy", (gy / 2).toFixed(3));
  }
  function startGyro() {
    if (gyroOn || typeof DeviceOrientationEvent === "undefined") return;
    gyroOn = true;
    addEventListener("deviceorientation", onOrientation, { passive: true });
  }
  if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission !== "function") {
    startGyro();
  }

  // ---------- Logo en relief ----------
  const LOGO_LAYERS = [
    // [classe, profondeur en px, contenu SVG (viewBox 512)]
    ["ph3d-plate", 0, `<rect width="512" height="512" rx="120" fill="url(#ph3dPlate)"/><rect x="8" y="8" width="496" height="496" rx="112" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="4"/>`],
    ["ph3d-ring", 14, `<circle cx="256" cy="256" r="194" fill="none" stroke="url(#ph3dG)" stroke-width="20"/>`],
    ["ph3d-glass", 30, `<path d="M168 160h176l-22 75c-11 39-34 70-66 86-32-16-55-47-66-86l-22-75z" fill="rgba(139,92,246,.18)" stroke="url(#ph3dG)" stroke-width="22" stroke-linejoin="round"/><path d="M256 321v56m-62 0h124" stroke="url(#ph3dG)" stroke-width="24" stroke-linecap="round" fill="none"/>`],
    ["ph3d-play", 48, `<path d="M236 218l86 49-86 49z" fill="#fff"/>`],
    ["ph3d-bubbles", 62, `<circle cx="346" cy="136" r="14" fill="#22d3ee"/><circle cx="374" cy="104" r="8" fill="#ff3b81"/><circle cx="318" cy="96" r="5" fill="#fff"/>`]
  ];
  const DEFS = `<defs><linearGradient id="ph3dG" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#ff3b81"/><stop offset=".52" stop-color="#8b5cf6"/><stop offset="1" stop-color="#22d3ee"/></linearGradient><radialGradient id="ph3dPlate" cx=".3" cy=".25" r="1"><stop stop-color="#1d1340"/><stop offset=".6" stop-color="#0a0820"/><stop offset="1" stop-color="#050816"/></radialGradient></defs>`;

  function buildLogo(host) {
    if (host.dataset.ph3d) return;
    host.dataset.ph3d = "1";
    const outer = document.createElement("div");
    outer.className = "ph3d-body";
    const body = document.createElement("div");
    body.className = "ph3d-idle";
    outer.appendChild(body);
    // Épaisseur de la plaque : quelques tranches empilées derrière
    for (let i = 1; i <= 7; i++) {
      const slab = document.createElement("i");
      slab.className = "ph3d-slab";
      slab.style.setProperty("--z", `${-i * 2}px`);
      body.appendChild(slab);
    }
    LOGO_LAYERS.forEach(([cls, z, svg], index) => {
      const layer = document.createElement("div");
      layer.className = `ph3d-layer ${cls}`;
      layer.style.setProperty("--z", `${z}px`);
      layer.innerHTML = `<svg viewBox="0 0 512 512" aria-hidden="true">${index === 0 ? DEFS : ""}${svg}</svg>`;
      body.appendChild(layer);
    });
    const shine = document.createElement("i");
    shine.className = "ph3d-shine";
    body.appendChild(shine);
    host.appendChild(outer);
    host.addEventListener("click", () => {
      // iPhone : toucher le logo active l'inclinaison au gyroscope
      if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function" && !gyroOn) {
        DeviceOrientationEvent.requestPermission().then(state => { if (state === "granted") startGyro(); }).catch(() => {});
      }
      host.classList.remove("ph3d-spin");
      void host.offsetWidth;
      host.classList.add("ph3d-spin");
      window.PartyHubFX?.sounds?.win?.();
    });
  }

  // ---------- Textes extrudés (titre, code de la room) ----------
  function syncExtrude(el) {
    const sync = () => { if (el.dataset.text !== el.textContent) el.dataset.text = el.textContent; };
    sync();
    new MutationObserver(sync).observe(el, { childList: true, characterData: true, subtree: true });
  }

  // ---------- Décor : formes néon à différentes profondeurs ----------
  function buildScene() {
    // Page intégrée dans la TV : la TV a déjà son propre décor
    if (document.querySelector(".ph3d-scene") || new URLSearchParams(location.search).has("embed")) return;
    const scene = document.createElement("div");
    scene.className = "ph3d-scene";
    scene.setAttribute("aria-hidden", "true");
    const shapes = [
      ["ring", 8, 18, -300], ["tri", 84, 12, -200], ["dot", 70, 32, -80], ["ring", 90, 64, -380],
      ["cross", 12, 58, -160], ["dot", 22, 84, -260], ["tri", 60, 88, -420], ["cross", 46, 8, -340],
      ["dot", 36, 46, -500], ["ring", 66, 4, -120]
    ];
    shapes.forEach(([kind, x, y, z], i) => {
      const s = document.createElement("i");
      s.className = `ph3d-shape ph3d-${kind}`;
      s.style.cssText = `left:${x}%;top:${y}%;--z:${z}px;--d:${(i * 1.7).toFixed(1)}s`;
      scene.appendChild(s);
    });
    document.body.prepend(scene);
  }

  // ---------- Apparitions depuis le fond ----------
  const reveal = "IntersectionObserver" in window ? new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("ph3d-in");
      reveal.unobserve(entry.target);
    });
  }, { threshold: 0.12 }) : null;

  function watchReveal() {
    if (!reveal) return;
    document.querySelectorAll(".game-card, .home-grid > *, .v22-stat-card").forEach((el, i) => {
      if (el.dataset.ph3dReveal) return;
      el.dataset.ph3dReveal = "1";
      el.classList.add("ph3d-reveal");
      el.style.setProperty("--i", String(i % 6));
      reveal.observe(el);
    });
    // Filet de sécurité : rien ne doit rester invisible
    setTimeout(() => document.querySelectorAll(".ph3d-reveal:not(.ph3d-in)").forEach(el => el.classList.add("ph3d-in")), 2500);
  }

  function boot() {
    document.querySelectorAll(".ph-brand-logo").forEach(buildLogo);
    document.querySelectorAll(".hero h1, #roomCodeDisplay, #tvRoomCode, .game-header h2, [data-extrude]").forEach(syncExtrude);
    buildScene();
    watchReveal();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
