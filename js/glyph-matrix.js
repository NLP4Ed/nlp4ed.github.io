// subtle animated glyph matrix canvas anchored to the bottom of the page
(function () {
  const GLYPHS = "01\u00b7\u2022+*/\\<>=";
  const CELL_SIZE = 15;
  const MUTATION_RATE = 0.035;
  const INTERVAL_MS = 100;
  const COLOR_RGB = "51, 65, 85";
  const COLOR_ALPHA = 0.85;

  function initGlyphMatrix() {
    const host = document.getElementById("glyph-matrix-bg");
    if (!host) return;

    const canvas = document.createElement("canvas");
    canvas.className = "glyph-matrix-canvas";
    canvas.setAttribute("aria-hidden", "true");
    host.appendChild(canvas);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reducedMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let cols = 0;
    let rows = 0;
    let cells = [];
    let alphas = [];
    let lastTick = 0;
    let rafId = 0;

    function resize() {
      const dpr = window.devicePixelRatio || 1;
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;

      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.max(1, Math.floor(w / CELL_SIZE));
      rows = Math.ceil(h / CELL_SIZE);

      const total = cols * rows;
      cells = new Array(total);
      alphas = new Array(total);
      for (let i = 0; i < total; i += 1) {
        cells[i] = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        alphas[i] = 0.14 + Math.random() * 0.48;
      }
    }

    function draw() {
      const w = host.clientWidth;
      const h = host.clientHeight;
      ctx.clearRect(0, 0, w, h);

      ctx.font = `${CELL_SIZE - 2}px 'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.textBaseline = "top";

      for (let y = 0; y < rows; y += 1) {
        // fade gently upward so top edge dissolves into the page background
        const verticalFade = rows > 1 ? Math.pow(y / (rows - 1), 0.95) : 1;
        for (let x = 0; x < cols; x += 1) {
          const i = y * cols + x;
          const a = alphas[i] * verticalFade * COLOR_ALPHA;
          if (a < 0.01) continue;
          ctx.fillStyle = `rgba(${COLOR_RGB}, ${a.toFixed(3)})`;
          ctx.fillText(cells[i], x * CELL_SIZE, y * CELL_SIZE);
        }
      }
    }

    function tick(now) {
      if (!document.hidden && now - lastTick >= INTERVAL_MS) {
        lastTick = now;
        const total = cols * rows;
        const mutations = Math.max(1, Math.floor(total * MUTATION_RATE));
        for (let n = 0; n < mutations; n += 1) {
          const i = Math.floor(Math.random() * total);
          cells[i] = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
          alphas[i] = 0.14 + Math.random() * 0.48;
        }
        draw();
      }
      rafId = requestAnimationFrame(tick);
    }

    resize();
    draw();
    if (!reducedMotion) {
      rafId = requestAnimationFrame(tick);
    }

    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => {
        resize();
        draw();
      });
      ro.observe(host);
    } else {
      window.addEventListener(
        "resize",
        () => {
          resize();
          draw();
        },
        { passive: true }
      );
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initGlyphMatrix);
  } else {
    initGlyphMatrix();
  }
})();
