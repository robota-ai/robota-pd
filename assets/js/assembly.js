/* The framework, taken apart and put together. */
(() => {
  const root = document.getElementById('fig-assembly');
  if (!root) return;
  const { clamp, lerp, seg, svg, set, el, player, reduce } = RSD;
  const stage = root.querySelector('.asm-stage'), box = root.querySelector('.asm-box');

  const I = (d, extra = '') => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${extra}</svg>`;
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
    snow: I('<path d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2 3.8 16.8M9.5 4 12 6.4 14.500 4M9.500 20 12 17.600 14.500 20"/>'),
  };

  /* chapters: [length in seconds, short name, title, text] */
  const CH = [
    [4.0, 'Parts', 'The parts', 'A base model, a privileged teacher, a student, four rewards, a Boost and one policy update.'],
    [7.0, 'Stage 1', 'Two separate runs', 'Teacher and student train separately from the same base model. The teacher is privileged with simulator truth. The student sees RGB only.'],
    [5.4, 'Freeze', 'Stage 2: freeze the teacher', 'The teacher stops changing. The student keeps training, and both start every task from the same state.'],
    [6.2, 'Roll out', 'Eight against eight', 'Every task runs 8 student and 8 teacher rollouts. The student learns from its own rollouts and is compared with the teacher.'],
    [6.4, 'Trajectory', 'Teacher succeeds, student fails', 'Each failed student rollout is scored by how close its object motion came to the best-\u2060aligned successful teacher rollout.'],
    [5.8, 'Boost', 'Student succeeds, every teacher fails', 'The Boost raises the advantage of that success, so the student can keep going past its teacher.'],
    [5.6, 'Update', 'Only the student is updated', 'Rewards become advantages inside each student group. The policy takes one step, and the next round begins.'],
    [7.0, 'Fast', 'Robota-PD-Fast: a teacher that thinks more', 'The privilege is xhigh over low effort. Both start from the PEAR checkpoint, and the CoT reward replaces the Perceptual reward.'],
    [7.0, 'Lite', 'Robota-PD-Lite: a teacher that sees more', 'The privilege is simulator truth over RGB. Both start Stage 1 from Qwen3.8-27B, and the Perceptual reward replaces the CoT reward.'],
    [3.6, 'All', 'One framework, two uses', 'Change the privilege of the teacher and the reward terms that are plugged in. The loop stays the same.'],
  ];
  const T0 = []; let acc = 0;
  CH.forEach(c => { T0.push(acc); acc += c[0]; });
  const DUR = acc;
  const at = (k, s = 0) => T0[k] + s;

  const PART = {
    base: { cls: 'p-base', html: `${ICON.base}<b>Base model</b><small class="v"></small>`, rot: -3 },
    teacher: { cls: 'p-pol p-t', html: `<div class="ph"><span class="ico">${ICON.teacher}</span><b>Teacher</b><i class="sym">&pi;<sub>T</sub></i></div><small class="pv">privilege</small><span class="chip2"></span><div class="stat"><span class="st"></span></div><div class="prog"><i></i></div><span class="frz">${ICON.snow}</span>`, rot: 2 },
    student: { cls: 'p-pol p-s', html: `<div class="ph"><span class="ico">${ICON.student}</span><b>Student</b><i class="sym">&pi;<sub>&theta;</sub></i></div><small class="pv">deploys with</small><span class="chip2"></span><div class="stat"><span class="st"></span></div><div class="prog"><i></i></div>`, rot: -2 },
    init: { cls: 'p-init', html: `<img src="assets/fig/scene_start.webp" alt="" width="768" height="768"><span>same start</span>`, rot: 3 },
    task: { cls: 'p-rew', html: `${ICON.task}<span><b>Task</b><small>success, 0 or 1</small></span>`, rot: 2 },
    perc: { cls: 'p-rew', html: `${ICON.perc}<span><b>Perceptual</b><small>3D picks vs. truth</small></span><em>Lite</em>`, rot: -2 },
    traj: { cls: 'p-rew', html: `${ICON.traj}<span><b>Trajectory</b><small>object motion</small></span>`, rot: 1.5 },
    cot: { cls: 'p-rew', html: `${ICON.cot}<span><b>CoT</b><small>thinking tokens</small></span><em>Fast</em>`, rot: -2 },
    boost: { cls: 'p-rew', html: `${ICON.boost}<span><b>Boost</b><small>beats the teacher</small></span>`, rot: 2 },
    update: { cls: 'p-upd', html: `${ICON.update}<b>Policy update</b><small>student only</small>`, rot: 3 },
  };
  /* resting place of every part, for a wide and a tall stage */
  const LAY = {
    wide: {
      W: 1180, H: 600, k: [1.07, 1.22], x0: 66, vw: 1048,
      p: { base: [102, 240, 112, 110], teacher: [262, 78, 200, 148], student: [262, 364, 200, 148], init: [310, 243, 104, 104],
        task: [744, 151, 162, 48], perc: [744, 211, 162, 48], traj: [744, 271, 162, 48], cot: [744, 331, 162, 48], boost: [744, 391, 162, 48], update: [958, 240, 122, 110] },
    },
    tall: {
      W: 360, H: 588, k: [1, 1.03], x0: 0, vw: 360,
      p: { base: [96, 10, 168, 46], teacher: [6, 92, 166, 138], student: [188, 92, 166, 138], init: [145, 244, 70, 70],
        task: [6, 392, 166, 46], perc: [188, 392, 166, 46], traj: [6, 446, 166, 46], cot: [188, 446, 166, 46], boost: [6, 500, 166, 46], update: [188, 500, 154, 62] },
    },
  };
  const A = { t: [1, 1, 0, 1, 1, 1, 0, 1], s: [0, 1, 0, 0, 0, 1, 0, 0] };   // example outcomes: the teacher solves it
  const B = { t: [0, 0, 0, 0, 0, 0, 0, 0], s: [0, 0, 0, 1, 0, 0, 0, 0] };   // example outcomes: only the student does

  const node = {};
  for (const k in PART) node[k] = el('div', 'part ' + PART[k].cls, stage, PART[k].html);
  const g = svg('svg', { class: 'asm-lines', 'aria-hidden': 'true' });
  stage.prepend(g);
  const top = svg('svg', { class: 'asm-lines asm-top', 'aria-hidden': 'true' });
  stage.appendChild(top);

  let L, name, lines = {}, lanes = { t: [], s: [] };

  function build(kind) {
    name = kind; L = LAY[kind];
    stage.style.width = L.W + 'px'; stage.style.height = L.H + 'px';
    stage.dataset.kind = kind;
    [g, top].forEach(s => { s.innerHTML = ''; set(s, { viewBox: `0 0 ${L.W} ${L.H}`, width: L.W, height: L.H }); });
    for (const k in L.p) { node[k].style.width = L.p[k][2] + 'px'; node[k].style.height = L.p[k][3] + 'px'; }
    const P = L.p, wide = kind === 'wide';
    const mid = k => [P[k][0] + P[k][2] / 2, P[k][1] + P[k][3] / 2];
    const line = (id, d, cls = '') => {
      const n = svg('path', { d, class: 'ln ' + cls, pathLength: 100 }, g);
      lines[id] = { n, len: n.getTotalLength(), dash: /dash/.test(cls) };
    };
    lines = {};
    const bx = P.base, t = P.teacher, s = P.student, u = P.update, i0 = P.init;
    if (wide) {
      const y = bx[1] + bx[3] / 2, x = bx[0] + bx[2];
      line('bt', `M${x} ${y}C${x + 30} ${y} ${t[0] - 34} ${mid('teacher')[1]} ${t[0]} ${mid('teacher')[1]}`);
      line('bs', `M${x} ${y}C${x + 30} ${y} ${s[0] - 34} ${mid('student')[1]} ${s[0]} ${mid('student')[1]}`);
      line('it', `M${mid('init')[0]} ${i0[1]}V${t[1] + t[3]}`);
      line('is', `M${mid('init')[0]} ${i0[1] + i0[3]}V${s[1]}`);
      line('loop', `M${u[0] + u[2] / 2} ${u[1] + u[3]}V546Q${u[0] + u[2] / 2} 560 ${u[0] + u[2] / 2 - 14} 560H${mid('student')[0] + 14}Q${mid('student')[0]} 560 ${mid('student')[0]} 546V${s[1] + s[3] + 4}`, 'g');
      const trunk = 722, tr2 = 932, ym = 295;
      line('ot', `M704 ${mid('teacher')[1]}H${trunk - 12}Q${trunk} ${mid('teacher')[1]} ${trunk} ${mid('teacher')[1] + 12}V283Q${trunk} 295 ${trunk + 12} 295H${P.traj[0]}`, 'd');
      line('os', `M704 ${mid('student')[1]}H${trunk - 12}Q${trunk} ${mid('student')[1]} ${trunk} ${mid('student')[1] - 12}V307Q${trunk} 295 ${trunk + 12} 295H${P.traj[0]}`, 'g');
      line('ob', `M704 ${mid('student')[1]}H${trunk - 10}Q${trunk} ${mid('student')[1]} ${trunk + 8} ${mid('student')[1] - 8}Q${trunk + 12} 415 ${P.boost[0]} 415`, 'g');
      ['task', 'perc', 'traj', 'cot', 'boost'].forEach(k => {
        const yk = mid(k)[1], x0 = P[k][0] + P[k][2];
        line('u_' + k, yk === ym ? `M${x0} ${ym}H${u[0]}` : `M${x0} ${yk}H${tr2 - 10}Q${tr2} ${yk} ${tr2} ${yk + (yk < ym ? 10 : -10)}V${ym + (yk < ym ? -10 : 10)}Q${tr2} ${ym} ${tr2 + 10} ${ym}H${u[0]}`, 'g');
        line('o_' + k, `M704 ${mid('student')[1]}H${trunk - 10}Q${trunk} ${mid('student')[1]} ${trunk} ${mid('student')[1] - 10}V${yk + 10}Q${trunk} ${yk} ${trunk + 10} ${yk}H${P[k][0]}`, 'g');
      });
      line('r_t', `M${P.task[0]} ${mid('task')[1]}H${t[0] + t[2] + 6}`, 'dash');
      line('r_s', `M${P.task[0]} ${mid('task')[1] + 8}C640 ${mid('task')[1] + 8} 640 ${mid('student')[1] - 16} ${s[0] + s[2] + 6} ${mid('student')[1] - 16}`, 'dash');
      line('r_p', `M${P.perc[0]} ${mid('perc')[1]}C640 ${mid('perc')[1]} 660 ${mid('student')[1] + 12} ${s[0] + s[2] + 6} ${mid('student')[1] + 12}`, 'dash');
    } else {
      const y = bx[1] + bx[3];
      line('bt', `M${mid('base')[0]} ${y}C${mid('base')[0]} ${y + 24} ${mid('teacher')[0]} ${y + 10} ${mid('teacher')[0]} ${t[1]}`);
      line('bs', `M${mid('base')[0]} ${y}C${mid('base')[0]} ${y + 24} ${mid('student')[0]} ${y + 10} ${mid('student')[0]} ${s[1]}`);
      line('it', `M${i0[0]} ${i0[1] + 18}H132Q122 ${i0[1] + 18} 122 ${i0[1] + 8}V${t[1] + t[3]}`);
      line('is', `M${i0[0] + i0[2]} ${i0[1] + 18}H228Q238 ${i0[1] + 18} 238 ${i0[1] + 8}V${s[1] + s[3]}`);
      line('loop', `M${u[0] + u[2]} ${mid('update')[1]}H347Q357 ${mid('update')[1]} 357 ${mid('update')[1] - 10}V80Q357 72 348 72H${mid('student')[0] + 50}Q${mid('student')[0] + 40} 72 ${mid('student')[0] + 40} 80V${s[1] - 3}`, 'g');
      line('ot', `M86 366V380Q86 384 92 384H168Q180 384 180 396V457Q180 469 176 469H${P.traj[0] + P.traj[2]}`, 'd');
      line('os', `M274 366V380Q274 384 268 384H192Q180 384 180 396V457Q180 469 176 469H${P.traj[0] + P.traj[2]}`, 'g');
      line('ob', `M274 366V380Q274 384 268 384H192Q180 384 180 396V511Q180 523 176 523H${P.boost[0] + P.boost[2]}`, 'g');
      ['task', 'perc', 'traj', 'cot', 'boost'].forEach(k => {
        const left = P[k][0] < 100, x0 = left ? P[k][0] + P[k][2] : P[k][0], yk = mid(k)[1];
        line('u_' + k, `M${x0} ${yk}H180V531H${u[0]}`, 'g');
        line('o_' + k, `M274 366V380Q274 384 268 384H180V${yk}H${x0}`, 'g');
      });
      line('r_t', `M89 392V${t[1] + t[3] + 6}`, 'dash');
      line('r_s', `M150 392C150 330 250 330 250 ${s[1] + s[3] + 6}`, 'dash');
      line('r_p', `M290 392V${s[1] + s[3] + 6}`, 'dash');
    }
    // rollouts: eight lanes per branch with a runner and an outcome mark each
    ['t', 's'].forEach(b => {
      const c = b === 't' ? t : s;
      lanes[b] = [...Array(8)].map((_, i) => {
        let d, end;
        if (wide) {
          const y = mid(b === 't' ? 'teacher' : 'student')[1];
          end = [690, y - 66.5 + 19 * i];
          d = `M${c[0] + c[2]} ${y}C${c[0] + c[2] + 90} ${y} ${c[0] + c[2] + 70} ${end[1]} ${end[0] - 10} ${end[1]}`;
        } else {
          const x = c[0] + c[2] / 2 + (b === 't' ? -34 : 34);
          end = [(b === 't' ? 16 : 204) + 20 * i, 354];
          d = `M${x} ${c[1] + c[3]}C${x} ${c[1] + c[3] + 60} ${end[0]} ${c[1] + c[3] + 50} ${end[0]} ${end[1] - 10}`;
        }
        const n = svg('path', { d, class: 'lane-l ' + b, pathLength: 100 }, g);
        const run = svg('circle', { r: 3.6, class: 'runner ' + b }, top);
        const mk = svg('g', { class: 'mk' }, top);
        svg('circle', { r: 8 }, mk); svg('path', { d: '' }, mk);
        return { n, len: n.getTotalLength(), run, mk, end };
      });
    });
    lines.flow = [...Array(5)].map(() => svg('circle', { r: 4, class: 'flow' }, top));
  }

  const show = (id, p, o = 1) => {
    const l = lines[id]; if (!l) return;
    p = clamp(p);
    l.n.style.opacity = p > 0 ? o * (l.dash ? p : 1) : 0;
    if (!l.dash) l.n.style.strokeDasharray = `${p * 100} 200`;
  };
  const pt = (l, f) => l.n.getPointAtLength(clamp(f) * l.len);
  const win = (t, a, b, f = 0.4) => clamp((t - a) / f) * clamp((b - t) / f);   // fades in after a, out before b

  /* when each part leaves its loose position and drops into its slot */
  const DOCK = { base: at(1, 0), teacher: at(1, 0.25), student: at(1, 0.25), task: at(1, 1.0), perc: at(1, 1.0), init: at(2, 1.1), traj: at(4, 0.1), boost: at(5, 0.9), update: at(6, 0.1), cot: at(7, 1.2) };
  /* when each rollout round starts, how long it runs, and how it ends */
  const RUNS = [[at(3, 0.2), 2.6, A], [at(5, 0.1), 1.0, B], [at(7, 2.0), 1.6, A], [at(8, 1.0), 1.6, A], [at(9, 0.1), 1.2, A]];

  const text = (n, s) => { if (n.textContent !== s) n.textContent = s; };
  const swap = (t, when) => clamp(Math.abs(t - when) / 0.28);

  function draw(t) {
    const ch = T0.reduce((a, s, i) => (t >= s - 1e-6 ? i : a), 0);
    const last = ch === CH.length - 1;
    const P = L.p, cx = L.W / 2, cy = L.H / 2 - (name === 'wide' ? 5 : -30);
    const isFast = t >= at(7) && t < at(8);
    // the Perceptual reward is out during Fast, the CoT reward is out during Lite, both are in at the end
    const percOut = (a, b, c, d) => seg(t, at(7, a), at(7, b)) * (1 - seg(t, at(8, c), at(8, d))), cotOut = (a, b, c, d) => seg(t, at(8, a), at(8, b)) * (1 - seg(t, at(9, c), at(9, d)));

    // parts
    for (const k in P) {
      const [x, y, w, h] = P[k];
      let d = seg(t, DOCK[k], DOCK[k] + 0.95, 'back');
      if (k === 'perc') d *= 1 - percOut(0.6, 1.4, 0.2, 1.0);
      if (k === 'cot') d *= 1 - cotOut(0.2, 1.0, 0, 0.8);
      const ex = cx + (x + w / 2 - cx) * L.k[0] - w / 2, ky = /p-rew/.test(PART[k].cls) ? lerp(L.k[1], 1, seg(t, at(1), at(1, 0.6))) : L.k[1], ey = Math.max(name === 'wide' ? 0 : 12, cy + (y + h / 2 - cy) * ky - h / 2);
      const bob = (1 - clamp(d)) * Math.sin(t * 1.5 + x * 0.02 + y * 0.013) * 3;
      let o = lerp(t < at(1) ? 1 : lerp(1, 0.3, seg(t, at(1), at(1, 0.6))), 1, clamp(d));
      if (k === 'base') o = lerp(o, 0.45, seg(t, at(2), at(2, 0.8)) * (1 - seg(t, at(7), at(7, 0.5))));
      node[k].style.transform = `translate(${lerp(ex, x, d).toFixed(2)}px,${(lerp(ey, y, d) + bob).toFixed(2)}px) rotate(${(PART[k].rot * (1 - d)).toFixed(2)}deg)`;
      node[k].style.opacity = o.toFixed(3);
      node[k].classList.toggle('loose', d < 0.5);
    }

    // connections
    const stage1 = seg(t, at(1, 0.9), at(1, 1.5)) * (1 - seg(t, at(2), at(2, 0.6)));
    const bp = seg(t, at(1, 0.8), at(1, 1.6));
    show('bt', bp, lerp(1, 0.25, seg(t, at(2), at(2, 0.8)) * (1 - seg(t, at(7), at(7, 0.6)))));
    show('bs', bp, lerp(1, 0.25, seg(t, at(2), at(2, 0.8)) * (1 - seg(t, at(7), at(7, 0.6)))));
    ['r_t', 'r_s', 'r_p'].forEach(k => show(k, stage1));
    const ip = seg(t, at(2, 1.9), at(2, 2.6));
    show('it', ip); show('is', ip);

    // Stage 1 progress: both runs share one clock, the teacher reaches step 158 first
    const run1 = clamp((t - at(1, 1.5)) / 3.9);
    const st = Math.min(158, Math.round(158 * run1 / 0.28)), ss = Math.round(162 * run1);
    const frozen = seg(t, at(2, 0.2), at(2, 0.9));
    node.teacher.style.setProperty('--frz', frozen.toFixed(3));
    node.teacher.querySelector('.prog i').style.width = (st / 158 * 100) + '%';
    node.student.querySelector('.prog i').style.width = (ss / 162 * 100) + '%';
    const pr = 1 - seg(t, at(2), at(2, 0.5));
    [node.teacher, node.student].forEach(n => { n.querySelector('.prog').style.opacity = run1 > 0 ? pr : 0; });
    text(node.teacher.querySelector('.st'), t < at(1, 1.2) ? 'trains in Stage 1' : t < at(2, 0.35) ? `Stage 1, step ${st} of 158` : 'frozen, no gradient');
    text(node.student.querySelector('.st'), t < at(1, 1.2) ? 'trainable' : t < at(2, 0.35) ? `Stage 1, step ${ss} of 162` : 'keeps training');
    const chip = (n, lite, fast, all) => {
      const s = t < at(7, 0.3) ? lite : t < at(8, 0.3) ? fast : t < at(9, 0.2) ? lite : all;
      text(n, s); n.style.opacity = Math.min(swap(t, at(7, 0.3)), swap(t, at(8, 0.3)), swap(t, at(9, 0.2)));
    };
    chip(node.teacher.querySelector('.chip2'), 'simulator truth', 'xhigh effort', 'xhigh or truth');
    chip(node.student.querySelector('.chip2'), 'RGB only', 'low effort', 'low or RGB');
    chip(node.base.querySelector('.v'), 'Qwen3.8-27B', 'PEAR', 'PEAR / Qwen3.8');

    // rollouts
    let R = null; RUNS.forEach(r => { if (t >= r[0]) R = r; });
    const lane = seg(t, at(3, 0), at(3, 0.8));
    const inA = win(t, at(4, 0.9), at(5)), inB = win(t, at(5, 1.3), at(6));
    ['t', 's'].forEach(b => lanes[b].forEach((q, i) => {
      q.n.style.strokeDasharray = `${lane * 100} 200`;
      q.n.style.opacity = lane > 0 ? 1 : 0;
      const u = R ? clamp((t - R[0] - i * 0.05) / (R[1] - 0.4)) : 0;
      const live = R && u > 0 && u < 1;
      q.run.style.opacity = live ? 1 : 0;
      if (live) { const p = q.n.getPointAtLength(RSD.EASE.io(u) * q.len); set(q.run, { cx: p.x, cy: p.y }); }
      const ok = R ? R[2][b][i] : 0;
      const m = R ? seg(t, R[0] + R[1] - 0.4 + i * 0.05, R[0] + R[1] + i * 0.05, 'back') : 0;
      q.mk.style.opacity = m > 0 ? 1 : 0;
      let hot = 0, dim = 0;
      if (inA) { if (b === 's' && !ok) hot = inA; else if (b === 't' && i === 3) hot = inA; else dim = inA; }
      if (inB) { if (b === 's' && ok) hot = inB; else dim = inB; }
      const pulse = hot * (0.16 + 0.06 * Math.sin(t * 6));
      set(q.mk, { transform: `translate(${q.end[0]} ${q.end[1]}) scale(${(m * (1 + pulse)).toFixed(3)})`, class: 'mk ' + (ok ? 'ok' : 'no') });
      q.mk.style.opacity = m > 0 ? 1 - 0.65 * dim : 0;
      set(q.mk.lastChild, { d: ok ? 'M-3.6 .3 -1.2 2.8 3.8 -2.6' : 'M-2.8 -2.8 2.8 2.8M2.8 -2.8-2.8 2.8' });
      q.n.classList.toggle('hot', hot > 0.5); q.n.classList.toggle('dim', dim > 0.5);
    }));

    // scoring
    const sA = seg(t, at(4, 1.0), at(4, 1.9)) * (1 - seg(t, at(5), at(5, 0.3))), sB = seg(t, at(5, 1.6), at(5, 2.4)) * (1 - seg(t, at(6), at(6, 0.3)));
    show('ot', sA); show('os', sA); show('ob', sB);
    const loopOn = seg(t, at(6, 0.2), at(6, 0.9));
    ['task', 'perc', 'traj', 'cot', 'boost'].forEach(k => {
      let on = loopOn;
      if (k === 'perc') on *= 1 - percOut(0.4, 0.8, 1.0, 1.5);
      if (k === 'cot') on *= seg(t, at(7, 1.9), at(7, 2.4)) * (1 - cotOut(0, 0.4, 0.6, 1.0));
      show('o_' + k, on, 0.8); show('u_' + k, seg(on, 0.4, 1, 'lin'), 0.8);
      node[k].classList.toggle('hot', (k === 'traj' && inA > 0.5) || (k === 'boost' && inB > 0.5) || (k === 'cot' && isFast && t > at(7, 2)) || (k === 'perc' && t > at(8, 1.2) && t < at(9)));
    });
    const lp = seg(t, at(6, 1.1), at(6, 2.4));
    show('loop', lp);
    node.student.classList.toggle('hot', t > at(6, 2.3) && t < at(7));
    node.update.classList.toggle('hot', t > at(6, 0.8) && t < at(7));
    node.teacher.classList.toggle('hot', (t > at(7) && t < at(9)));
    lines.flow.forEach((c, i) => {
      const on = lp >= 1 && !(reduce && t >= DUR);
      c.style.opacity = on ? 1 : 0;
      if (on) { const p = pt(lines.loop, ((t * 0.28 + i / 5) % 1)); set(c, { cx: p.x, cy: p.y }); }
    });
    root.querySelector('.asm-stage').classList.toggle('done', last);

    // caption and step chips
    if (draw.ch !== ch && !tw) {   // no flicker through the other steps while taking apart or putting together
      draw.ch = ch;
      root.querySelector('.asm-cap h3').textContent = CH[ch][2];
      root.querySelector('.asm-cap p').textContent = CH[ch][3];
      chips.forEach((c, i) => c.setAttribute('aria-pressed', i === ch));
      const c = chips[ch], sc = c.parentNode;
      if (sc.scrollWidth > sc.clientWidth && performance.now() > hold) sc.scrollTo({ left: c.offsetLeft - sc.clientWidth / 2 + c.offsetWidth / 2, behavior: reduce ? 'auto' : 'smooth' });
    }
    chips.forEach((c, i) => c.style.setProperty('--f', (clamp((t - T0[i]) / CH[i][0]) * 100).toFixed(1) + '%'));
  }

  const stepsEl = root.querySelector('.asm-steps');
  let hold = 0;   // after a swipe the row of steps stays where the visitor put it
  ['pointerdown', 'touchmove', 'wheel'].forEach(e => stepsEl.addEventListener(e, () => { hold = performance.now() + 8000; }, { passive: true }));
  const chips = CH.map((c, i) => {
    const b = el('button', 'step', stepsEl, `<span>${c[1]}</span>`);
    b.type = 'button';
    b.addEventListener('click', () => {
      F.user(); stopTween();
      if (reduce) { F.pause(); F.seek(Math.min(DUR, T0[i] + c[0] - 0.05)); } else { F.seek(T0[i]); F.play(); }
    });
    return b;
  });

  let tw = 0;   // running take-apart / put-together animation
  const F = player('assembly', root, { dur: DUR, draw, label: 'Method assembly', watch: box, margin: '-30% 0px -30% 0px', fade: box });

  // take apart / put together: run the same timeline backwards or forwards at speed
  const stopTween = () => { if (!tw) return; cancelAnimationFrame(tw); tw = 0; F.draw(); };
  const flip = el('button', 'tl-text', F.bar, 'Take apart'); flip.type = 'button';
  const label = () => { flip.textContent = F.t > DUR * 0.45 ? 'Take apart' : 'Put together'; };
  flip.addEventListener('click', () => {
    stopTween(); F.user(); F.pause();
    const from = F.t, to = F.t > DUR * 0.45 ? 0.9 : DUR;
    if (reduce) { F.seek(to); label(); return; }
    flip.textContent = to === DUR ? 'Take apart' : 'Put together';
    const ms = 2600 * Math.abs(to - from) / DUR + 700; let s = null;
    const go = ts => {
      s ??= ts; const p = clamp((ts - s) / ms);
      F.seek(lerp(from, to, RSD.EASE.io(p)));
      if (p < 1) tw = requestAnimationFrame(go); else { tw = 0; F.draw(); }
    };
    tw = requestAnimationFrame(go);
  });
  F.bar.addEventListener('pointerdown', e => { if (e.target !== flip) stopTween(); });
  const drawPlain = F.draw; F.draw = () => { drawPlain(); if (!tw) label(); };

  RSD.sized(box, w => {
    const kind = w >= 820 ? 'wide' : 'tall';
    if (kind !== name) build(kind);
    const s = Math.min(kind === 'wide' ? 1.15 : 1.2, w / L.vw);
    const cut = kind === 'wide' ? 34 : 0;   // the wide stage has spare room at the top
    stage.style.transform = `translate(${(w - L.vw * s) / 2 - L.x0 * s}px,${-cut * s}px) scale(${s})`;
    box.style.height = (L.H - cut * 1.4) * s + 'px';
    draw.ch = -1; F.draw();
  });
})();
