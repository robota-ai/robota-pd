/* Page furniture: film band, reveal on scroll, copy button. The page is complete without it. */
(() => {
  const { el, reduce } = RSD;

  // film band: every keyframe of the Robota-SD-Fast case episode, front and wrist camera
  const wall = document.querySelector('.film-wall');
  if (wall) {
    const id = i => String(i).padStart(2, '0'), dir = 'assets/case/robota_fast/keyframes/';
    const frames = [...Array(10)].flatMap((_, i) => ['agentview', 'wrist'].map(c => `${dir}b${id(i)}_${c}.jpg`));
    const fill = () => {
      for (let r = 0; r < 5; r++) {
        const row = el('div', 'film-row' + (r % 2 ? ' rev' : ''), wall);
        const order = frames.map((_, i) => frames[(i * 7 + r * 5) % frames.length]).slice(0, 14);
        [...order, ...order].forEach(src => { const im = el('img', '', row); im.alt = ''; im.decoding = 'async'; im.src = src; });
      }
    };
    let ready = false;
    new IntersectionObserver(es => {
      const on = es[es.length - 1].isIntersecting;
      if (on && !ready) { ready = true; fill(); }
      wall.classList.toggle('run', on);
    }, { rootMargin: '400px 0px' }).observe(wall.parentElement);
  }

  // cards and headings rise into place once
  if (!reduce) {
    const items = document.querySelectorAll('.tldr, .stats > div, main > section .s-head, main > section .sub-head, main > section .card, .race, .evalc, .film .wrap');
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    items.forEach(n => { n.classList.add('rv'); io.observe(n); });
    document.querySelectorAll('.stats > div').forEach((n, i) => n.style.setProperty('--d', i * 0.08 + 's'));
  }

  const copy = document.querySelector('.copy'), bib = document.querySelector('.bib');
  if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', () => navigator.clipboard.writeText(bib.textContent).then(() => {
      copy.textContent = 'Copied';
      setTimeout(() => { copy.textContent = 'Copy BibTeX'; }, 1600);
    }));
  }
})();
