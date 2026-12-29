/* Data figures and close-ups. Numbers are the paper's; curves come from assets/data. */
(() => {
  const { clamp, lerp, seg, svg, set, el, poly, player, sized, fmt, reduce, IC } = RSD;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  // data comes from plain scripts, so the page also runs when index.html is opened straight from disk
  const load = k => window.RSD_DATA && RSD_DATA[k] ? Promise.resolve(RSD_DATA[k]) : Promise.reject(new Error('assets/data/' + k + '.js is missing'));

  /* ---------- hero: one turn of thinking, one square per 10 tokens ---------- */
  {
    const root = $('#fig-hero-infer'), rows = $$('.htok', root), n = [367, 923], cnt = rows.map(r => $('.n b', r));
    const sq = rows.map((r, i) => [...Array(Math.round(n[i] / 10))].map(() => el('i', '', $('.sq', r))));
    player('hero-infer', root, {
      dur: 6.4, label: 'Thinking tokens', margin: '0px', bar: null,
      draw(t) {
        const k = clamp((t - 0.5) / 5) * 923;   // both turns think at the same pace, each count stops at its own length
        rows.forEach((r, i) => {
          const v = Math.min(k, n[i]), on = Math.round(v / 10);
          cnt[i].textContent = fmt(v);
          sq[i].forEach((s, j) => s.classList.toggle('on', j < on));
          r.classList.toggle('done', k >= n[i]);
        });
      },
    });
  }
  /* ---------- training compute, hero card and full evaluation: one clock, success appears when a run has spent its compute ---------- */
  [['hero-train', '.hbar'], ['compute', '.crow']].forEach(([id, sel]) => {
    const root = $('#fig-' + id), rows = $$(sel, root);
    // bar length: the exact GPU-hours (thousands) in data-k where the label is rounded (4k+), otherwise the number printed on the bar
    const v = rows.map(r => parseFloat($('.tr', r).dataset.k || $('.tr b', r).textContent.replace(/^\D+/, ''))), full = Math.max(...v);
    rows.forEach((r, i) => { const b = $('.tr b', r); b.classList.toggle('out', v[i] < full); if (v[i] < full) b.style.left = v[i] / full * 100 + '%'; });
    player(id, root, {
      dur: 6.4, label: 'Training compute', ...(id === 'hero-train' ? { margin: '0px', bar: null } : { bar: root }),
      draw(t) {
        const k = clamp((t - 0.5) / 5) * full;
        rows.forEach((r, i) => { $('i', r).style.width = Math.min(k, v[i]) / full * 100 + '%'; r.classList.toggle('done', k >= v[i]); });
      },
    });
  });

  /* ---------- robustness: the bars grow row by row, the numbers ride at their ends ---------- */
  {
    const root = $('#fig-robust'), bars = $$('.rb', root).map((n, i) => [$('i', n), parseFloat(n.style.getPropertyValue('--v')), 0.15 + 0.08 * (i >> 1)]);
    player('robust', root, {
      dur: 2.8, rest: 9, label: 'Robustness', bar: root,
      draw(t) { bars.forEach(([b, v, a]) => { b.style.width = v * seg(t, a, a + 1.3, 'out') + '%'; }); },
    });
  }

  /* ---------- one pause button for the robot video and the two hero cards ---------- */
  {
    const media = $('.hero-media'), vid = $('video', media), two = [RSD.figs['hero-infer'], RSD.figs['hero-train']];
    const b = el('button', 'hero-pause', media); b.type = 'button';
    const face = () => { const on = !vid.paused; b.innerHTML = IC[on ? 'pause' : 'play']; b.setAttribute('aria-label', (on ? 'Pause' : 'Play') + ' the animations at the top'); };
    if (reduce) { vid.autoplay = false; vid.pause(); }
    b.addEventListener('click', () => {
      const on = vid.paused;
      if (on) vid.play().catch(() => {}); else vid.pause();
      two.forEach(f => { f.user(); if (on) f.play(); else f.pause(); });
    });
    vid.addEventListener('play', face); vid.addEventListener('pause', face);
    face();
  }

  /* ---------- Trajectory reward ---------- */
  {
    const root = $('#fig-traj'), slot = $('.fig-slot', root);
    // bowl centre in the front view during a real successful rollout (768 px frame), from grasp to release
    const TEACH = [[405, 469], [409.1, 467.3], [413.8, 460.4], [414.7, 442.7], [415.4, 424.6], [416, 406], [416.5, 389.7], [416.8, 377.5], [417.1, 368.5], [417.4, 360.1], [417.8, 353.5], [421.8, 352.3], [442.2, 361.5], [461.3, 368.5], [477, 373.6], [489.3, 377.4], [498.5, 380.4], [507.3, 383.4], [516.6, 388.7], [539.3, 408.7], [560.4, 423.9], [578.2, 434.8], [592.7, 442.8], [604.2, 448.9], [613.3, 453.5], [620.4, 456.9], [625.3, 462.7], [625.4, 483.5], [624.5, 501.9], [623.7, 515.3], [623, 525], [622.4, 531.9], [621.8, 536.9], [621.3, 540.6], [620.7, 543.9], [620.3, 545.6], [619.9, 547.7]];
    const STUD = [[405, 469], [409, 430], [416, 396], [440, 386], [478, 392], [512, 410], [538, 432], [548, 452]];   // example
    const chaikin = (p, k = 2) => { for (; k--;) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1]; o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } o.push(p[p.length - 1]); p = o; } return p; };
    const resample = (p, n) => {
      const d = [0]; for (let i = 1; i < p.length; i++) d.push(d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
      return [...Array(n)].map((_, k) => { const s = d[d.length - 1] * k / (n - 1); let i = d.findIndex(v => v >= s); if (i < 1) i = i < 0 ? d.length - 1 : 1; const f = (s - d[i - 1]) / ((d[i] - d[i - 1]) || 1); return [lerp(p[i - 1][0], p[i][0], f), lerp(p[i - 1][1], p[i][1], f)]; });
    };
    const tp = resample(chaikin(TEACH), 90), sp = resample(chaikin(STUD), 60);
    // dynamic time warping between the two drawn paths
    const ta = resample(tp, 22), sa = resample(sp, 14), n = sa.length, m = ta.length;
    const D = [...Array(n + 1)].map(() => Array(m + 1).fill(Infinity)); D[0][0] = 0;
    for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) D[i][j] = Math.hypot(sa[i - 1][0] - ta[j - 1][0], sa[i - 1][1] - ta[j - 1][1]) + Math.min(D[i - 1][j], D[i][j - 1], D[i - 1][j - 1]);
    const pairs = [];
    for (let i = n, j = m; i > 0 && j > 0;) { pairs.unshift([i - 1, j - 1]); const a = D[i - 1][j - 1], b = D[i - 1][j], c = D[i][j - 1]; if (a <= b && a <= c) { i--; j--; } else if (b < c) i--; else j--; }

    const s = svg('svg', { viewBox: '300 262 440 340', class: 'pic', role: 'img', 'aria-label': 'Bowl paths of the teacher and an example student on the LIBERO front view' }, slot);
    svg('image', { href: 'assets/fig/scene_start.webp', x: 0, y: 0, width: 768, height: 768 }, s);
    const carry = svg('image', { href: 'assets/fig/scene_carry.webp', x: 0, y: 0, width: 768, height: 768 }, s);
    svg('rect', { x: 300, y: 262, width: 440, height: 340, class: 'veil' }, s);
    const dtw = svg('g', { class: 'dtw' }, s);
    const dl = pairs.map(([i, j]) => svg('line', { x1: sa[i][0], y1: sa[i][1], x2: ta[j][0], y2: ta[j][1] }, dtw));
    const goal = svg('g', { transform: `translate(${tp[89][0]} ${tp[89][1]})`, class: 'goal' }, s);
    svg('circle', { r: 11 }, goal); svg('path', { d: 'M-17 0H-6M6 0H17M0-17V-6M0 6V17' }, goal);
    const th = svg('path', { class: 'pt halo' }, s), tl = svg('path', { class: 'pt teach' }, s), shh = svg('path', { class: 'pt halo' }, s), sl = svg('path', { class: 'pt stud' }, s);
    const gap = svg('g', { class: 'gap' }, s);
    const a = sp[59], b = tp[89], gl = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / gl, uy = (b[1] - a[1]) / gl;
    svg('line', { x1: a[0] + ux * 9, y1: a[1] + uy * 9, x2: b[0] - ux * 14, y2: b[1] - uy * 14 }, gap);
    const td = svg('circle', { r: 7, class: 'dt' }, s), sd = svg('circle', { r: 7, class: 'ds' }, s);
    const tag = (x, y, w, txt, cls) => { const q = svg('g', { transform: `translate(${x} ${y})`, class: 'tag ' + cls }, s); svg('rect', { x: 0, y: -13, width: w, height: 24, rx: 12 }, q); svg('text', { x: w / 2, y: 4, 'text-anchor': 'middle' }, q, txt); return q; };
    const g1 = tag(560, 378, 70, 'teacher', 't'), g2 = tag(432, 428, 70, 'student', 's'), g3 = tag(500, 512, 76, 'progress', 'g');
    const tm = [...el('div', 'terms', slot, '<span>path similarity</span><span>goal progress</span><span>gripper reach</span><b>&rarr; S<sub>traj</sub></b>').children];
    const cut = (p, f) => { const k = f * (p.length - 1), i = Math.floor(k), q = p.slice(0, i + 1); if (i < p.length - 1) q.push([lerp(p[i][0], p[i + 1][0], k - i), lerp(p[i][1], p[i + 1][1], k - i)]); return q; };
    player('traj', root, {
      dur: 9, label: 'Trajectory reward', watch: slot,
      draw(t) {
        const pt = cut(tp, seg(t, 0.5, 3.6)), ps = cut(sp, seg(t, 0.5, 3.0)), e = pt[pt.length - 1], f = ps[ps.length - 1];
        [th, tl].forEach(q => set(q, { d: poly(pt) })); [shh, sl].forEach(q => set(q, { d: poly(ps) }));
        set(td, { cx: e[0], cy: e[1] }); set(sd, { cx: f[0], cy: f[1] });
        carry.style.opacity = seg(t, 1.3, 1.9);
        dl.forEach((q, i) => { q.style.opacity = seg(t, 4.0 + i * 0.05, 4.4 + i * 0.05); });
        dtw.style.opacity = 1 - 0.55 * seg(t, 6.2, 6.8);
        gap.style.opacity = g3.style.opacity = seg(t, 6.0, 6.5);
        g1.style.opacity = g2.style.opacity = seg(t, 2.6, 3);
        [4.2, 6.1, 7.1, 7.9].forEach((q, i) => tm[i].classList.toggle('on', t > q));
      },
    });
  }

  /* ---------- Boost ---------- */
  {
    const root = $('#fig-boost'), slot = $('.fig-slot', root), row = $('.mrow', root), inp = $('input', row), out = $('output', root);
    const G = 8, BETA = 0.35, FLOOR = 0.25;
    const adv = m => Math.sqrt((G - m) / m), neg = m => -Math.sqrt(m / (G - m)), boosted = m => (1 + BETA) * Math.max(adv(m), FLOOR);
    let F, manual = null, S = null;
    const MAX = 3.75, MIN = -2.8;
    sized(slot, w => {
      slot.innerHTML = '';
      const H = w > 420 && innerWidth > 900 ? Math.round(w * 340 / 440) - 12 : 280;   // as tall as the picture in the card next to it
      const s = svg('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'chart', role: 'img', 'aria-label': 'Advantage of each of 8 student rollouts before and after the Boost' }, slot);
      const Y = v => 14 + (MAX - v) / (MAX - MIN) * (H - 28), x0 = 6, bw = (w - x0 - 6) / 8;
      const bars = [...Array(8)].map((_, i) => {
        const x = x0 + bw * (i + 0.17), ww = bw * 0.66;
        return { ww, ex: svg('rect', { x, width: ww, rx: 4, class: 'b-ex' }, s), r: svg('rect', { x, width: ww, rx: 4 }, s), t: svg('text', { x: x + ww / 2, 'text-anchor': 'middle', class: 'val' }, s) };
      });
      svg('line', { x1: x0, x2: w - 6, y1: Y(0), y2: Y(0), class: 'axis' }, s);
      svg('text', { x: w - 6, y: 16, 'text-anchor': 'end', class: 'tick' }, s, 'advantage of each rollout');
      const key = svg('g', { class: 'bkey' }, s);
      svg('rect', { x: w - 64, y: 27, width: 16, height: 12, rx: 3, class: 'b-ex' }, key); svg('text', { x: w - 6, y: 38, 'text-anchor': 'end', class: 'val' }, key, 'Boost');
      S = { Y, bars, key };
      if (F) F.draw();
    });
    const paint = (m, k) => {
      if (!S) return;
      const lo = Math.floor(m), hi = Math.min(7, lo + 1), f = m - lo, mi = Math.round(m), y0 = S.Y(0);
      const A = lerp(adv(lo), adv(hi), f), N = lerp(neg(lo), neg(hi), f), B = lerp(boosted(lo), boosted(hi), f);
      S.bars.forEach((b, i) => {
        const ok = i < mi, v = ok ? A : N, top = lerp(A, B, k);
        set(b.r, { y: ok ? S.Y(v) : y0, height: Math.max(1, Math.abs(S.Y(v) - y0)), class: ok ? 'b-ok' : 'b-no' });
        set(b.ex, { y: S.Y(top), height: ok ? Math.max(0, S.Y(A) - S.Y(top)) : 0 });
        b.t.textContent = b.ww > 26 || i === 0 || i === mi ? (ok ? (k > 0.5 ? B : A) : N).toFixed(2).replace('-', '\u2212') : '';
        set(b.t, { y: ok ? S.Y(top) - 6 : S.Y(v) + 15 });
      });
      S.key.style.opacity = k;
      inp.value = mi; inp.style.setProperty('--p', (mi - 1) / 6 * 100 + '%'); out.textContent = mi;
    };
    F = player('boost', root, {
      dur: 10, label: 'Boost', watch: slot,
      draw(t) {
        if (manual != null) return paint(manual, 1);
        // successes go from 1 to 7 and each one counts for less, then the Boost lifts them
        const u = 6 * clamp((t - 0.8) / 5.6), n = Math.min(5, Math.floor(u));
        paint(1 + n + seg(u - n, 0.55, 1), seg(t, 7.0, 8.2));
      },
    });
    root.insertBefore(F.bar, row);
    $('.tl-btn', F.bar).addEventListener('click', () => { manual = null; }, true);
    $('.scrub', F.bar).addEventListener('input', () => { manual = null; }, true);
    inp.addEventListener('input', () => { F.user(); F.pause(); manual = +inp.value; F.draw(); });
  }

  /* ---------- Perception harness: real calibration, real picks ---------- */
  {
    const root = $('#fig-harness'), slot = $('.fig-slot', root), list = $('.calls', root);
    const s = svg('svg', { viewBox: '640 60 1700 1150', class: 'pic scene', role: 'img', 'aria-label': 'Two camera rays meet on the bowl in a LIBERO scene' }, slot);
    svg('image', { href: 'assets/fig/scene_overview.webp', x: 0, y: 0, width: 2600, height: 1290 }, s);
    const near = svg('image', { href: 'assets/fig/scene_bowl.webp', x: 1330, y: 720, width: 760, height: 514 }, s);
    const V0 = [640, 60, 1700, 1150], V1 = [1392, 800, 600, 406];   // whole scene, and a push-in on the bowl
    const cams = [
      { c: [818.3, 155.8], q: [[1122.7, 233.9], [1056.6, 259.9], [922.6, 436.9], [997.8, 397]], p: [1016, 343.8] },
      { c: [1745.6, 710.8], q: [[1665, 829.1], [1674.5, 779.3], [1823.6, 781.6], [1823.1, 832.2]], p: [1731.2, 794.8] },
    ];
    const XP = [1697.4, 991], out = [[1687.4, 964], [1647, 969.6], [1629.6, 987.2], [1649.3, 1007], [1695.2, 1017.4], [1743.5, 1012.7], [1762.6, 995], [1742.7, 974.3]], bx = [[1616.2, 1000.7], [1736, 1026], [1774.8, 980.7], [1659, 957.5]];
    const base = svg('line', { x1: cams[0].c[0], y1: cams[0].c[1], x2: cams[1].c[0], y2: cams[1].c[1], class: 'baseline' }, s);
    const CG = cams.map(c => {
      const g = svg('g', { class: 'cam' }, s);
      c.q.forEach(p => svg('line', { x1: c.c[0], y1: c.c[1], x2: p[0], y2: p[1] }, g));
      svg('path', { d: poly(c.q) + 'Z' }, g);
      return g;
    });
    const rays = cams.map(() => [svg('line', { class: 'ray halo' }, s), svg('line', { class: 'ray' }, s)]);
    const dots = cams.map(c => svg('circle', { cx: c.p[0], cy: c.p[1], r: 11, class: 'pick' }, s));
    const bxp = svg('path', { d: poly(bx) + 'Z', class: 'fit', pathLength: 100 }, s);
    const op = out.map(p => svg('circle', { cx: p[0], cy: p[1], r: 7, class: 'op' }, s));
    const hit = svg('g', { class: 'hit' }, s);
    svg('circle', { r: 26 }, hit); svg('path', { d: 'M-42 0H-12M12 0H42M0-42V-12M0 12V42' }, hit);
    const lab = (w, txt) => { const g = svg('g', { class: 'slab' }, s); svg('rect', { x: 0, y: -34, width: w, height: 58, rx: 29 }, g); svg('text', { x: w / 2, y: 7, 'text-anchor': 'middle' }, g, txt); return g; };
    const l1 = lab(230, 'cam_high'), l2 = lab(340, 'cam_right_wrist'), l3 = lab(390, 'rays meet at 56.2\u00b0'), l4 = lab(370, '0.101 \u00d7 0.099 m');
    // labels: place and size for a wide and a narrow figure
    const LP = { wide: [[858, 118, 1], [1850, 740, 1], [1800, 1080, 1], [1782, 905, .4]], tall: [[850, 140, 1.7], [1745, 640, 1.7], [1640, 1130, 1.7], [1735, 880, .66]] };
    sized(slot, w => { const L = LP[w > 520 ? 'wide' : 'tall']; [l1, l2, l3, l4].forEach((g, i) => set(g, { transform: `translate(${L[i][0]} ${L[i][1]}) scale(${L[i][2]})` })); });
    const views = el('div', 'views', slot);
    const V = [['cam_high.webp', 'cam_high', 521, 562], ['cam_right_wrist.webp', 'cam_right_wrist', 697, 395]].map(([f, n, u, v]) =>
      el('div', 'view', views, `<img src="assets/fig/${f}" alt="${n} image" width="520" height="520"><span>${n}</span><i style="left:${u / 10}%;top:${v / 10}%"></i>`));
    const calls = [
      ['locate', 'pick (521, 562) in cam_high', 'one ray'],
      ['locate', 'pick (697, 395) in cam_right_wrist', 'a second ray'],
      ['locate', 'least-squares meeting point of both rays', 'xyz, reprojection 0.7 and 1.5'],
      ['measure', 'outline of the rim at height h', '0.101 \u00d7 0.099 m, axis 73.6\u00b0'],
      ['reward', 'against simulator truth', 'recognition, depth, pose'],
    ].map(([a, b, c], i) => el('li', i === 4 ? 'sc' : '', list, `<code>${a}</code><span>${b}</span><b>${c}</b>`));
    player('harness', root, {
      dur: 14.1, label: 'Perception harness', watch: slot, bar: $('.w2-side', root), fade: slot,
      draw(t) {
        const on = [0.5, 2.6, 4.9, 6.8, 11.6];
        CG.forEach((g, i) => { g.style.opacity = seg(t, on[i] - 0.2, on[i] + 0.4); });
        [l1, l2].forEach((g, i) => { g.style.opacity = seg(t, on[i], on[i] + 0.4); });
        rays.forEach((r, i) => {
          const f = seg(t, on[i] + 0.8, on[i] + 1.9), c = cams[i].c;
          r.forEach(n => { set(n, { x1: c[0], y1: c[1], x2: lerp(c[0], XP[0], f), y2: lerp(c[1], XP[1], f) }); n.style.opacity = f > 0 ? 1 : 0; });
          dots[i].style.opacity = seg(t, on[i] + 0.7, on[i] + 1);
          V[i].style.setProperty('--on', seg(t, on[i], on[i] + 0.5));
        });
        const z = seg(t, 6.7, 7.7) * (1 - seg(t, 11.3, 12.3)), k = 1 - 0.62 * z;   // k keeps marks the same size on screen
        set(s, { viewBox: V0.map((v, i) => lerp(v, V1[i], z).toFixed(1)).join(' ') });
        s.style.setProperty('--k', k); near.style.opacity = clamp(z * 1.6 - 0.3);
        views.style.opacity = 1 - clamp(z * 1.5);
        op.forEach(n => set(n, { r: 9 * k })); dots.forEach(n => set(n, { r: 11 * k }));
        const h = seg(t, 4.8, 5.5, 'back');
        set(hit, { transform: `translate(${XP[0]} ${XP[1]}) scale(${Math.max(0.001, h * k * (1 + 0.05 * Math.sin(t * 5))).toFixed(3)})` });
        hit.style.opacity = h > 0 ? 1 : 0;
        l3.style.opacity = seg(t, 5.2, 5.7) * (1 - clamp(z * 3));
        l4.style.opacity = seg(t, 8.5, 8.9) * (1 - seg(t, 11.1, 11.4));
        base.style.opacity = 0.9 * seg(t, 5.2, 5.8);
        op.forEach((n, i) => { n.style.opacity = seg(t, 7.3 + i * 0.08, 7.5 + i * 0.08); });
        const bf = seg(t, 8.1, 8.9); bxp.style.opacity = bf > 0 ? 1 : 0; bxp.style.strokeDasharray = `${bf * 100} 200`;
        calls.forEach((c, i) => { c.classList.toggle('on', t > on[i]); c.classList.toggle('now', t > on[i] && t < (on[i + 1] ?? 13.8)); });
      },
    });
  }

  /* ---------- CoT reward, with the real turns of the case study ---------- */
  {
    const root = $('#fig-price'), slot = $('.fig-slot', root);
    const FASTT = [529, 440, 291, 142, 61, 36, 278, 196, 130], LOW = [1565, 1771, 1560, 441, 241, 690, 350, 1986, 1485, 1107, 2183];
    let S = null, F;
    const H = 310;
    sized(slot, w => {
      slot.innerHTML = '';
      const s = svg('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'chart', role: 'img', 'aria-label': 'CoT reward against thinking tokens per turn' }, slot);
      const l = 14, r = w - 18, max = 3500, X = v => l + v / max * (r - l), y = 140, up = 56, dn = 140;
      const area = svg('path', { d: `M${X(0)} ${y}V${y - up}H${X(256)}L${X(1024)} ${y}Z`, class: 'a-ok' }, s);
      const pen = svg('path', { d: `M${X(1024)} ${y}L${X(3072)} ${y + dn}H${X(max)}V${y}Z`, class: 'a-no' }, s);
      svg('line', { x1: l, x2: r, y1: y, y2: y, class: 'axis' }, s);
      [[256, 'floor', '256'], [1024, '0', '1,024'], [3072, 'cap', '3,072']].forEach(([v, sub, n], i) => {
        svg('line', { x1: X(v), x2: X(v), y1: y - 6, y2: y + 6, class: 'axis' }, s);
        const t = svg('text', { x: X(v) + (i === 1 ? 6 : 0), y: i === 0 ? y + 24 : y - 14, 'text-anchor': i === 1 ? 'start' : 'middle', class: 'tick' }, s);
        t.appendChild(document.createTextNode('L')); svg('tspan', { dy: 3, 'font-size': 9 }, t, sub); svg('tspan', { dy: -3 }, t, ' = ' + n);
      });
      svg('text', { x: l, y: y - up - 18, class: 'lab g' }, s, 'bonus, only on success');
      svg('text', { x: r, y: y + dn + 20, 'text-anchor': 'end', class: 'lab d' }, s, 'penalty');
      svg('text', { x: l, y: y + (w < 460 ? 76 : 50), class: 'tick' }, s, 'thinking tokens in one turn');
      const mk = (v, row, cls) => ({ v, row, ok: cls === 'ours', n: svg('circle', { r: 6, class: 'bead ' + cls }, s) });
      S = { X, y, up, dn, area, pen, b: [...FASTT.map(v => mk(v, 18, 'ours')), ...LOW.map(v => mk(v, 42, 'pear'))] };
      if (F) F.draw();
    });
    F = player('price', root, {
      dur: 8, label: 'CoT reward', watch: slot, bar: $('.w2-side', root),
      draw(t) {
        if (!S) return;
        S.b.forEach((b, i) => {
          // run out to the token count, then settle on the reward line
          const t0 = 0.6 + i * 0.22, f = seg(t, t0, t0 + 0.9, 'out'), drop = seg(t, t0 + 0.7, t0 + 1.3);
          const to = b.v <= 1024 ? S.y - (b.ok ? S.up * clamp((1024 - b.v) / 768) : 0) : S.y + S.dn * clamp((b.v - 1024) / 2048);
          set(b.n, { cx: S.X(b.v * f), cy: lerp(b.row, to, drop) });
          b.n.style.opacity = t > t0 ? 1 : 0;
        });
      },
    });
  }

  /* ---------- training race ---------- */
  load('curves').then(C => {
    const root = $('#fig-race'), slots = $$('.fig-slot', root), big = $('.rclock b', root), say = $('.race-say', root);
    const ema = y => { const o = [y[0]]; for (let i = 1; i < y.length; i++) o.push(C.alpha * y[i] + (1 - C.alpha) * o[i - 1]); return o; };
    const end = a => a[a.length - 1];
    const XEND = Math.max(end(C.student2.x), end(C.pear.x)), XT = end(C.teacher.x), XH = C.stage2_x, XS = end(C.student2.x), DOM = 4.86;
    const S = {};
    const lineAt = (x, y, q) => { if (q <= x[0]) return y[0]; if (q >= end(x)) return end(y); let a = 0, b = x.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (x[m] <= q) a = m; else b = m; } return lerp(y[a], y[b], (q - x[a]) / (x[b] - x[a])); };
    let F;
    const T0 = 0.6, RUN = 14, DUR = T0 + RUN + 2.4;

    slots.forEach(slot => sized(slot, w => {
      const k = slot.dataset.k, sr = k === 'sr', narrow = w < 460;
      slot.innerHTML = '';
      const H = narrow ? 316 : 396, m = { l: 42, r: narrow ? 62 : 104, t: 30, b: 54 }, top = sr ? 100 : 1.18;
      const X = v => m.l + v / DOM * (w - m.l - m.r), Y = v => m.t + (1 - v / top) * (H - m.t - m.b);
      const s = svg('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'chart', role: 'img', 'aria-label': (sr ? 'Training success' : 'Training reward') + ' against equivalent H100 GPU-hours' }, slot);
      const id = 'clip-' + k, cr = svg('rect', { x: 0, y: 0, width: 0, height: H }, svg('clipPath', { id }, svg('defs', {}, s)));
      const band = svg('rect', { x: X(XH), y: m.t, width: X(XS) - X(XH), height: H - m.t - m.b, class: 'band2' }, s);
      (sr ? [0, 25, 50, 75, 100] : [0, 0.25, 0.5, 0.75, 1]).forEach(v => {
        svg('line', { x1: m.l, x2: X(DOM), y1: Y(v), y2: Y(v), class: v ? 'grid' : 'axis' }, s);
        svg('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'tick' }, s, sr ? v + '%' : v ? v.toFixed(2) : '0');
      });
      [0, 1, 2, 3, 4].forEach(v => svg('text', { x: X(v), y: H - 33, 'text-anchor': 'middle', class: 'tick' }, s, v ? v + 'k' : '0'));
      svg('text', { x: X(DOM / 2), y: H - 8, 'text-anchor': 'middle', class: 'tick' }, s, 'equivalent H100 GPU-hours');
      const st = [[XH / 2, 'Stage 1'], [(XH + XS) / 2, 'Stage 2']].map(([v, n]) => svg('text', { x: X(v), y: 18, 'text-anchor': 'middle', class: 'stage' }, s, n));
      const div = svg('line', { x1: X(XH), x2: X(XH), y1: m.t, y2: H - m.b, class: 'divider' }, s);
      const g = svg('g', { 'clip-path': `url(#${id})` }, s);
      const P = (x, y) => poly(x.map((v, i) => [X(v), Y(y[i])]));
      const series = [['pear', C.pear.x, C.pear[k]], ['teacher', C.teacher.x, C.teacher[k]]];
      if (sr) series.push(['frozen', C.student2.x, C.student2.teacher_sr]);
      series.push(['s1', C.student1.x, C.student1[k]], ['s2', C.student2.x, C.student2[k]]);
      const cls = { s1: 'student', s2: 'student' }, E = {};
      series.forEach(([c, x, y]) => svg('path', { d: P(x, y), class: 'raw ' + (cls[c] || c) }, g));
      series.forEach(([c, x, y]) => { const e = ema(y); svg('path', { d: P(x, e), class: 'bold ' + (cls[c] || c) }, g); E[c] = [x, e]; });
      // the frozen teacher joins the student at the hand-over
      const p0 = [X(XT), Y(end(E.teacher[1]))], p1 = [X(XH), Y(end(E.s1[1]))];
      const arc = svg('path', { d: `M${p0[0]} ${p0[1]}C${lerp(p0[0], p1[0], .55)} ${p0[1] - 6} ${p1[0]} ${lerp(p0[1], p1[1], .2)} ${p1[0]} ${p1[1]}`, class: 'arc', pathLength: 100 }, s);
      const mark = svg('g', { transform: `translate(${p0[0]} ${p0[1]})`, class: 'tmark' }, s);
      svg('circle', { r: 5 }, mark); // the label sits above the teacher's own curve, clear of the arc and of the stage divider
      svg('text', { x: X(0) + 6 - p0[0], y: Y(Math.max(...C.teacher[k])) - 9 - p0[1] }, mark, 'teacher, 0.6k');
      const join = svg('circle', { cx: p1[0], cy: p1[1], r: 6, class: 'join' }, s);
      const xr = svg('g', { class: 'ratio' }, s), xb = X(XEND) + 14, ya = Y(end(E.s2[1])), yb = Y(end(E.pear[1]));
      if (sr) { svg('path', { d: `M${xb - 5} ${ya + 20}H${xb}V${yb - 16}H${xb - 5}` }, xr); svg('text', { x: xb + 8, y: (ya + yb) / 2 + 8 }, xr, '2.0\u00d7'); }   // rewards contain different terms, so no ratio
      // once Robota-PD-Lite is done, its final level is carried on to the label
      const hold = svg('line', { x1: X(XS), x2: X(XS), y1: ya, y2: ya, class: 'hold' }, s);
      const now = svg('line', { y1: m.t, y2: H - m.b, class: 'now' }, s);
      const heads = {};
      ['pear', 'teacher', 'frozen', 'student'].forEach(c => { if (c !== 'frozen' || sr) heads[c] = { d: svg('circle', { r: 5, class: 'hd ' + c }, s), t: svg('text', { class: 'hl ' + c }, s) }; });
      S[k] = { X, Y, cr, div, band, st, arc, mark, join, heads, xr, now, hold, E, sr, narrow };
      if (F) F.draw();
    }));

    const lines = [
      [0, 'All three runs start together.'],
      [XT, 'The Stage 1 teacher passes 74% training success in about 0.6k GPU-hours. The student and PEAR keep running.'],
      [XH, 'Stage 1 of the student ends. The frozen teacher joins, and Stage 2 goes on from the same student.'],
      [XS, 'Robota-PD-Lite is done after about 4.7k GPU-hours, teacher included. The PEAR reproduction runs on to the same total.'],
      [XEND, 'Training success ends at 70.6% for Robota-PD-Lite and 35.1% for the PEAR reproduction. The reward of Robota-PD-Lite also contains the Perceptual and Trajectory rewards, PEAR has the Task reward only.'],
    ];
    const NAME = { student: 'Student', pear: 'PEAR', teacher: 'Teacher', frozen: 'Teacher' };
    F = player('race', root, {
      dur: DUR, label: 'Training race', watch: $('.race-panels', root), bar: root,
      draw(t, me) {
        // one clock for every line: the same number of GPU-hours at every moment
        const x = clamp((t - T0) / RUN) * XEND, fin = seg(t, T0 + RUN + 0.1, T0 + RUN + 0.8);
        // the counter is the total of Robota-PD-Lite: the student so far plus the Stage 1 teacher
        big.textContent = fmt(Math.round((Math.min(x, XS) + Math.min(x, XT)) * 100) * 10); big.classList.toggle('end', x >= XEND);
        let l = lines[0][1]; lines.forEach(q => { if (x >= q[0] - 1e-6) l = q[1]; }); if (!(me && me.back) && say.textContent !== l) say.textContent = l;
        for (const k in S) {
          const s = S[k], E = s.E, px = s.X(x);
          set(s.cr, { width: px + 0.5 }); set(s.now, { x1: px, x2: px }); s.now.style.opacity = 0.5 * clamp((t - T0) * 4) * (1 - fin);
          set(s.hold, { x2: Math.max(px, s.X(XS)) }); s.hold.style.opacity = x > XS ? 1 : 0;
          const h2 = clamp((x - XH) / 0.12), ap = clamp((x - (XH - 0.42)) / 0.42);
          s.div.style.opacity = lerp(0.3, 1, h2); s.band.style.opacity = h2;
          s.st[0].classList.toggle('on', x < XH); s.st[1].classList.toggle('on', x >= XH);
          s.mark.style.opacity = clamp((x - XT) / 0.08);
          s.arc.style.strokeDasharray = `${ap * 100} 200`; s.arc.style.opacity = ap > 0 ? 1 - 0.7 * clamp((x - XH) / 0.5) : 0;
          const jr = clamp((x - XH) / 0.5); set(s.join, { r: 6 + 26 * jr }); s.join.style.opacity = x > XH ? 1 - jr : 0;
          const stu = x < E.s2[0][0] ? E.s1 : E.s2;
          const q = {
            student: lineAt(stu[0], stu[1], x), pear: lineAt(E.pear[0], E.pear[1], x),
            teacher: x <= XT ? lineAt(E.teacher[0], E.teacher[1], x) : null,
            frozen: s.sr && x >= E.s2[0][0] ? lineAt(E.frozen[0], E.frozen[1], x) : null,
          };
          const L = [];
          for (const c in s.heads) {
            const h = s.heads[c], v = q[c], vis = v != null;
            h.d.style.opacity = h.t.style.opacity = vis ? 1 : 0;
            if (!vis) continue;
            const hx = Math.min(px, s.X(c === 'pear' ? end(E.pear[0]) : XS)), hy = s.Y(v);
            set(h.d, { cx: hx, cy: hy });
            h.t.textContent = (s.narrow ? '' : NAME[c] + ' ') + (s.sr ? v.toFixed(1) + '%' : v.toFixed(2));
            L.push({ n: h.t, y: hy, x: px + 10, w: c === 'student' ? 1 : 0 });
          }
          // keep the labels apart
          L.sort((a, b) => a.y - b.y); for (let i = 1; i < L.length; i++) if (L[i].y - L[i - 1].y < 16) L[i].y = L[i - 1].y + 16;
          const over = L.length ? Math.max(0, end(L).y - s.Y(0) + 11) : 0; if (over) { end(L).y -= over; for (let i = L.length - 2; i >= 0; i--) if (L[i + 1].y - L[i].y < 16) L[i].y = L[i + 1].y - 16; }
          L.forEach(o => set(o.n, { x: o.x, y: o.y + 4 }));
          s.xr.style.opacity = fin;
        }
      },
    });
    F.draw();
  }).catch(e => { console.error(e); $('#fig-race .race-say').textContent = 'The curve data failed to load.'; });

  /* ---------- thinking gets shorter ---------- */
  load('cot_training').then(C => {
    const root = $('#fig-shrink'), slot = $('.fig-slot', root), y = C.tokens, N = y.length;
    const ma = y.map((_, i) => { const r = Math.min(2, i, N - 1 - i), a = y.slice(i - r, i + r + 1); return a.reduce((p, q) => p + q, 0) / a.length; });
    const grid = $('.sh-sq', root), sq = [...Array(Math.ceil(Math.max(...y) / 10))].map(() => el('i', '', grid)), first = Math.round(y[0] / 10);
    const num = $('.sh-n b', root), stp = $('.sh-n i', root);
    sq.forEach((s, i) => s.classList.toggle('was', i < first));
    let S = null, F;
    sized(slot, w => {
      slot.innerHTML = '';
      const H = w < 460 ? 280 : 340, m = { l: 48, r: 24, t: 16, b: 34 }, X = i => m.l + i / (N - 1) * (w - m.l - m.r), Y = v => m.t + (1 - v / 1000) * (H - m.t - m.b);
      const s = svg('svg', { width: w, height: H, viewBox: `0 0 ${w} ${H}`, class: 'chart', role: 'img', 'aria-label': 'Mean thinking tokens per turn over 40 training steps' }, slot);
      [0, 250, 500, 750, 1000].forEach(v => { svg('line', { x1: m.l, x2: w - m.r, y1: Y(v), y2: Y(v), class: v ? 'grid' : 'axis' }, s); svg('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end', class: 'tick' }, s, fmt(v)); });
      [1, 10, 20, 30, 40].forEach(v => svg('text', { x: X(v - 1), y: H - 12, 'text-anchor': 'middle', class: 'tick' }, s, v === 1 ? 'step 1' : v));
      const cr = svg('rect', { x: 0, y: 0, width: 0, height: H }, svg('clipPath', { id: 'clip-shrink' }, svg('defs', {}, s)));
      const g = svg('g', { 'clip-path': 'url(#clip-shrink)' }, s), pts = a => a.map((v, i) => [X(i), Y(v)]);
      svg('path', { d: poly(pts(ma)) + `L${X(N - 1)} ${Y(0)}L${X(0)} ${Y(0)}Z`, class: 'under' }, g);
      svg('path', { d: poly(pts(y)), class: 'raw student' }, g); svg('path', { d: poly(pts(ma)), class: 'bold student' }, g);
      const a = svg('g', { class: 'endlab' }, s); svg('circle', { cx: X(0), cy: Y(y[0]), r: 4.5 }, a); svg('text', { x: X(0) + 8, y: Y(y[0]) + 24 }, a, fmt(y[0]));
      const b = svg('g', { class: 'endlab e' }, s); svg('circle', { cx: X(N - 1), cy: Y(y[N - 1]), r: 4.5 }, b); svg('text', { x: X(N - 1) + 4, y: Y(y[N - 1]) - 14, 'text-anchor': 'end' }, b, fmt(y[N - 1]));
      S = { X, Y, cr, b, d: svg('circle', { r: 5.5, class: 'hd student' }, s) };
      if (F) F.draw();
    });
    F = player('shrink', root, {
      dur: 10, label: 'Thinking length over training', watch: slot, bar: $('.sh-r', root),
      draw(t) {
        const k = clamp((t - 0.8) / 8) * (N - 1), i = Math.min(N - 2, Math.floor(k)), f = k - i, v = lerp(y[i], y[i + 1], f), q = lerp(ma[i], ma[i + 1], f), n = Math.round(v / 10);
        num.textContent = fmt(v); stp.textContent = Math.round(k) + 1;
        sq.forEach((s, j) => s.classList.toggle('on', j < n));
        if (S) { set(S.cr, { width: S.X(k) + 1 }); set(S.d, { cx: S.X(k), cy: S.Y(q) }); S.d.style.opacity = 1 - seg(t, 8.8, 9.3); S.b.style.opacity = seg(t, 8.8, 9.3); }
      },
    });
    F.draw();
  }).catch(e => console.error(e));

  /* ---------- score up, tokens down ---------- */
  {
    const root = $('#fig-fly'), rowsEl = $('.fly-rows', root);
    // name, PEAR (low) success, Fast success, PEAR (low) tokens (k), Fast tokens (k), summary row
    const R = [
      ['LIBERO four-suite'],
      ['Spatial', 13.6, 58.0, 0.7518, 0.3091], ['Object', 22.8, 72.4, 0.7796, 0.3027], ['Goal', 15.8, 40.0, 0.9798, 0.4532], ['LIBERO-10', 0.8, 14.8, 1.0354, 0.3708], ['Overall', 13.3, 46.3, 0.9231, 0.3668, 1],
      ['RoboDojo, zero-shot'],
      ['General Pickup', 28.2, 38.7, 0.8374, 0.3672], ['Align Blocks', 7.3, 20.0, 1.3829, 0.4768], ['Overall', 17.7, 29.3, 1.1226, 0.4178, 1],
    ];
    const rows = [];
    R.forEach(r => {
      if (r.length === 1) { el('div', 'fly-g', rowsEl, r[0]); return; }
      const d = el('div', 'fly-r' + (r[5] ? ' sum' : ''), rowsEl, `<div class="sd l"><span class="ours"><i></i><b></b></span><span><i></i><b></b></span></div><div class="nm">${r[0]}</div><div class="sd r"><span class="ours"><i></i><b></b></span><span><i></i><b></b></span></div>`);
      const v = [r[4], r[3], r[2], r[1]];
      rows.push($$('.sd span', d).map((n, i) => ({ n, v: v[i], f: v[i] / (i < 2 ? 1.4 : 74) })));
    });
    player('fly', root, {
      dur: 6, label: 'Comparison with PEAR (low)', watch: rowsEl,
      draw(t) {
        rows.forEach((b, j) => b.forEach((s, i) => {
          const ours = i % 2 === 0, t0 = 0.6 + j * 0.16, f = ours ? seg(t, t0, t0 + 1.7) : 1;
          s.n.firstChild.style.width = `calc((100% - var(--lab)) * ${(f * s.f).toFixed(4)})`;
          const v = f * s.v; s.n.lastChild.textContent = f > 0 ? (i < 2 ? v.toFixed(2) + 'k' : v.toFixed(1) + '%') : '';
        }));
      },
    });
  }
  Object.values(RSD.figs).forEach(f => f.draw());
})();
