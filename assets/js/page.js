/* Page furniture: reveal on scroll, copy button. The page is complete without it. */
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

  const copy = document.querySelector('.copy'), bib = document.querySelector('.bib');
  if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.addEventListener('click', () => navigator.clipboard.writeText(bib.textContent).then(() => {
      copy.textContent = 'Copied';
      setTimeout(() => { copy.textContent = 'Copy BibTeX'; }, 1600);
    }));
  }
})();
