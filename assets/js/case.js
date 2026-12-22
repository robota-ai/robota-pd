/* Side-by-side case player: three rollouts of one LIBERO-Spatial episode on a shared clock,
   with per-turn thinking, actions, robot state and keyframes. */
(() => {
  const root = document.getElementById('case-player');
  if (!root) return;

  const FPS = 50;              // rendered video frame rate
  const FRAMES_PER_STEP = 5;   // frames rendered per control step
  const CONTROL_HZ = 20;       // LIBERO control rate
  const MOTION = FRAMES_PER_STEP * CONTROL_HZ / FPS;  // video seconds per wall-clock second: robot motion plays in real time
  const FF = 12;               // fast-forward factor while every unfinished agent is thinking
  const END_PAD = 3;           // seconds the last frame stays before the player starts over
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const scope = root.closest('section') || document;
  const $ = (s, el = scope) => el.querySelector(s);
  const fmt = n => n.toLocaleString('en-US');
  const kfmt = n => n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
  const sgn = v => (v > 0 ? '+' : v < 0 ? '\u2212' : '') + Math.abs(v).toFixed(Math.abs(v) % 1 ? 1 : 0);
  const pad2 = n => String(n).padStart(2, '0');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const clock = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
  // gripper actions are relative width changes in cm: negative closes, positive opens
  const gripText = (g, pre = '') => g < 0 ? `${pre}close gripper ${Math.abs(g)} cm` : g > 0 ? `${pre}open gripper ${g} cm` : '';

  let data, lanes = [], mode = 'think', rate = 100, speed = 1, playing = false, t = 0, total = 1, lastTs = null, raf = 0;
  let touched = false, away = false;   // touched: started once, by itself or by the visitor. away: paused only because it left the screen
  const sel = { m: 2, k: 0 };
  let follow = true, shownKey = '', shownTurn = '';

  Promise.resolve(window.RSD_DATA && RSD_DATA.case).then(init).catch(err => {
    console.error(err);
    root.insertAdjacentHTML('beforeend', `<p class="muted">Case data failed to load (${err}).</p>`);
  });

  function schedule(m) {
    const segs = [];
    let tt = 0;
    m.turns.forEach((turn, k) => {
      const f0 = k === 0 ? 0 : m.turnFrameEnd[k - 1] - 1;
      const f1 = m.turnFrameEnd[k] - 1;
      const think = mode === 'think' ? turn.cot / rate : 0;  // same assumed decode rate for every model
      segs.push({ type: 'think', k, t0: tt, t1: tt + think, f0, f1: f0 });
      tt += think;
      const act = (f1 - f0) / (FPS * MOTION);
      segs.push({ type: 'act', k, t0: tt, t1: tt + act, f0, f1 });
      tt += act;
    });
    return { segs, end: tt };
  }

  function stateAt(L, time) {
    const { segs, end } = L.sched;
    if (time >= end) {
      const last = segs[segs.length - 1];
      return { phase: 'done', k: last.k, f: last.f1, p: 1 };
    }
    for (const s of segs) {
      if (s.t1 > s.t0 && time < s.t1) {
        const p = clamp((time - s.t0) / (s.t1 - s.t0), 0, 1);
        return { phase: s.type, k: s.k, f: s.type === 'act' ? s.f0 + p * (s.f1 - s.f0) : s.f0, p };
      }
    }
    return { phase: 'done', k: segs[segs.length - 1].k, f: segs[segs.length - 1].f1, p: 1 };
  }

  function init(d) {
    data = d;
    const lanesEl = $('.lanes');
    data.models.forEach((m, i) => {
      const ours = m.key === 'robota_fast';
      const el = document.createElement('article');
      el.className = 'lane' + (ours ? ' ours' : '');
      el.innerHTML = `
        <div class="lane-head">
          <span class="nm">${m.name}</span><span class="eff">${m.effort}</span>
          <span class="verdict ${m.success ? 'ok' : 'no'}">${m.success ? 'Success' : 'Failed'}</span>
        </div>
        <div class="screen">
          <video muted playsinline preload="auto" src="assets/case/${m.key}/agentview.mp4" aria-label="${m.name} (${m.effort}) front camera"></video>
          <div class="pip"><video muted playsinline preload="auto" src="assets/case/${m.key}/wrist.mp4" aria-label="${m.name} (${m.effort}) wrist camera"></video></div>
          <span class="act-badge"></span>
          <div class="think" aria-hidden="true">
            <div class="th-h"><span class="th-t"></span><span class="tk"></span></div>
            <div class="th-b"></div>
            <div class="bar2"><i></i></div>
          </div>
          <div class="end-badge"></div>
        </div>
        <div class="lane-stats">
          <div><b class="s-turn">1 / ${m.turns.length}</b><span>turn</span></div>
          <div><b class="s-tok">0</b><span>thinking tokens</span></div>
          <div><b class="s-step">0</b><span>sim steps</span></div>
        </div>
        <div class="strip-wrap"><div class="strip" role="group" aria-label="${m.name} ${m.effort} turns"></div></div>`;
      lanesEl.appendChild(el);
      const L = {
        m, i, el,
        av: el.querySelector('.screen > video'),
        wr: el.querySelector('.pip video'),
        badge: el.querySelector('.act-badge'),
        think: el.querySelector('.think'),
        thT: el.querySelector('.th-t'), thK: el.querySelector('.tk'), thB: el.querySelector('.th-b'), thBar: el.querySelector('.bar2 i'),
        end: el.querySelector('.end-badge'), verdict: el.querySelector('.verdict'),
        sTurn: el.querySelector('.s-turn'), sTok: el.querySelector('.s-tok'), sStep: el.querySelector('.s-step'),
        strip: el.querySelector('.strip'), cum: [], lastText: -1,
      };
      let c = 0;
      m.turns.forEach(tn => { L.cum.push(c); c += tn.cot; });
      lanes.push(L);
    });

    // Controls
    $('.play').addEventListener('click', () => { touched = true; away = false; setPlaying(!playing); });
    scope.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
    scope.querySelectorAll('[data-rate]').forEach(b => b.addEventListener('click', () => {
      rate = +b.dataset.rate;
      scope.querySelectorAll('[data-rate]').forEach(x => x.setAttribute('aria-pressed', x === b));
      setMode(mode);
    }));
    scope.querySelectorAll('[data-speed]').forEach(b => b.addEventListener('click', () => {
      speed = +b.dataset.speed;
      scope.querySelectorAll('[data-speed]').forEach(x => x.setAttribute('aria-pressed', x === b));
    }));
    const wristBtn = $('[data-wrist]');
    wristBtn.addEventListener('click', () => {
      const on = wristBtn.getAttribute('aria-pressed') !== 'true';
      wristBtn.setAttribute('aria-pressed', on);
      lanes.forEach(L => L.el.querySelector('.screen').classList.toggle('no-pip', !on));
      render(true);
    });
    const scrub = $('.scrub');
    scrub.addEventListener('input', () => { seek(Math.min(scrub.value / 1000 * total, total - END_PAD + 0.01)); });

    buildInspector();
    setMode('think');

    if (!reduceMotion && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => {
        const on = es[es.length - 1].isIntersecting;
        if (on && (away || (!touched && t === 0))) { touched = true; away = false; setPlaying(true); }
        else if (!on && playing) { setPlaying(false); away = true; }
      }, { rootMargin: '-25% 0px -25% 0px' });
      io.observe(lanesEl);
    }
  }

  function setMode(next) {
    mode = next;
    scope.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    $('.rate-group').hidden = mode !== 'think';
    const keep = lanes.length && lanes[0].sched ? stateAt(lanes[sel.m], t) : null;
    lanes.forEach(L => { L.sched = schedule(L.m); });
    total = Math.max(...lanes.map(L => L.sched.end)) + END_PAD;
    lanes.forEach(buildStrip);
    // keep the selected rollout at the same turn when switching modes
    t = keep ? turnStart(sel.m, keep.k) : 0;
    render(true);
  }

  function turnStart(mi, k) {
    return lanes[mi].sched.segs.find(s => s.k === k).t0;
  }

  function buildStrip(L) {
    L.strip.innerHTML = '';
    L.m.turns.forEach((tn, k) => {
      const th = L.sched.segs[2 * k], ac = L.sched.segs[2 * k + 1];
      const w = (ac.t1 - th.t0) / total * 100;
      const b = document.createElement('button');
      b.className = 'tseg';
      b.style.left = (th.t0 / total * 100) + '%';
      b.style.width = `calc(${w}% - 2px)`;
      const thinkShare = (th.t1 - th.t0) / (ac.t1 - th.t0) * 100;
      b.innerHTML = `<span class="th" style="width:${thinkShare}%"></span><span class="ac" style="width:${100 - thinkShare}%"></span>` +
        (w > 3.2 ? `<span class="n">${k + 1}</span>` : '');
      b.title = `Turn ${k + 1}: ${fmt(tn.cot)} thinking tokens, ${tn.steps} sim steps, ${clock(th.t0)} to ${clock(ac.t1)}`;
      b.setAttribute('aria-label', `${L.m.name} ${L.m.effort}, ${b.title}`);
      b.addEventListener('click', () => {
        follow = false;
        sel.m = L.i; sel.k = k;
        seek(th.t0 + 0.001);
        updateInspector(true);
      });
      L.strip.appendChild(b);
    });
    const head = document.createElement('span');
    head.className = 'head';
    L.strip.appendChild(head);
    L.head = head;
  }

  function setPlaying(on) {
    if (on && t >= total - 0.05) t = 0;
    playing = on;
    $('.play').setAttribute('aria-label', on ? 'Pause' : 'Play');
    $('.play').innerHTML = on
      ? '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>';
    lastTs = null;
    cancelAnimationFrame(raf);
    if (on) raf = requestAnimationFrame(tick);
    render(true);
  }

  function seek(time) {
    t = clamp(time, 0, total);
    render(true);
  }

  function tick(ts) {
    if (!playing) return;
    if (lastTs != null) {
      const dt = Math.min(0.1, (ts - lastTs) / 1000) * (t < total - END_PAD ? speed : 1);   // the results stay equally long at every speed
      // skip through stretches where nobody moves, without jumping past the next phase change
      t = warping() ? Math.min(t + dt * FF, nextBoundary()) : t + dt;
    }
    lastTs = ts;
    if (t >= total) {
      if (reduceMotion) { t = total; setPlaying(false); return; }
      t = 0; lastTs = ts; render(true);
    }
    render(false);
    raf = requestAnimationFrame(tick);
  }

  function warping() {
    if (mode !== 'think') return false;
    const ph = lanes.map(L => stateAt(L, t).phase);
    return ph.includes('think') && ph.every(p => p === 'think' || p === 'done');
  }

  function nextBoundary() {
    let nb = total;
    lanes.forEach(L => L.sched.segs.forEach(sg => {
      if (sg.t0 > t + 1e-9 && sg.t0 < nb) nb = sg.t0;
      if (sg.t1 > t + 1e-9 && sg.t1 < nb) nb = sg.t1;
    }));
    return nb;
  }

  function syncVideo(v, vt, run) {
    if (!v || v.readyState < 1) return;
    const dur = isFinite(v.duration) ? v.duration : vt + 1;
    vt = clamp(vt, 0, dur - 0.5 / FPS);
    if (run && playing) {
      const diff = v.currentTime - vt;
      if (v.paused) { v.currentTime = vt; v.playbackRate = speed * MOTION; v.play().catch(() => {}); }
      else if (Math.abs(diff) > 0.25) v.currentTime = vt;
      else v.playbackRate = speed * MOTION * (1 - clamp(diff * 1.5, -0.15, 0.15));
    } else {
      if (!v.paused) v.pause();
      if (Math.abs(v.currentTime - vt) > 0.4 / FPS) v.currentTime = vt;
    }
  }

  function render(force) {
    const scrub = $('.scrub');
    const pct = t / total * 100;
    scrub.value = Math.round(t / total * 1000);
    scrub.style.setProperty('--p', pct + '%');
    $('.clock').textContent = `${clock(t)} / ${clock(total)} ${mode === 'think' ? `at ${rate} tok/s` : 'sim time'}`;
    $('.ff').hidden = !warping();

    lanes.forEach(L => {
      const s = stateAt(L, t);
      const turn = L.m.turns[s.k];
      const vt = (s.f + 0.5) / FPS;
      if (follow && L.i === sel.m) sel.k = s.k;
      syncVideo(L.av, vt, s.phase === 'act');
      if (!L.el.querySelector('.screen').classList.contains('no-pip')) syncVideo(L.wr, vt, s.phase === 'act');
      else if (L.wr && !L.wr.paused) L.wr.pause();
      L.head.style.left = `calc(${pct}% - 1px)`;
      L.strip.querySelectorAll('.tseg').forEach((b, k) => b.classList.toggle('sel', L.i === sel.m && k === sel.k));

      // thinking overlay
      const thinking = s.phase === 'think';
      L.think.classList.toggle('on', thinking);
      if (thinking) {
        const shown = Math.floor(s.p * turn.cot);
        L.thT.textContent = `Turn ${s.k + 1} \u00b7 thinking`;
        L.thK.textContent = `${fmt(shown)} / ${fmt(turn.cot)} tok`;
        const chars = Math.floor(s.p * turn.think.length);
        if (force || Math.abs(chars - L.lastText) > 6) {
          L.thB.textContent = turn.think.slice(Math.max(0, chars - 520), chars);
          L.lastText = chars;
        }
        L.thBar.style.width = (s.p * 100) + '%';
      } else {
        L.lastText = -1;
      }

      // action badge, end badge
      const done = s.phase === 'done';
      L.badge.hidden = thinking || done;
      if (!thinking && !done) {
        const a = turn.action.arm;
        L.badge.textContent = `Turn ${s.k + 1} \u00b7 move (${sgn(a.x)}, ${sgn(a.y)}, ${sgn(a.z)}) cm${gripText(turn.action.gripper.width, ' \u00b7 ')}`;
      }
      L.end.className = 'end-badge' + (done ? (L.m.success ? ' ok' : ' no') : '');
      L.end.textContent = done
        ? (L.m.success
          ? `Success at ${clock(L.sched.end)}`
          : `Failed at ${clock(L.sched.end)}, ${data.maxSteps}-step limit reached`)
        : '';
      L.verdict.classList.toggle('show', done);

      // live stats
      const tok = L.cum[s.k] + (s.phase === 'think' ? Math.floor(s.p * turn.cot) : turn.cot);
      L.sTurn.textContent = `${s.k + 1} / ${L.m.turns.length}`;
      L.sTok.textContent = fmt(done ? L.m.cotTotal : tok);
      L.sStep.textContent = done ? L.m.steps : Math.floor(s.f / FRAMES_PER_STEP);

    });
    updateInspector(force);
  }

  /* ---------- inspector ---------- */
  function buildInspector() {
    const tabs = $('.ins-models');
    data.models.forEach((m, i) => {
      const b = document.createElement('button');
      b.textContent = `${m.name} \u00b7 ${m.effort}`;
      b.addEventListener('click', () => { sel.m = i; sel.k = clamp(sel.k, 0, m.turns.length - 1); follow = false; updateInspector(true); render(true); });
      tabs.appendChild(b);
    });
    $('.ins-prev').addEventListener('click', () => { follow = false; sel.k = Math.max(0, sel.k - 1); updateInspector(true); render(true); });
    $('.ins-next').addEventListener('click', () => { follow = false; sel.k = Math.min(data.models[sel.m].turns.length - 1, sel.k + 1); updateInspector(true); render(true); });
    $('.ins-jump').addEventListener('click', () => {
      touched = true; away = false;
      setPlaying(false); seek(turnStart(sel.m, sel.k) + 0.001);
      root.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      // start the clock once the page has arrived at the videos
      let y = null, n = 0;
      const go = () => { n = scrollY === y ? n + 1 : 0; y = scrollY; if (n > 5) setPlaying(true); else requestAnimationFrame(go); };
      go();
    });
    $('.ins-follow').addEventListener('click', () => { follow = !follow; if (follow) render(true); updateInspector(true); });
  }

  function updateInspector(force) {
    const m = data.models[sel.m];
    const key = `${sel.m}:${sel.k}:${follow}`;
    if (!force && key === shownKey) return;
    shownKey = key;
    const tn = m.turns[sel.k];
    scope.querySelectorAll('.ins-models button').forEach((b, i) => b.setAttribute('aria-pressed', i === sel.m));
    $('.ins-follow').setAttribute('aria-pressed', follow);
    const pills = $('.turn-pills');
    if (pills.dataset.m !== String(sel.m)) {
      pills.dataset.m = sel.m;
      pills.innerHTML = '';
      m.turns.forEach((x, k) => {
        const b = document.createElement('button');
        b.innerHTML = `${k + 1}<small>${kfmt(x.cot)}</small>`;
        b.setAttribute('aria-label', `Turn ${k + 1}, ${fmt(x.cot)} thinking tokens`);
        b.addEventListener('click', () => { follow = false; sel.k = k; updateInspector(true); render(true); });
        pills.appendChild(b);
      });
    }
    pills.querySelectorAll('button').forEach((b, k) => b.setAttribute('aria-pressed', k === sel.k));
    $('.ins-prev').disabled = sel.k === 0;
    $('.ins-next').disabled = sel.k === m.turns.length - 1;

    const last = sel.k === m.turns.length - 1, turnKey = `${sel.m}:${sel.k}`, same = turnKey === shownTurn;   // same turn: leave text position and pictures alone
    shownTurn = turnKey;
    $('.ins-title').textContent = `${m.name} (${m.effort}) \u00b7 turn ${sel.k + 1} of ${m.turns.length}`;
    const img = (b, cam) => `assets/case/${m.key}/keyframes/b${pad2(b)}_${cam}.jpg`;
    if (!same) $('.ins-frames').innerHTML = [
      [sel.k, 'Before this turn'],
      [sel.k + 1, last ? (m.success ? 'After this turn \u00b7 success' : 'After this turn \u00b7 step limit') : 'After this turn'],
    ].map(([b, label]) => `<figure class="frame" style="margin:0">
        <img loading="lazy" src="${img(b, 'agentview')}" alt="${m.name} ${m.effort}, ${label.toLowerCase()}, front camera">
        <span>${label}</span>
        <div class="wr"><img loading="lazy" src="${img(b, 'wrist')}" alt="wrist camera"></div>
      </figure>`).join('');
    const st = tn.state.arm, a = tn.action.arm;
    $('.ins-state').textContent =
      `xyz (${st.x}, ${st.y}, ${st.z}) cm\nrpy (${st.roll}, ${st.pitch}, ${st.yaw})\ngripper width ${tn.state.gripper.width} cm`;
    $('.ins-action').textContent =
      `move (${sgn(a.x)}, ${sgn(a.y)}, ${sgn(a.z)}) cm\nrotate (${sgn(a.roll)}, ${sgn(a.pitch)}, ${sgn(a.yaw)})\n${gripText(tn.action.gripper.width) || 'gripper unchanged'}`;
    $('.ins-tokens').textContent = `thinking ${fmt(tn.cot)} (~${(tn.cot / rate).toFixed(1)} s at ${rate} tok/s)\naction ${fmt(tn.act)}`;
    $('.ins-steps').textContent = `${tn.steps} control steps\n(${(tn.steps / 20).toFixed(2)} s sim time)`;
    $('.cot-h .tk').textContent = `${fmt(tn.cot)} tokens`;
    const maxCot = Math.max(...data.models.flatMap(x => x.turns.map(y => y.cot)));
    $('.tokbar i').style.width = (tn.cot / maxCot * 100) + '%';
    $('.tokbar i').style.background = m.key === 'robota_fast' ? 'var(--g)' : 'var(--think)';
    const pre = $('.cot pre');
    if (!same) { pre.textContent = tn.think; pre.scrollTop = 0; }
  }
})();
