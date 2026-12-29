/* The method in three figures: the PD algorithm, Robota-PD-Fast, and the two-stage training of Robota-PD-Lite.
   They share cards, step chips, captions and player. Each has a wide stage for desktops and a tall one for phones. */
(() => {
  const { clamp, lerp, seg, svg, set, el, player, sized, reduce } = RSD;

  const I = d => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    base: I('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9h6v6H9zM9 1.5V4M15 1.5V4M9 20v2.5M15 20v2.5M1.5 9H4M1.5 15H4M20 9h2.5M20 15h2.5"/>'),
    teacher: I('<path d="M3 5h18v11H3zM8 20h8M12 16v4M7.5 9.5h5M7.5 12.5h8"/>'),
    student: I('<path d="M2 9.5 12 5l10 4.5L12 14z"/><path d="M6 11.6V16c0 1.4 2.7 2.8 6 2.8s6-1.4 6-2.8v-4.4"/>'),
    task: I('<circle cx="12" cy="12" r="9"/><path d="m8 12.4 2.7 2.7L16 9.6"/>'),
    perc: I('<circle cx="12" cy="12" r="6.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
    traj: I('<circle cx="5" cy="18" r="2"/><circle cx="19" cy="6" r="2"/><path d="M6.2 16.2C8 8 12 17 15 11.5c1-1.8 1.6-3 2.6-4"/>'),
    cot: I('<circle cx="6" cy="7" r="2.6"/><circle cx="6" cy="17" r="2.6"/><path d="M8.2 8.6 20 17M8.2 15.4 20 7"/>'),
    boost: I('<path d="M12 21V8M6.5 12.5 12 7l5.5 5.5M5 3h14"/>'),
    update: I('<path d="M20 11a8 8 0 0 0-14.6-3.6L3.5 9.5M4 13a8 8 0 0 0 14.6 3.6l1.9-2.1"/><path d="M3.5 4.5v5h5M20.5 19.5v-5h-5"/>'),
    snow: I('<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8M9.5 4 12 6.4 14.5 4M9.5 20 12 17.6l2.5 2.4"/>'),
    key: I('<circle cx="7.5" cy="16.5" r="4"/><path d="M10.4 13.6 20 4M16 8l3 3M13 11l2 2"/>'),
  };

  /* cards: [class, content] */
  const teacher = (small, chip) => ['p-pol p-t', `<div class="ph"><span class="ico">${ICON.teacher}</span><b>Teacher</b><i class="sym">&pi;<sub>T</sub></i></div><small>${small}</small><span class="chip2">${chip}</span><span class="st"></span><span class="frz">${ICON.snow}</span>`];
  const student = (small, chip) => ['p-pol p-s', `<div class="ph"><span class="ico">${ICON.student}</span><b>Student</b><i class="sym">&pi;<sub>&theta;</sub></i></div><small>${small}</small><span class="chip2">${chip}</span><span class="st"></span>`];
  const source = (name, small) => ['p-src', `${ICON.base}<b>${name}</b><small>${small}</small>`];
  const reward = (icon, name, small) => ['p-rew', `${ICON[icon]}<span><b>${name}</b><small>${small}</small></span>`];

  const text = (n, s) => { if (n.textContent !== s) n.textContent = s; };
  const TICK = 'M-3.6 .3 -1.2 2.8 3.8 -2.6', CROSS = 'M-2.8 -2.8 2.8 2.8M2.8 -2.8-2.8 2.8';

  /* o.steps  [seconds, chip, title, text] for each step
     o.parts  the cards
     o.lay    wide and tall: { W, H, p: { card: [x, y, width, height] } }
     o.build  draws lines and marks for a layout, o.draw sets everything for the time t */
  function figure(id, label, o) {
    const root = document.getElementById('fig-' + id);
    if (!root) return;
    const q = s => root.querySelector(s), box = q('.mf-box'), stage = q('.mf-stage'), row = q('.mf-steps'), cap = q('.mf-cap');
    const T0 = []; let dur = 0;
    o.steps.forEach(s => { T0.push(dur); dur += s[0]; });

    const under = svg('svg', { class: 'mf-l' }, stage), n = {};
    for (const k in o.parts) n[k] = el('div', 'part ' + o.parts[k][0], stage, o.parts[k][1]);
    const over = svg('svg', { class: 'mf-l top' }, stage);
    let ln = {}, kind = '', L, F, ch = -1, hold = 0;

    const S = {
      n, under, over, dur,
      at: (k, s = 0) => T0[k] + s,
      /* a line that can be drawn from its start to its end, with an arrow head if asked */
      line(k, d, cls = '', head) {
        const p = svg('path', { d, class: 'ln ' + cls, pathLength: 100 }, under), len = p.getTotalLength();
        let h;
        if (head) {
          const a = p.getPointAtLength(len - 1), b = p.getPointAtLength(len);
          h = svg('path', { d: 'M-7-5 0 0-7 5', class: 'ln ' + cls, transform: `translate(${b.x} ${b.y}) rotate(${Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI})` }, under);
        }
        ln[k] = { p, h, len };
      },
      show(k, f, o = 1) {
        const l = ln[k]; f = clamp(f);
        l.p.style.opacity = f > 0 ? o : 0; l.p.style.strokeDasharray = `${f * 100} 200`;
        if (l.h) l.h.style.opacity = o * clamp((f - 0.9) * 10);
      },
      /* dots that travel along a line */
      dots(k, c) { ln[k].f = [...Array(c)].map(() => svg('circle', { r: 4, class: 'flow' }, over)); },
      flow(k, t, on) {
        const l = ln[k];
        l.f.forEach((c, i) => {
          c.style.opacity = on;
          if (on) { const p = l.p.getPointAtLength(((t * 0.3 + i / l.f.length) % 1) * l.len); set(c, { cx: p.x, cy: p.y }); }
        });
      },
      dim(k, v) { n[k].style.opacity = lerp(0.28, 1, clamp(v)).toFixed(3); },
      hot(k, v) { n[k].classList.toggle('hot', !!v); },
      mark: () => { const g = svg('g', { class: 'mk' }, over); svg('circle', { r: 7.5 }, g); svg('path', { d: '' }, g); return g; },
    };

    const caps = o.steps.map(s => el('div', '', cap, `<h4>${s[2]}</h4><p>${s[3]}</p>`));
    const chips = o.steps.map((s, i) => {
      const b = el('button', 'step', row, `<span>${s[1]}</span>`);
      b.type = 'button';
      b.addEventListener('click', () => {
        F.user();
        if (reduce) { F.pause(); F.seek(Math.min(dur, T0[i] + s[0] - 0.05)); } else { F.seek(T0[i]); F.play(); }
      });
      return b;
    });
    ['pointerdown', 'touchmove', 'wheel'].forEach(e => row.addEventListener(e, () => { hold = performance.now() + 8000; }, { passive: true }));   // after a swipe the chips stay where the visitor put them

    function draw(t) {
      if (!kind) return;
      o.draw(t, S);
      const c = T0.reduce((a, s, i) => (t >= s - 1e-6 ? i : a), 0);
      chips.forEach((b, i) => b.style.setProperty('--f', (clamp((t - T0[i]) / o.steps[i][0]) * 100).toFixed(1) + '%'));
      if (c === ch) return;
      ch = c;
      caps.forEach((b, i) => b.classList.toggle('on', i === c));
      chips.forEach((b, i) => b.setAttribute('aria-pressed', i === c));
      if (row.scrollWidth > row.clientWidth && performance.now() > hold) row.scrollTo({ left: chips[c].offsetLeft - row.clientWidth / 2 + chips[c].offsetWidth / 2, behavior: reduce ? 'auto' : 'smooth' });
    }
    F = player(id, root, { dur, draw, label, watch: box, margin: '-30% 0px -30% 0px', fade: box });

    sized(box, w => {
      const next = w >= 912 ? 'wide' : 'tall';
      if (next !== kind) {
        kind = next; L = S.L = o.lay[kind]; ln = {};
        stage.dataset.kind = kind; stage.style.width = L.W + 'px'; stage.style.height = L.H + 'px';
        [under, over].forEach(s => { s.replaceChildren(); set(s, { viewBox: `0 0 ${L.W} ${L.H}`, width: L.W, height: L.H }); });
        for (const k in L.p) { const [x, y, a, b] = L.p[k]; Object.assign(n[k].style, { left: x + 'px', top: y + 'px', width: a + 'px', height: b + 'px' }); }
        o.build(S, kind === 'wide');
      }
      const s = Math.min(kind === 'wide' ? 1.06 : 1.25, (w - 12) / L.W);   // 6 px on each side for frames that glow
      stage.style.transform = `translate(${(w - L.W * s) / 2}px,0) scale(${s})`;
      box.style.height = L.H * s + 'px';
      F.draw();
    });
  }

  /* ---------- 1. the PD algorithm: eight against eight, two signals, one update ---------- */
  {
    /* three example rounds: the outcome of every rollout, and how well the objects moved in a failed student rollout.
       Rewards and advantages follow from them as in the paper: Trajectory reward up to 0.30, Boost 1.35 x max(advantage, 0.25). */
    const ROUND = [
      { t: [1, 1, 0, 1, 1, 1, 0, 1], s: [0, 1, 0, 0, 0, 1, 0, 0], near: [0.7, 0, 0.35, 0.15, 0.9, 0, 0.55, 0.25] },
      { t: [0, 0, 0, 0, 0, 0, 0, 0], s: [0, 0, 1, 0, 0, 0, 0, 0], near: [] },
      { t: [1, 1, 1, 0, 1, 1, 1, 1], s: [1, 0, 1, 0, 0, 1, 0, 1], near: [0, 0.75, 0, 0.4, 0.9, 0, 0.6, 0] },
    ].map(r => {
      const solved = Math.max(...r.t), traj = r.s.map((ok, i) => (solved && !ok ? 0.3 * r.near[i] : 0)), R = r.s.map((ok, i) => ok + traj[i]);
      const mean = R.reduce((a, b) => a + b) / 8, sd = Math.sqrt(R.reduce((a, b) => a + (b - mean) ** 2, 0) / 8), adv = R.map(v => (v - mean) / sd);
      return { ...r, solved, traj, adv, up: adv.map((a, i) => (r.s[i] && !solved ? 1.35 * Math.max(a, 0.25) : a)) };
    });
    let W, rows, V;

    figure('pd', 'PD algorithm', {
      steps: [
        [3.2, 'Start', 'Same task, same start', 'The frozen teacher thinks longer or sees more than the student.'],
        [3.0, 'Roll out', 'Eight rollouts each', 'The Task reward is 1 for a success and 0 for a failure.'],
        [4.2, 'Trajectory', 'Teacher succeeds, student fails', 'The Trajectory reward gives a failed rollout credit for moving the objects like the teacher did.'],
        [3.4, 'Update', 'Only the student is updated', 'Rewards become advantages inside the group of 8. The teacher stays frozen.'],
        [4.8, 'Boost', 'Student succeeds, every teacher fails', 'The Boost multiplies the advantage of that success by 1.35.'],
        [3.0, 'Loop', 'The next step begins', 'The student never copies the text of the teacher. It learns only from its own rollouts.'],
      ],
      parts: {
        init: ['p-init', '<img src="assets/fig/scene_start.webp" alt="" width="768" height="768"><img src="assets/case/robota_fast/keyframes/b00_agentview.jpg" alt="" width="640" height="640"><span>same start</span>'],
        teacher: teacher('with a', ICON.key + 'privilege'),
        student: student('without the', ICON.key + 'privilege'),
        traj: reward('traj', 'Trajectory', 'reward up to 0.30'),
        boost: reward('boost', 'Boost', 'advantage &times;1.35'),
        update: ['p-upd', `${ICON.update}<b>Policy update</b><small>student only</small>`],
      },
      lay: {
        wide: { W: 1120, H: 484, p: { init: [0, 154, 140, 140], teacher: [190, 22, 196, 130], student: [190, 295, 196, 130], traj: [612, 60, 166, 54], boost: [832, 60, 166, 54], update: [1012, 305, 108, 110] } },
        tall: { W: 344, H: 590, p: { init: [134, 0, 76, 76], teacher: [8, 98, 152, 112], student: [180, 98, 152, 112], traj: [14, 304, 150, 50], boost: [14, 422, 150, 50], update: [180, 542, 152, 46] } },
      },
      build(S, wide) {
        const { line, under, over, at } = S;
        const lab = (x, y, s) => svg('text', { x, y, class: 'mf-t' }, under, s);
        // where the marks and bars sit: along x on the wide stage, along y on the tall one
        const pos = wide ? (b, i) => [560, (b === 't' ? 87 : 360) + (i - 3.5) * (b === 't' ? 17 : 24)] : (b, i) => [(b === 't' ? 84 : 256) + (i - 3.5) * 19, 262];
        const bar = (i, zero, unit) => {
          const c = pos('s', i)[wide ? 1 : 0];
          return (a, b) => (wide ? { x: zero + Math.min(a, b) * unit, y: c - 6, width: Math.abs(b - a) * unit, height: 12 } : { x: c - 6, y: zero - Math.max(a, b) * unit, width: 12, height: Math.abs(b - a) * unit });
        };
        if (wide) {
          line('it', 'M140 224C172 224 150 87 180 87', '', 1); line('is', 'M140 224C172 224 154 360 186 360', '', 1);
          line('gt', 'M574 22H580V152H574', 'd'); line('gs', 'M752 268H759V452H752', 'g');
          line('vt', 'M580 87H608', 'd', 1); line('dt', 'M722 114V258', 'd', 1);
          line('vb', 'M580 87H588Q596 87 596 79V38Q596 30 604 30H907Q915 30 915 38V56', 'd', 1); line('db', 'M915 114V258', 'd', 1);
          line('ga', 'M759 360H796', 'g', 1); line('au', 'M972 360H1008', 'g', 1);
          line('loop', 'M1066 415V462Q1066 474 1054 474H300Q288 474 288 462V431', 'g', 1);
          lab(592, 254, 'reward, 0 to 1'); lab(812, 254, 'advantage');
          svg('line', { x1: 846, x2: 846, y1: 264, y2: 456, class: 'zero' }, over);
        } else {
          line('it', 'M134 38H96Q84 38 84 50V88', '', 1); line('is', 'M210 38H244Q256 38 256 50V94', '', 1);
          line('gt', 'M10 275V281H158V275', 'd'); line('gs', 'M182 372V378H330V372', 'g');
          line('vt', 'M84 281V300', 'd', 1); line('dt', 'M164 329H178', 'd', 1);
          line('vb', 'M84 281V285Q84 291 78 291H12Q5 291 5 298V440Q5 447 11 447', 'd', 1); line('db', 'M164 447H178', 'd', 1);
          line('ga', 'M256 378V393', 'g', 1); line('au', 'M256 524V538', 'g', 1);
          line('loop', 'M332 565H334Q341 565 341 558V162Q341 154 337 154', 'g', 1);
          lab(182, 291, 'reward, 0 to 1'); lab(182, 412, 'advantage');
          svg('line', { x1: 180, x2: 332, y1: 496, y2: 496, class: 'zero' }, over);
        }
        S.dots('loop', 4);
        rows = {};
        ['t', 's'].forEach(b => {
          rows[b] = [...Array(8)].map((_, i) => {
            const [x, y] = pos(b, i), c = b === 't' ? 87 : 360;
            const d = wide ? `M${b === 't' ? 393 : 387} ${c}C470 ${c} 450 ${y} ${x - 10} ${y}` : `M${b === 't' ? 84 : 256} ${b === 't' ? 217 : 211}C${b === 't' ? 84 : 256} 246 ${x} 226 ${x} ${y - 10}`;
            const lane = svg('path', { d, class: 'lane-l ' + b, pathLength: 100 }, under);
            const r = { x, y, lane, len: lane.getTotalLength(), run: svg('circle', { r: 3.6, class: 'runner ' + b }, over), mk: S.mark() };
            if (b === 's') {
              r.rew = bar(i, wide ? 592 : 366, wide ? 150 : 66); r.adv = bar(i, wide ? 846 : 496, wide ? 29 : 19.5);
              svg('rect', { ...r.rew(0, 1), rx: 4, class: 'b-tr' }, under);
              r.ex = svg('rect', { rx: 4, class: 'b-ex' }, over); r.task = svg('rect', { rx: 4, class: 'b-ok' }, over); r.traj = svg('rect', { rx: 4, class: 'b-tj' }, over); r.av = svg('rect', { rx: 4 }, over);
            }
            return r;
          });
        });
        V = svg('text', { class: 'mf-x' }, over, '\u00d71.35');
        // the clock of each round: rollouts, marks, Task reward, signal, its effect, advantages, update, end
        W = [
          { run: at(1, 0.3), len: 1.9, task: at(1, 2.4), sig: at(2, 0.2), eff: at(2, 1.5), adv: at(3, 0.1), up: at(3, 1.1), end: at(4, 0.2) },
          { run: at(4, 0.2), len: 1.0, task: at(4, 1.4), adv: at(4, 1.7), sig: at(4, 2.1), eff: at(4, 3.1), up: at(4, 3.8), end: at(5, 0.1) },
          { run: at(5, 0.1), len: 0.8, task: at(5, 1.0), sig: at(5, 1.1), eff: at(5, 1.6), adv: at(5, 1.9), up: at(5, 2.4), end: 1e3 },
        ];
      },
      draw(t, S) {
        const { at, show, dim, hot, n } = S, k = t < W[1].run ? 0 : t < W[2].run ? 1 : 2, w = W[k], r = ROUND[k], tr = k !== 1;
        const keep = 1 - seg(t, w.end - 0.25, w.end, 'lin'), fast = k === 2 ? 0.5 : 1;   // the last round runs at double speed

        // start: one state for both, the teacher has the privilege and is frozen
        const p = seg(t, 0.2, 1.0);
        show('it', p); show('is', p);
        const c = seg(t, 0, 0.6, 'out'); dim('teacher', c); dim('student', c);
        n.teacher.querySelector('.chip2').style.setProperty('--k', 1 + 0.14 * Math.sin(Math.PI * seg(t, 1.0, 1.8)));
        n.teacher.style.setProperty('--frz', seg(t, 1.8, 2.4));
        text(n.teacher.querySelector('.st'), t < 1.9 ? 'same model family' : 'frozen, no gradient');
        text(n.student.querySelector('.st'), t < 1.9 ? 'same model family' : 'learns from its rollouts');
        n.init.children[1].style.opacity = seg(t, at(4, 0), at(4, 0.3)) * (1 - seg(t, at(5, 0), at(5, 0.2)));

        // rollouts and outcomes
        const lane = seg(t, at(1, 0), at(1, 0.8)), best = r.t.indexOf(1, 3), sig = seg(t, w.sig, w.sig + 0.4) * keep;
        ['t', 's'].forEach(b => rows[b].forEach((q, i) => {
          q.lane.style.strokeDasharray = `${lane * 100} 200`; q.lane.style.opacity = lane > 0 ? 1 : 0;
          const u = clamp((t - w.run - i * 0.05 * fast) / (w.len - 0.4 * fast)), ok = r[b][i], live = u > 0 && u < 1;
          q.run.style.opacity = live ? 1 : 0;
          if (live) { const p = q.lane.getPointAtLength(RSD.EASE.io(u) * q.len); set(q.run, { cx: p.x, cy: p.y }); }
          const m = seg(t, w.run + w.len - 0.4 * fast + i * 0.05 * fast, w.run + w.len + i * 0.05 * fast, 'back') * keep;
          // the rollouts that decide the signal stand out: the reference and the failures, or every teacher and the one success
          const on = tr ? (b === 's' ? !ok : i === best) : b === 't' || ok, h = sig * (t < w.adv + 0.3 || !tr ? 1 : 0);
          set(q.mk, { transform: `translate(${q.x} ${q.y}) scale(${(m * (1 + (on ? h : 0) * (0.14 + 0.05 * Math.sin(t * 6)))).toFixed(3)})`, class: 'mk ' + (ok ? 'ok' : 'no') });
          q.mk.style.opacity = m > 0 ? 1 - (on ? 0 : 0.6 * h) : 0;
          set(q.mk.lastChild, { d: ok ? TICK : CROSS });
          q.lane.classList.toggle('hot', on && h > 0.5); q.lane.classList.toggle('dim', !on && h > 0.5);
        }));

        // rewards: Task fills the successes, the Trajectory reward adds a part to the failures
        rows.s.forEach((q, i) => {
          const a = r.s[i] * seg(t, w.task + i * 0.03, w.task + 0.5 * fast + i * 0.03) * keep, b = r.traj[i] * seg(t, w.eff + i * 0.07 * fast, w.eff + (0.8 + i * 0.07) * fast) * keep;
          set(q.task, q.rew(0, a)); set(q.traj, q.rew(0, b));
          const v = seg(t, w.adv + i * 0.03, w.adv + 0.6 * fast + i * 0.03) * keep, x = r.adv[i] * v, y = lerp(x, r.up[i] * v, tr ? 0 : seg(t, w.eff, w.eff + 0.7));
          set(q.av, { ...q.adv(0, x), class: x < 0 ? 'b-no' : 'b-ok' });
          set(q.ex, q.adv(x, y)); q.ex.style.opacity = y - x > 0.01 ? 1 : 0;
          if (!tr && r.s[i]) { const e = q.adv(x, y); set(V, S.L.W > 500 ? { x: e.x + e.width + 8, y: e.y + 11 } : { x: e.x + 17, y: e.y + 11 }); }
        });
        V.style.opacity = tr ? 0 : seg(t, w.eff + 0.4, w.eff + 0.8) * keep;

        // the two signals: one enters at the reward, the other at the advantage
        const s1 = seg(t, w.sig, w.sig + 0.6 * fast), s2 = seg(t, w.sig + 0.6 * fast, w.sig + 1.2 * fast);
        show('gt', seg(t, w.sig - 0.2, w.sig + 0.2), keep);
        show('vt', tr ? s1 : 0, keep); show('dt', tr ? s2 : 0, keep); show('vb', tr ? 0 : s1, keep); show('db', tr ? 0 : s2, keep);
        dim('traj', seg(t, at(2, 0.3), at(2, 0.9))); dim('boost', seg(t, at(4, 2.2), at(4, 2.8)));
        hot('traj', tr && s1 > 0.6 && keep > 0.5); hot('boost', !tr && s1 > 0.6 && keep > 0.5);

        // group advantages, one policy step, back to the student
        const g = seg(t, w.adv - 0.1, w.adv + 0.3) * keep, u = seg(t, w.up - 0.3 * fast, w.up);
        show('gs', g); show('ga', seg(t, w.adv, w.adv + 0.4), keep); show('au', u, keep);
        dim('update', seg(t, W[0].up - 0.2, W[0].up + 0.2)); hot('update', t > w.up && keep > 0.5);
        const lp = k ? 1 : seg(t, w.up + 0.2, w.up + 1.2), on = t > w.up + (k ? 0 : 1.1) && keep > 0.5;
        show('loop', lp, on || !k ? 1 : 0.35); S.flow('loop', t, on && !(reduce && t >= S.dur) ? 1 : 0);
        hot('student', on);
      },
    });
  }

  /* ---------- 2. Robota-PD-Fast: one square is 10 thinking tokens of one turn ---------- */
  {
    const y = RSD_DATA.cot_training.tokens, N = y.length;   // thinking tokens per turn at training steps 1 to 40
    const mean = y.map((_, i) => { const r = Math.min(2, i, N - 1 - i), a = y.slice(i - r, i + r + 1); return a.reduce((p, q) => p + q, 0) / a.length; });   // 5-step mean, the bold line of the chart in the next section
    const FIRST = Math.round(y[0] / 10), MAX = Math.round(Math.max(...mean) / 10), PACE = 58;   // squares per second, the same for both
    let sq, pill, G, bk;

    figure('fast', 'Robota-PD-Fast', {
      steps: [
        [3.2, 'Checkpoint', 'One checkpoint, two efforts', 'Teacher and student both start from PEAR. The teacher is frozen.'],
        [4.0, 'Effort', 'The teacher thinks at xhigh effort', 'The student runs at low effort.'],
        [4.2, 'CoT reward', 'A penalty on long thinking', 'The CoT reward counts the thinking tokens of every turn. It takes the place of the Perceptual reward.'],
        [4.8, '40 steps', 'Thinking gets shorter', 'Over 40 training steps, an average student turn falls from 764 to 340 thinking tokens.'],
        [3.6, 'Result', 'Success goes up', 'At low effort, LIBERO <span class="nb">four-suite</span> success rises from 13.3% for PEAR to 46.3% for <span class="nb">Robota-PD-Fast.</span>'],
      ],
      parts: {
        base: source('PEAR', 'checkpoint'),
        teacher: teacher('privilege', 'xhigh effort'),
        student: student('trains at', 'low effort'),
        perc: reward('perc', 'Perceptual', '3D picks vs. ground truth'),
        cot: reward('cot', 'CoT', 'thinking tokens'),
        task: reward('task', 'Task', 'success, 0 or 1'),
        traj: reward('traj', 'Trajectory', 'object motion'),
        boost: reward('boost', 'Boost', 'beats the teacher'),
        count: ['p-num', '<b>764</b><i></i><b>340</b><span>tokens in an average turn</span>'],
        win: ['p-win', `<small>LIBERO four-suite <br>success at low effort</small><b>13.3%</b><div class="waf">${'<i></i>'.repeat(100)}</div><span>PEAR</span>`],
      },
      lay: {
        wide: { W: 1120, H: 418, p: { base: [0, 123, 108, 100], teacher: [150, 16, 196, 130], student: [150, 200, 196, 130], cot: [378, 366, 178, 48], perc: [378, 366, 178, 48], task: [566, 366, 178, 48], traj: [754, 366, 178, 48], boost: [942, 366, 178, 48], count: [722, 226, 208, 78], win: [960, 16, 160, 314] } },
        tall: { W: 344, H: 622, p: { base: [92, 0, 160, 44], teacher: [8, 74, 152, 112], student: [180, 74, 152, 112], cot: [180, 408, 152, 46], perc: [180, 408, 152, 46], task: [180, 462, 152, 46], traj: [8, 408, 152, 46], boost: [8, 462, 152, 46], count: [180, 192, 156, 48], win: [8, 526, 324, 94] } },
      },
      build(S, wide) {
        const { line, under, over } = S;
        if (wide) {
          line('bt', 'M108 173C136 173 112 81 140 81', '', 1); line('bs', 'M108 173C136 173 118 265 146 265', '', 1);
          line('tr', 'M926 81H933Q943 81 943 91V336Q943 346 933 346H893Q883 346 883 354V362', 'd', 1); line('tb', 'M943 336Q943 346 953 346H993Q1003 346 1003 354V362', 'd', 1);
          line('loop', 'M378 390H260Q248 390 248 378V336', 'g', 1);
          svg('text', { x: 378, y: 38, class: 'mf-t' }, under, 'thinking in one turn, 10 tokens per square');
        } else {
          line('bt', 'M92 22H91Q84 22 84 29V64', '', 1); line('bs', 'M252 22H249Q256 22 256 29V70', '', 1);
          line('tr', 'M84 391V404', 'd', 1); line('tb', 'M84 454V462', 'd');
          line('loop', 'M332 431H334Q341 431 341 424V138Q341 130 337 130', 'g', 1);
          [['10 thinking tokens', 214], ['per square', 231]].forEach(([s, y]) => svg('text', { x: 10, y, class: 'mf-t' }, under, s));
        }
        S.dots('loop', 3);
        // squares fill column by column on the wide stage, row by row on the tall one
        G = wide ? { x: { t: 378, s: 378 }, y: { t: 57, s: 241 }, u: 12, k: 4, n: 160 } : { x: { t: 8, s: 180 }, y: { t: 246, s: 246 }, u: 10.25, k: 15, n: 165 };
        const cell = (b, i) => (wide ? [G.x[b] + Math.floor(i / G.k) * G.u, G.y[b] + (i % G.k) * G.u] : [G.x[b] + (i % G.k) * G.u, G.y[b] + Math.floor(i / G.k) * G.u]);
        const mk = (b, i, cls) => { const [x, y] = cell(b, i); return svg('rect', { x, y, width: G.u - 2.4, height: G.u - 2.4, rx: 2, class: cls }, under); };
        sq = {
          t: [...Array(G.n)].map((_, i) => { const r = mk('t', i, 'tok t'), f = Math.floor(i / G.k) / Math.floor((G.n - 1) / G.k); r.style.setProperty('--o', clamp((1.02 - f) * 5)); return r; }),   // the teacher's thinking runs on past the edge
          s: [...Array(MAX)].map((_, i) => mk('s', i, 'tok s' + (i < FIRST ? '' : ' more'))),
        };
        bk = svg('path', { class: 'ln g' }, under);
        pill = {};
        ['t', 's'].forEach(b => { const g = svg('g', { class: 'act ' + b }, over); svg('rect', { width: 62, height: 26, rx: 13 }, g); svg('text', { x: 31, y: 17.5, 'text-anchor': 'middle' }, g, 'action'); pill[b] = g; });
      },
      draw(t, S) {
        const { at, show, dim, hot, n } = S, wide = S.L.W > 500;

        // one checkpoint becomes teacher and student
        const p = seg(t, 0.2, 1.0);
        show('bt', p); show('bs', p); const c = seg(t, 0, 0.6, 'out'); dim('teacher', c); dim('student', c);
        n.teacher.style.setProperty('--frz', seg(t, 1.7, 2.3));
        text(n.teacher.querySelector('.st'), t < 1.8 ? 'from PEAR' : 'frozen, no gradient');

        // both think at the same pace, then act; during training the student's turn shrinks
        const k = clamp((t - at(3, 0.4)) / 3.8) * (N - 1), i = Math.min(N - 2, Math.floor(k)), v = lerp(mean[i], mean[i + 1], k - i);
        const run = Math.max(0, (t - at(1, 0.3)) * PACE), ns = Math.min(run, Math.round(v / 10)), nt = Math.min(run, G.n);
        sq.t.forEach((r, j) => r.classList.toggle('on', j < nt)); sq.s.forEach((r, j) => r.classList.toggle('on', j < ns));
        const size = c => (c / G.k + 0.5) * G.u, now = t > at(3) ? v / 10 : FIRST;   // how far a block of squares reaches
        const end = (b, c) => (wide ? [G.x[b] + size(c) + 4, G.y[b] + 1.8 * G.u - 11] : [G.x[b] + 45, G.y[b] + size(c) + 5]);
        set(pill.s, { transform: `translate(${end('s', now)})` }); set(pill.t, { transform: `translate(${end('t', G.n)})` });
        pill.s.style.opacity = seg(run, FIRST, FIRST + 14); pill.t.style.opacity = seg(run, G.n, G.n + 14);
        n.count.style.opacity = seg(run, FIRST - 20, FIRST + 14);
        n.count.style.setProperty('--go', k / (N - 1)); n.count.classList.toggle('done', k >= N - 1); n.count.classList.toggle('run', t > at(3));
        text(n.student.querySelector('.st'), t < 1.8 ? 'from PEAR' : t < at(3) ? 'keeps training' : `step ${Math.round(k) + 1} of ${N}`);

        // rewards: the CoT reward takes the slot of the Perceptual reward and measures the thinking
        const row = seg(t, at(2, 0), at(2, 0.5)), out = seg(t, at(2, 0.5), at(2, 1.2)), put = seg(t, at(2, 1.0), at(2, 1.8), 'back');
        ['task', 'traj', 'boost'].forEach(q => dim(q, row));
        n.perc.style.opacity = lerp(0.28, 1, row) * (1 - out); n.perc.style.transform = `translateY(${-34 * out}px) rotate(${-5 * out}deg)`;
        n.cot.style.opacity = clamp(put * 1.5); n.cot.style.transform = `translateY(${34 * (1 - put)}px)`;
        hot('cot', t > at(2, 1.7) && t < at(4));
        const m = seg(t, at(2, 1.7), at(2, 2.5));
        if (wide) { const a = lerp(449, G.x.s, m), b = lerp(449, G.x.s + size(now) - 5, m); set(bk, { d: `M449 366V306M${a} 300V312M${a} 306H${b}M${b} 300V312` }); }
        else { const a = G.y.s, b = a + size(now) - 2; set(bk, { d: `M180 431H177Q170 431 170 424V${lerp(424, a, m)}M165 ${a}H175M165 ${b}H175` }); }
        bk.style.opacity = m;
        show('tr', seg(t, at(2, 0.1), at(2, 0.9)), 0.85); show('tb', seg(t, at(2, 0.6), at(2, 0.9)), 0.85);
        const go = seg(t, at(2, 2.4), at(2, 3.2)), on = go >= 1 && t < at(4);
        show('loop', go, on ? 1 : 0.45); S.flow('loop', t, on ? 1 : 0); hot('student', on && t > at(3));

        // success on the full evaluation, one square per percent
        const w = seg(t, at(4, 0.3), at(4, 1.9)), s = lerp(13.3, 46.3, w);
        dim('win', seg(t, at(4, 0), at(4, 0.4)) + seg(t, 0.4, 1.2) * 0.45); hot('win', w > 0);
        text(n.win.children[1], s.toFixed(1) + '%');
        [...n.win.children[2].children].forEach((c, j) => c.classList.toggle('on', j < Math.round(s)));
        text(n.win.lastChild, w > 0 ? 'Robota-PD-Fast' : 'PEAR'); n.win.classList.toggle('ours', w > 0);
      },
    });
  }

  /* ---------- 3. Robota-PD-Lite: two stages from left to right, track length is compute ---------- */
  {
    const C = RSD_DATA.curves, last = a => a[a.length - 1], bare = s => s.replace(/^<svg[^>]*>|<\/svg>$/g, '');
    const XT = last(C.teacher.x), X1 = C.stage2_x, X2 = last(C.student2.x);   // thousands of equivalent H100 GPU-hours: the teacher, the student after Stage 1 and after Stage 2
    let P, av;

    figure('stages', 'Two-stage training', {
      steps: [
        [2.8, 'Base model', 'One base model, two runs', 'Teacher and student both start from Qwen3.8-27B.'],
        [5.2, 'Stage 1', 'Stage 1: they train separately', 'The teacher gets simulator ground truth as its privilege. The student sees RGB only.'],
        [3.4, 'Freeze', 'The teacher is frozen', 'It stops learning and serves as the reference in Stage 2.'],
        [5.2, 'Stage 2', 'Stage 2: the student continues', 'Both try the same tasks from the same start. Where only one succeeds, the student gets a Trajectory reward or a Boost.'],
        [3.6, 'Result', 'The student works alone, from RGB', '72.73% on LIBERO <span class="nb">three-suite,</span> level with its teacher, for about 4.7k GPU-hours in total.'],
      ],
      parts: {
        s1: ['p-zone', '<b>Stage 1</b><span>separate training</span>'],
        s2: ['p-zone s2', '<b>Stage 2</b><span>privileged distillation</span>'],
        base: source('Base model', 'Qwen3.8-27B'),
        teacher: teacher('privilege', 'simulator ground truth'),
        student: student('sees', 'RGB only'),
        task: reward('task', 'Task', 'success, 0 or 1'),
        perc: reward('perc', 'Perceptual', '3D picks vs. ground truth'),
        traj: reward('traj', '+ Trajectory', 'object motion'),
        boost: reward('boost', '+ Boost', 'beats the teacher'),
        lt: ['p-tag', '<b>158 steps</b><span>0.6k H100 GPU-h</span><em>72.00% success</em>'],
        ls: ['p-tag r', '<b>162 steps</b><span>2k H100 GPU-h</span><em>46.33% success</em>'],
        l2: ['p-tag r', '<b>219 steps</b><span>4.7k H100 GPU-h in total</span>'],
        out: ['p-out', `<b>Robota-PD-Lite</b><strong>72.73%</strong><small>success <br>from RGB only</small>`],
      },
      lay: {
        wide: {
          W: 1120, H: 412, x0: 356, k: 131, gap: 62, t: 116, s: 302,
          p: { s1: [126, 0, 546, 408], s2: [680, 0, 308, 408], base: [0, 157, 104, 104], teacher: [144, 52, 190, 128], student: [144, 238, 190, 128], task: [354, 186, 138, 46], perc: [500, 186, 158, 46], traj: [691, 186, 132, 46], boost: [829, 186, 150, 46], lt: [454, 54, 190, 52], ls: [465, 328, 190, 60], l2: [773, 328, 204, 60], out: [1006, 242, 114, 120] },
        },
        tall: {
          W: 344, H: 608, y0: 234, k: 50, gap: 59, t: 26, s: 318,
          p: { s1: [0, 0, 344, 366], s2: [0, 374, 344, 154], base: [66, 38, 212, 40], teacher: [12, 100, 150, 110], student: [182, 100, 150, 110], task: [50, 226, 106, 34], perc: [162, 226, 132, 34], traj: [50, 416, 130, 34], boost: [186, 416, 108, 34], lt: [50, 268, 130, 52], ls: [150, 304, 144, 52], l2: [130, 460, 164, 40], out: [40, 550, 296, 56] },
        },
      },
      build(S, wide) {
        const { line, under, over, L } = S;
        // place on a track after v thousand GPU-hours; h goes from 0 to 1 on the way from the first panel into the second
        P = (b, v, h = 0) => { const g = (wide ? L.x0 : L.y0) + v * L.k + h * L.gap; return wide ? [g, L[b]] : [L[b], g]; };
        const track = (k, a, b, cls) => line(k, `M${a}L${b}`, cls);
        if (wide) {
          line('bt', 'M104 209C130 209 108 116 134 116', '', 1); line('bs', 'M104 209C130 209 114 302 140 302', '', 1);
          line('r1', 'M396 186V128', '', 1); line('r2', 'M396 232V290', 'g', 1); line('r3', 'M579 232V290', 'g', 1);
          line('d1', 'M757 124V182', 'd', 1); line('d2', 'M904 124V182', 'd', 1); line('e1', 'M757 232V290', 'g', 1); line('e2', 'M904 232V290', 'g', 1);
          line('go', `M${P('s', X2, 1)[0] + 20} ${L.s}H${L.p.out[0] - 5}`, 'g', 1);
        } else {
          line('bt', 'M87 78V90', '', 1); line('bs', 'M257 78V96', '', 1);
          line('r1', 'M50 243H35', '', 1); line('r2', 'M156 243H162', 'g'); line('r3', 'M294 243H309', 'g', 1);
          line('d1', 'M30 433H46', 'd', 1); line('d2', 'M180 433H186', 'd'); line('e1', 'M180 433H186', 'g'); line('e2', 'M294 433H309', 'g', 1);
          line('go', `M${L.s} ${P('s', X2, 1)[1] + 20}V${L.p.out[1] - 5}`, 'g', 1);
        }
        [['t', 0, XT, 0], ['s', 0, X1, 0], ['s', X1, X2, 1]].forEach(([b, v0, v1, h]) => svg('path', { d: `M${P(b, v0, h)}L${P(b, v1, h)}`, class: 'rail ' + b }, under));
        S.ice = svg('path', { d: `M${P('t', XT)}L${P('t', X2, 1)}`, class: 'ice' }, under);
        track('hop', P('s', X1), P('s', X1, 1), 'g');
        track('t1', P('t', 0), P('t', XT), 'trk d'); track('s1', P('s', 0), P('s', X1), 'trk g'); track('s2', P('s', X1, 1), P('s', X2, 1), 'trk g');
        av = {};
        ['t', 's'].forEach(b => {
          const q = svg('g', { class: 'av ' + b }, over);
          if (b === 't') svg('rect', { x: -21, y: -21, width: 42, height: 42, rx: 14, class: 'ring' }, q);
          svg('rect', { x: -16, y: -16, width: 32, height: 32, rx: 10 }, q);
          const ic = svg('g', { transform: 'translate(-9.5 -9.5) scale(.79)', class: 'g' }, q); ic.innerHTML = bare(ICON[b === 't' ? 'teacher' : 'student']);
          if (b === 't') { const f = svg('g', { transform: 'translate(17 -17)', class: 'ice2' }, q); svg('circle', { r: 9.5 }, f); svg('g', { transform: 'translate(-6 -6) scale(.5)', class: 'g' }, f).innerHTML = bare(ICON.snow); }
          av[b] = q;
        });
      },
      draw(t, S) {
        const { at, show, dim, hot, n } = S;
        // one base model, two copies
        const p = seg(t, 0.2, 1.0), in1 = seg(t, at(1, -0.5), at(1, 0.3)), in2 = seg(t, at(2, 1.6), at(2, 2.4));
        show('bt', p); show('bs', p); const c = seg(t, 0, 0.6, 'out'); dim('teacher', c); dim('student', c);
        n.s1.style.setProperty('--on', in1); n.s2.style.setProperty('--on', in2);

        // Stage 1: both runs on one clock of GPU-hours, the teacher is done first
        const u = clamp((t - at(1, 0.5)) / 4.1) * X1, st = Math.min(1, u / XT), ss = u / X1;
        // freeze, hand over, then both go through Stage 2 side by side
        const ice = seg(t, at(2, 0.1), at(2, 0.8)), move = seg(t, at(2, 0.9), at(2, 2.4)), hop = seg(t, at(2, 1.8), at(2, 2.6)), v = clamp((t - at(3, 0.5)) / 4.0), x = lerp(X1, X2, v);
        const pt = P('t', v > 0 ? x : lerp(Math.min(u, XT), X1, move), move), ps = P('s', v > 0 ? x : u, hop), born = seg(t, at(1, 0), at(1, 0.4), 'back'), done = seg(t, at(4, 0), at(4, 0.6));
        set(av.t, { transform: `translate(${pt}) scale(${born.toFixed(3)})` }); set(av.s, { transform: `translate(${ps}) scale(${born.toFixed(3)})` });
        av.t.style.setProperty('--frz', ice); av.t.style.opacity = 1 - 0.65 * done; n.teacher.style.setProperty('--frz', ice);
        show('t1', st); show('s1', ss); show('hop', hop); show('s2', v);
        S.ice.style.opacity = 0.9 * seg(t, at(2, 0.7), at(2, 1.3)) * (1 - 0.6 * done);
        text(n.teacher.querySelector('.st'), t < at(1, 0.5) ? 'from the base model' : st < 1 ? `step ${Math.max(1, Math.round(158 * st))} of 158` : ice < 0.5 ? 'step 158 of 158' : 'frozen, no gradient');
        text(n.student.querySelector('.st'), t < at(1, 0.5) ? 'from the base model' : v <= 0 ? `step ${Math.max(1, Math.round(162 * ss))} of 162` : `${S.L.W > 500 ? 'Stage 2, ' : ''}step ${Math.max(1, Math.round(219 * v))} of 219`);

        // rewards: Task for both, Perceptual for the student, and in Stage 2 the two signals of the teacher
        const r = seg(t, at(1, 0.4), at(1, 1.1)), off = 1 - seg(t, at(2, 0), at(2, 0.5));
        dim('task', r); dim('perc', r); ['r1', 'r2', 'r3'].forEach(k => show(k, r, lerp(0.25, 1, off)));
        const a = seg(t, at(3, 0.5), at(3, 1.1)), b = seg(t, at(3, 1.1), at(3, 1.7));
        [['traj', 'd1', 'e1'], ['boost', 'd2', 'e2']].forEach(([k, d, e], i) => {
          const w = seg(t, at(3, 0.3 + i * 0.5), at(3, 0.9 + i * 0.5));
          dim(k, w); show(d, i ? b : a); show(e, seg(t, at(3, 0.9 + i * 0.6), at(3, 1.5 + i * 0.6)));
          hot(k, v > 0 && v < 1 && w > 0.5 && Math.floor(t / 0.9) % 2 === i);
        });

        // what each run took, and what it reached
        const pop = (k, a) => { const f = seg(t, a, a + 0.4, 'out'); n[k].style.opacity = f; n[k].style.transform = `translateY(${(1 - f) * 8}px)`; };
        pop('lt', at(1, 0.5) + 4.1 * XT / X1); pop('ls', at(1, 4.6)); pop('l2', at(3, 4.5));
        const f = seg(t, at(4, 0.9), at(4, 1.5)); [n.lt, n.ls].forEach(e => { e.lastChild.style.opacity = f; });
        show('go', seg(t, at(4, 0), at(4, 0.5))); dim('out', seg(t, at(4, 0.3), at(4, 0.9))); hot('out', t > at(4, 0.6));
        n.out.children[1].style.opacity = n.out.children[2].style.opacity = seg(t, at(4, 0.6), at(4, 1.1));
      },
    });
  }
})();
