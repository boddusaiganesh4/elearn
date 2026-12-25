// The textbook's own pages: the whole chapter PDF inside the app, opened at the page the student asked for.
// The page pictures are made by render-book.py. In the real app a PDF viewer shows the teacher's file.
(function () {
  const M = window.M;
  const { CH, S, icon, top, btnIcon, mainBtn, screens, sheets, acts } = M;
  const pages = () => CH.content.pages || [];
  const src = n => `book/page-${String(n).padStart(2, '0')}.jpg`;
  const missing = 'This picture is made on your computer: run render-book.py';
  const img = (file, alt) => `<img src="${file}" alt="${alt}" onerror="this.classList.add('gone')"><p class="nopic">${missing}</p>`;
  M.bookImg = src;
  // A picture cut from the page. Tapping it shows the page it came from.
  M.picture = p => `<button class="zoomable" data-go="original:${p.pdf}" aria-label="See this on book page ${p.page}">${img(`book/${p.img}.jpg`, `Picture from book page ${p.page}`)}</button>`;

  const clamp = n => Math.max(1, Math.min(pages().length, n));
  const zooms = [100, 160, 220];
  let zoom = 0;
  const jumpTo = (sc, n) => { const el = sc.querySelector(`[data-page="${n}"]`); if (el) sc.scrollTop = el.offsetTop - 8; };
  const label = () => {
    const app = document.querySelector('.app');
    const n = M.viewAt;
    const title = app.querySelector('[data-viewtitle]');
    if (!title) return;
    title.textContent = `Book page ${pages()[n - 1].book}`;
    app.querySelector('[data-viewcount]').textContent = `Page ${n} of ${pages().length}`;
    app.querySelector('[data-arg="-1"][data-act="turn"]').disabled = n === 1;
    app.querySelector('[data-arg="1"][data-act="turn"]').disabled = n === pages().length;
  };

  screens.original = () => {
    if (!pages().length) return screens.read();
    M.viewAt = clamp(M.viewAt || 1);
    const n = M.viewAt;
    return `<div class="top solo">${btnIcon('back', 'Back', 'data-back')}<div class="grow who"><b data-viewtitle>Book page ${pages()[n - 1].book}</b><small data-viewcount>Page ${n} of ${pages().length}</small></div>
        ${btnIcon('minus', 'Zoom out', `data-act="pageZoom" data-arg="-1" ${zoom ? '' : 'disabled'}`)}${btnIcon('plus', 'Zoom in', `data-act="pageZoom" data-arg="1" ${zoom < zooms.length - 1 ? '' : 'disabled'}`)}${btnIcon('study', 'All pages', 'data-sheet="pages"')}</div>
      <div class="viewer scroll-pages" data-key="original">
        <div style="width:${zooms[zoom]}%">${pages().map(p => `<figure data-page="${p.n}">${img(src(p.n), `Textbook page ${p.book}`)}<figcaption>Book page ${p.book}</figcaption></figure>`).join('')}</div>
      </div>
      <div class="partbar"><button class="btn line" data-act="turn" data-arg="-1" ${n === 1 ? 'disabled' : ''}>${icon('back', 18)} Previous</button>
        <button class="btn tonal grow" data-act="explainPage">Explain this page</button>
        <button class="btn line" data-act="turn" data-arg="1" ${n === pages().length ? 'disabled' : ''}>Next ${icon('chevron-right', 18)}</button></div>`;
  };

  // Keeps the page number in step with scrolling.
  M.watchPages = () => {
    const sc = document.querySelector('.app .viewer');
    if (!sc) return;
    jumpTo(sc, M.viewAt);   // every redraw starts at the page being looked at
    let quiet = Date.now() + 250;
    sc.addEventListener('scroll', () => {
      if (Date.now() < quiet) return;
      const mid = sc.getBoundingClientRect().top + sc.clientHeight * 0.4;
      const at = [...sc.querySelectorAll('figure')].find(f => f.getBoundingClientRect().bottom > mid);
      if (at && +at.dataset.page !== M.viewAt) { M.viewAt = +at.dataset.page; label(); }
    });
    M.viewQuiet = () => { quiet = Date.now() + 600; };
  };

  sheets.pages = () => ['Go to a page', `<div class="thumbs">${pages().map(p => {
    const current = M.route().name === 'original' ? M.viewAt === p.n : S.part === p.n - 1;
    return `<button data-act="gotoPage" data-arg="${p.n}" aria-current="${current}"><img src="${src(p.n)}" alt="" onerror="this.style.visibility='hidden'">Page ${p.book}</button>`;
  }).join('')}</div>`];

  const showInRead = n => {
    S.part = n - 1;
    const el = document.getElementById('pg-' + n);
    if (el) el.scrollIntoView({ block: 'start' });
  };

  Object.assign(acts, {
    turn(d) {
      M.viewAt = clamp(M.viewAt + +d);
      const sc = document.querySelector('.app .viewer');
      M.viewQuiet();
      jumpTo(sc, M.viewAt);
      label();
    },
    pageZoom(d) { zoom = Math.max(0, Math.min(zooms.length - 1, zoom + +d)); M.render(); },
    explainPage() { const n = M.viewAt; M.go('read'); showInRead(n); },
    gotoPage(n) {
      const inViewer = M.route().name === 'original';
      if (inViewer) M.viewAt = +n;
      M.back();
      if (!inViewer) setTimeout(() => showInRead(+n), 90);
    },
    seeOriginal(ref) {
      const [n, chapter] = ref.split('@');
      M.openChapter(chapter);
      M.go('original:' + n, true);
    },
    origSel() {
      const p = (CH.content.all || []).find(x => x.sentences.some(s => s.id === S.sel));
      S.sel = null;
      M.go('original:' + (p ? p.pdf : 1));
    }
  });
})();
