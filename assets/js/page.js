/* Page furniture: reveal on scroll, the film, copy button. The page is complete without it. */
(() => {
  const { reduce } = RSD;

  // cards and headings rise into place once
  if (!reduce) {
    const items = document.querySelectorAll('.tldr, .stats > div, main > section .s-head, main > section .sub-head, main > section .card, .race');
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    items.forEach(n => { n.classList.add('rv'); io.observe(n); });
    document.querySelectorAll('.stats > div').forEach((n, i) => n.style.setProperty('--d', i * 0.08 + 's'));
  }

  // the film loads when it is near, plays without sound while it is in view, and waits while it is away
  const film = document.querySelector('.film video');
  if (film) {
    let away = false, held = false;   // stopped by the page, stopped by the reader
    film.addEventListener('pause', () => { held = !away; });
    film.addEventListener('play', () => { away = held = false; });
    new IntersectionObserver((es, io) => {
      if (es[es.length - 1].isIntersecting) { film.preload = 'auto'; io.disconnect(); }
    }, { rootMargin: '250px 0px' }).observe(film);
    new IntersectionObserver(es => {
      if (es[es.length - 1].isIntersecting) { if (!held && (!reduce || away)) film.play().catch(() => {}); }
      else if (!film.paused) { away = true; film.pause(); }
    }, { threshold: 0.35 }).observe(film);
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
