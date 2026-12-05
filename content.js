(() => {
  "use strict";
  let angle = 0, lastKey = "", rotated = [], baseW = 0, baseH = 0;
  const saved = new Map();   // parent element -> original inline overflow/clip-path

  // On-screen button inside a closed shadow root
  const host = document.createElement("div");
  const root = host.attachShadow({ mode: "closed" });
  const btn = document.createElement("button");
  btn.textContent = "⟳ Rotate";
  btn.style.cssText =
    "position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
    "padding:8px 14px;border:0;border-radius:20px;background:#00a884;color:#fff;" +
    "font:14px sans-serif;cursor:pointer;display:none";
  btn.addEventListener("click", () => rotate(90));
  root.appendChild(btn);
  document.documentElement.appendChild(host);

  // true  = a full-screen overlay (the viewer) covers the chat UI
  // false = a text box is reachable, so no viewer is open
  // null  = can't tell
  function overlayCovering() {
    let seen = 0;
    for (const b of document.querySelectorAll(
      '[contenteditable="true"], input[type="text"], input:not([type])')) {
      const r = b.getBoundingClientRect();
      if (r.width < 20 || r.height < 10) continue;
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) continue;
      const top = document.elementFromPoint(x, y);
      if (!top || top === host) continue;
      seen++;
      const scope = b.parentElement?.parentElement?.parentElement || b;
      if (scope.contains(top)) return false;
    }
    return seen ? true : null;
  }

  // All picture layers stacked at one point. Sizes come from getBoundingClientRect
  // (what is drawn on screen), because WhatsApp stretches small images with CSS.
  function stackAt(x, y, cov) {
    const vw = innerWidth, vh = innerHeight;
    const group = [];
    let first = null, fr = null;
    for (const e of document.elementsFromPoint(x, y)) {
      if (!/^(IMG|VIDEO|CANVAS)$/.test(e.tagName)) continue;
      const r = e.getBoundingClientRect();
      const w = r.width, h = r.height;
      if (Math.max(w, h) < 200) continue;
      if (!first) {
        if (cov === null && (Math.max(w, h) < 450 || (h < vh * 0.55 && w < vw * 0.45))) return [];
        first = e; fr = r; group.push(e);
        continue;
      }
      if (Math.abs(w - fr.width) <= fr.width * 0.15 && Math.abs(h - fr.height) <= fr.height * 0.15 &&
          Math.abs(r.left - fr.left) <= fr.width * 0.1 && Math.abs(r.top - fr.top) <= fr.height * 0.1) {
        group.push(e);
      }
    }
    return group;
  }

  function viewerStack() {
    const cov = overlayCovering();
    if (cov === false) return [];
    for (const f of [0.5, 0.4, 0.6, 0.35, 0.3, 0.7]) {
      const g = stackAt(innerWidth / 2, innerHeight * f, cov);
      if (g.length) return g;
    }
    return [];
  }

  // Let the rotated image extend past its original box
  function unclip(el) {
    let p = el.parentElement;
    for (let i = 0; p && p !== document.body && i < 8; i++, p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (cs.overflow !== "visible" || cs.clipPath !== "none") {
        if (!saved.has(p)) saved.set(p, [p.style.overflow, p.style.clipPath]);
        p.style.setProperty("overflow", "visible", "important");
        p.style.setProperty("clip-path", "none", "important");
      }
    }
  }

  function reclip() {
    for (const [p, [o, c]] of saved) {
      p.style.removeProperty("overflow");
      p.style.removeProperty("clip-path");
      if (o) p.style.overflow = o;
      if (c) p.style.clipPath = c;
    }
    saved.clear();
  }

  function resetRotation() {
    for (const e of rotated) {
      e.style.removeProperty("rotate");
      e.style.removeProperty("scale");
    }
    rotated = [];
    angle = 0;
    lastKey = "";
    baseW = baseH = 0;
    reclip();
  }

  function rotate(step) {
    const group = viewerStack();
    if (!group.length) return;
    const el = group[0];
    const key = el.currentSrc || el.src || "";
    if (rotated.length && (rotated[0] !== el || key !== lastKey)) resetRotation();
    lastKey = key;
    for (const e of rotated) {
      if (!group.includes(e)) { e.style.removeProperty("rotate"); e.style.removeProperty("scale"); }
    }
    if (angle === 0) {                         // remember the upright on-screen size
      const r = el.getBoundingClientRect();
      baseW = r.width; baseH = r.height;
    }
    angle = (angle + step + 360) % 360;
    const sideways = angle % 180 !== 0;
    const s = sideways && baseW && baseH
      ? Math.min(innerHeight * 0.8 / baseW, innerWidth * 0.85 / baseH, 1.5)
      : 1;
    for (const g of group) {
      if (sideways) unclip(g);
      g.style.rotate = angle + "deg";
      g.style.scale = String(s);
    }
    if (!sideways) reclip();
    rotated = group;
  }

  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code !== "KeyR") return;
    const t = e.target;
    if (t instanceof HTMLElement &&
        (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (!viewerStack().length) return;
    e.preventDefault();
    rotate(e.shiftKey ? -90 : 90);
  }, true);

  setInterval(() => {
    if (document.hidden) return;
    const g = viewerStack();
    btn.style.display = g.length ? "block" : "none";
    if (!g.length) {
      if (rotated.length || saved.size) resetRotation();          // viewer closed
    } else if (rotated.length &&
               (rotated[0] !== g[0] || (g[0].currentSrc || g[0].src || "") !== lastKey)) {
      resetRotation();                                             // switched image
    }
  }, 1000);
})();