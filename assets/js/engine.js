/* Small timeline engine. Every figure is a pure function draw(t) of its own time in seconds,
   so it can be played, scrubbed, replayed, or shown as a still. */
window.RSD = (() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const EASE = {
    lin: p => p,
    out: p => 1 - (1 - p) ** 3,
    io: p => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2),
    back: p => { const c = 1.4; return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2; },
  };
  const seg = (t, a, b, e = 'io') => EASE[e](clamp((t - a) / (b - a)));
  const fmt = n => Math.round(n).toLocaleString('en-US');

  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs = {}, parent, text) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  };
  const set = (n, attrs) => { for (const k in attrs) n.setAttribute(k, attrs[k]); };
  const el = (tag, cls, parent, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    if (parent) parent.appendChild(n);
    return n;
  };
  const poly = pts => pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(2) + ' ' + p[1].toFixed(2)).join('');

  const IC = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
    again: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.4-5.3"/><path d="M4.5 4v4.2h4.2"/></svg>',
  };

  const figs = {};

  /* Every figure loops: the last frame rests, then the figure runs back to its start (or fades over) and plays again.
     opt: dur, draw(t), still (time shown when motion is reduced), bar (append controls to this element, null for none),
     fade (this element fades over at the restart), rest (seconds the last frame stays) */
  const REST = 2.6, BACK = 0.9;
  function player(id, root, opt) {
    const P = { id, dur: opt.dur, t: 0, playing: false, started: false, back: false, runs: 0 };
    let raf = 0, last = null, inView = false, autoPaused = false, idle = 0;

    const bar = el('div', 'tl' + (opt.dark ? ' dark' : ''));
    const btn = el('button', 'tl-btn', bar); btn.type = 'button';
    const range = el('input', 'scrub', bar);
    Object.assign(range, { type: 'range', min: 0, max: 1000, step: 1, value: 0 });
    range.setAttribute('aria-label', (opt.label || 'Animation') + ' position');
    if (opt.bar !== null) (opt.bar || root).appendChild(bar);
    P.bar = bar;

    function chrome() {
      const end = P.t >= P.dur - 1e-3;
      const state = P.playing ? 'pause' : end ? 'again' : 'play';
      if (btn.dataset.s !== state) {
        btn.dataset.s = state;
        btn.innerHTML = IC[state];
        btn.setAttribute('aria-label', { pause: 'Pause', again: 'Replay', play: 'Play' }[state] + ': ' + (opt.label || 'animation'));
      }
      const f = P.t / P.dur;
      range.value = Math.round(f * 1000);
      range.style.setProperty('--p', (f * 100).toFixed(2) + '%');
    }
    const veil = v => { if (opt.fade) opt.fade.style.opacity = v; };
    const calm = () => { P.back = false; idle = 0; veil(''); };
    P.draw = () => { opt.draw(P.t, P); chrome(); };
    P.seek = t => { calm(); P.t = clamp(t, 0, P.dur); P.draw(); };
    P.frac = f => { P.pause(); P.seek(f * P.dur); };
    function tick(ts) {
      if (!P.playing) return;
      const dt = last == null ? 0 : Math.min(0.06, (ts - last) / 1000);
      last = ts;
      if (!P.back && P.t < P.dur) {
        P.t = Math.min(P.dur, P.t + dt); P.draw();
        if (opt.fade && P.runs) veil(P.t < 0.4 ? P.t / 0.4 : '');
        if (P.t >= P.dur) { P.runs++; idle = 0; if (reduce) { P.playing = false; chrome(); return; } }
      } else {
        idle += dt;
        const p = clamp((idle - (opt.rest ?? REST)) / BACK);
        if (p > 0) {
          P.back = true;
          if (opt.fade) veil(1 - clamp(p * 2.2)); else { P.t = P.dur * (1 - EASE.io(p)); P.draw(); }
          if (p >= 1) { P.back = false; idle = 0; P.t = 0; P.draw(); }
        }
      }
      raf = requestAnimationFrame(tick);
    }
    P.play = () => {
      calm();
      if (P.t >= P.dur - 1e-3) P.t = 0;
      P.started = true; P.playing = true; last = null; autoPaused = false;
      cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); P.draw();
    };
    P.pause = () => { P.playing = false; calm(); cancelAnimationFrame(raf); chrome(); };
    P.user = () => { P.started = true; autoPaused = false; };

    btn.addEventListener('click', () => (P.playing ? P.pause() : P.play()));
    range.addEventListener('input', () => { const f = range.value / 1000; P.user(); P.pause(); P.seek(f * P.dur); });   // read first: pause() redraws the bar

    // starts when the figure reaches the middle of the screen, pauses while it is away
    new IntersectionObserver(es => {
      inView = es[es.length - 1].isIntersecting;
      if (inView) {
        if (!P.started && !reduce) P.play();
        else if (autoPaused) P.play();
      } else if (P.playing) { P.pause(); autoPaused = true; }
    }, { rootMargin: opt.margin || '-24% 0px -24% 0px' }).observe(opt.watch || root);

    P.t = reduce ? (opt.still ?? P.dur) : 0;
    if (reduce) P.started = true;
    figs[id] = P;
    return P;
  }

  /* redraw at the real pixel size, so text never scales */
  function sized(node, fn) {
    let w0 = 0;
    const ro = new ResizeObserver(() => {
      const w = Math.round(node.clientWidth);
      if (w && w !== w0) { w0 = w; fn(w); }
    });
    ro.observe(node);
    const w = Math.round(node.clientWidth);
    if (w) { w0 = w; fn(w); }
  }

  return { reduce, clamp, lerp, seg, EASE, fmt, svg, set, el, poly, player, sized, figs, IC };
})();

/* section links, table hints */
(() => {
  const links = [...document.querySelectorAll('.section-links a')];
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) links.forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + (e.target.dataset.nav || e.target.id)));
  }), { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('main > section[id]').forEach(s => io.observe(s));
  // wide tables scroll inside their card on small screens; say so while there is more to see
  document.querySelectorAll('.tablecard').forEach(c => {
    const hint = RSD.el('p', 'swipe', null, 'Swipe the table to see every column <svg viewBox="0 0 26 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 6h23M19 1.500 24 6l-5 4.500"/></svg>');
    c.before(hint);
    const upd = () => { const over = c.scrollWidth > c.clientWidth + 2; c.classList.toggle('over', over); hint.classList.toggle('on', over); if (over) c.tabIndex = 0; else c.removeAttribute('tabindex'); };
    new ResizeObserver(upd).observe(c); upd();
  });
})();
