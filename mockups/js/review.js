// Mockup of the teacher's chapter Review and Editor, arranged like the student app. Nothing is saved.
// One rule runs the page: every piece of text has a path, and the chosen language fills it in.
// The steps before and after checking are in review-flow.js, which also draws the first screen.
(function () {
  const D = window.REVIEW;
  const app = document.getElementById('app');
  if (!D) {
    app.innerHTML = '<p style="padding:40px">The chapter data (book/review-data.js) is not on this computer.</p>';
    return;
  }

  const LANGS = [
    { code: 'hi', own: 'हिन्दी', name: 'Hindi', role: 'Class language' },
    { code: 'en', own: 'English', name: '', role: 'Source text' },
    { code: 'te', own: 'తెలుగు', name: 'Telugu', role: '' },
    { code: 'kn', own: 'ಕನ್ನಡ', name: 'Kannada', role: '' }
  ];
  const langOf = code => LANGS.find(l => l.code === code);
  const SECTIONS = [
    { id: 'overview', name: 'Overview' },
    { group: 'Learning path' },
    { id: 'read', name: 'Read', key: 'step.read', n: 1, help: 'The chapter as students read it, page by page.' },
    { id: 'map', name: 'Mind map', key: 'step.map', n: 2, help: 'Branches and their cards, as students explore them.' },
    { id: 'cards', name: 'Flashcards', key: 'step.cards', n: 3, help: 'Front and back of every card.' },
    { id: 'quiz', name: 'Quiz', key: 'step.quiz', n: 4, help: 'The right answer is green. Under a wrong one is what a student is told for picking it.' },
    { group: 'More ways to learn' },
    { id: 'summary', name: 'Summary', key: 'summary.title', icon: 'doc', help: 'The chapter in one minute, a worked example and a table.' },
    { id: 'words', name: 'Words', key: 'tile.terms', icon: 'book', help: 'The words students can tap while reading.' },
    { id: 'listen', name: 'Listen', key: 'tile.listen', icon: 'audio', help: 'The audio lesson: a teacher and a student talk the chapter through.' },
    { id: 'ask', name: 'Ask', key: 'tab.ask', icon: 'chat', help: 'Saved answers that work without internet.' },
    { id: 'pages', name: 'Book pages', key: 'tile.pages', icon: 'pages', help: 'Which pages are explained, shortened or left out.' }
  ];
  const secOf = id => SECTIONS.find(s => s.id && s.id === id); // the group headings have no id
  const ORDER = SECTIONS.filter(s => s.id && s.id !== 'overview').map(s => s.id);

  const I = {
    home: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>', book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>',
    chart: '<path d="M5 20V11M12 20V4M19 20v-6"/>', folder: '<path d="M3 6h6l2 2h10v11H3z"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 15h7"/>',
    audio: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><path d="M4 14h3v6H4zM17 14h3v6h-3z"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    pages: '<path d="M8 3h11v14H8z"/><path d="M5 7v14h11"/>', check: '<path d="m4 12 5 5L20 6"/>', pen: '<path d="m4 20 4-1L20 7l-3-3L5 16z"/>',
    up: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>', play: '<path d="M7 5v14l11-7z"/>', turn: '<path d="m9 5 7 7-7 7"/>'
  };
  const icon = (n, cls = '') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------------------------------------------------------------- the chapter and its state
  const text = JSON.parse(JSON.stringify(D.text));
  const issues = { en: {}, hi: {}, te: {}, kn: {} };
  /** The notes the draft of this chapter really came with. They belong to the chapter as written. */
  const notes = {};
  const sentence = (p, level = 'standard') => `sentences/${D.paragraphs.find(x => x.id === p).sentences[0]}/${level}`;
  function newNotes() {
    notes[sentence('p028')] = 'The two photos look alike. Check the words say what is different.';
    notes['quiz/q13/stem'] = 'Made from an exercise in the book. Check the answer.';
    notes[sentence('p050')] = 'Pages 74 to 77 are shortened because they hold questions and a project. Change any you want in full.';
  }
  const noteFor = path => notes[path] || notes[path.replace(/\/simple$/, '/standard')];
  const whyFor = (lang, path) => issues[lang][path] || (lang === D.classLanguage || lang === 'en' ? noteFor(path) : '');
  /** The lines of one language that still need a look. */
  const openIn = lang => [...new Set([...Object.keys(issues[lang]), ...(lang === D.classLanguage ? Object.keys(notes) : [])])];

  const S = { lang: 'hi', sec: 'overview', editing: false, compare: true, level: 'standard', size: 1.125, phone: window.innerWidth > 1280,
    card: 0, flipped: false, q: 0, picked: null, page: 1, branch: 0, topic: 0, edits: 0,
    stage: 'add', reached: -1, version: 0, approved: { hi: false, en: false, te: false, kn: false } };

  const T = (path, lang = S.lang) => text[lang][path] ?? '';
  const appT = (key, lang = S.lang) => (D.app[lang] && D.app[lang][key]) || D.app.en[key] || '';

  /** The paths of one section, each with the item it sits in, so problems can be counted and jumped to. */
  const PREFIX = { read: ['sentences/', 'figures/', 'title/'], map: ['mindmap/'], cards: ['flashcards/'], quiz: ['quiz/'], summary: ['summary/', 'workedExamples/', 'comparisonTables/'],
    words: ['glossary/'], listen: ['lesson/', 'topics/', 'speakers/'], ask: ['qa/'], pages: ['pages/'] };
  const sectionOf = path => ORDER.find(id => PREFIX[id].some(p => path.startsWith(p)));
  const pathsOf = id => Object.keys(text.en).filter(p => PREFIX[id].some(x => p.startsWith(x)));
  const issueCount = (lang, sec) => openIn(lang).filter(p => !sec || sectionOf(p) === sec).length;
  const COUNT = { read: D.paragraphs.length, map: D.nodes.length, cards: D.cards.length, quiz: D.quiz.length, summary: 1 + D.examples.length + D.tables.length,
    words: D.terms.length, listen: D.topics.length, ask: D.qa.length, pages: D.pages.length };

  /** One editable piece of text in the chosen language, with the English under it. */
  function F(path, cls = '') {
    const why = whyFor(S.lang, path);
    const ref = S.compare && S.lang !== 'en' ? `<div class="ref" lang="en">${esc(T(path, 'en'))}</div>` : '';
    return `<div class="f ${cls}${why ? ' issue' : ''}" data-path="${esc(path)}">
      <div class="v" lang="${S.lang}" ${S.editing ? 'contenteditable="plaintext-only"' : ''} tabindex="0">${esc(T(path))}</div>${ref}
      ${why ? `<div class="why">${esc(why)}<button data-act="ok" data-arg="${esc(path)}">${icon('check')}Looks right</button></div>` : ''}</div>`;
  }

  // ---------------------------------------------------------------- the checking screen
  function statusOf(code) {
    const n = issueCount(code);
    if (n) return { warn: true, text: `${n} to check` };
    return { warn: false, text: S.approved[code] ? '✓ Approved' : 'Not approved yet' };
  }
  function workspace() {
    return `
      <div class="langs under" role="group" aria-label="Language">
        ${LANGS.map(l => {
          const st = statusOf(l.code);
          return `<button class="lang" data-act="lang" data-arg="${l.code}" aria-pressed="${S.lang === l.code}">
            <b lang="${l.code}">${l.own}<small lang="en">${l.name}</small></b>
            <em class="${st.warn ? 'warn' : ''}">${st.text}${l.code === D.classLanguage ? ' · class language' : ''}</em>
          </button>`;
        }).join('')}
        <div class="tools">
          <label class="switch" ${S.lang === 'en' ? 'hidden' : ''}><input type="checkbox" data-act="compare" ${S.compare ? 'checked' : ''}>English under each line</label>
          <span class="size" aria-label="Text size"><button data-act="size" data-arg="-1" title="Smaller text">A−</button><button data-act="size" data-arg="1" title="Larger text">A+</button></span>
          <span class="search"><input id="q" type="search" placeholder="Search this chapter" autocomplete="off"><div class="results" id="results" hidden></div></span>
        </div>
      </div>
      <div class="work${S.phone ? '' : ' nophone'}">
        <nav class="rail" aria-label="Sections">
          ${SECTIONS.map(s => {
            if (s.group) return `<h4>${s.group}</h4>`;
            const n = s.id === 'overview' ? 0 : issueCount(S.lang, s.id);
            const sub = s.key && S.lang !== 'en' ? `<small lang="${S.lang}">${esc(appT(s.key))}</small>` : '';
            return `<button data-act="sec" data-arg="${s.id}" aria-current="${S.sec === s.id}">
              ${s.n ? `<span class="n">${s.n}</span>` : icon(s.icon || 'grid')}
              <span class="t">${s.name}${sub}</span>
              ${n ? `<span class="badge">${n}</span>` : s.id === 'overview' ? '' : icon('check', 'sec-ok')}</button>`;
          }).join('')}
        </nav>
        <main class="content" id="content">${content()}</main>
        ${S.phone ? `<aside class="phone-col"><p>What a student sees · ${langOf(S.lang).name || 'English'}</p><div class="phone" id="phone">${phone()}</div></aside>` : ''}
      </div>`;
  }

  function content() {
    if (S.sec === 'overview') return overview();
    const s = secOf(S.sec);
    const n = issueCount(S.lang, S.sec);
    const extra = S.sec === 'read' ? `<span class="seg" aria-label="Reading level">
      <button data-act="level" data-arg="standard" aria-pressed="${S.level === 'standard'}">Standard</button>
      <button data-act="level" data-arg="simple" aria-pressed="${S.level === 'simple'}">Simple</button></span>` : '';
    return `<div class="sec-head"><div><h2>${s.name}${S.lang !== 'en' ? `<span lang="${S.lang}">${esc(appT(s.key))}</span>` : ''}</h2><p>${s.help}</p></div>
      ${extra}${n ? `<span class="chip warn">${n} to check in ${langOf(S.lang).name || 'English'}</span>` : `<span class="chip ok">✓ Nothing to check</span>`}</div>
      ${VIEW[S.sec]()}`;
  }

  // ---------------------------------------------------------------- the sections
  const BRANCH = id => D.nodes.filter(n => n.parent === id);
  const LETTERS = 'ABCDEF';

  const VIEW = {
    read() {
      const jump = D.pages.map(p => {
        const has = openIn(S.lang).some(path => D.paragraphs.some(x => x.page === p.n && (x.sentences.some(id => path.startsWith(`sentences/${id}/`)) || path.startsWith(`figures/${x.figureId}/`))));
        return `<button data-act="jumppage" data-arg="${p.n}" class="${has ? 'has' : ''}" title="Page ${p.label}">${p.label}</button>`;
      }).join('');
      return `<div class="pagejump">${jump}</div>` + D.pages.map(page => {
        const paras = D.paragraphs.filter(p => p.page === page.n);
        if (!paras.length) return '';
        return `<section class="card" id="page-${page.n}" data-page="${page.n}">
          <div class="card-head"><h3>Page ${page.label}</h3>
            ${page.mode === 'short' || page.mode === 'summary' ? '<span class="chip">Shortened</span>' : ''}
            <button class="ghost" data-act="book" data-arg="${page.n}">${icon('pages')}Book page</button></div>
          ${paras.map(p => `<div class="para${p.figureId ? '' : ' nofig'}${p.kind === 'heading' ? ' heading' : ''}">
            <div>${p.sentences.map(id => F(`sentences/${id}/${S.level}`)).join('')}</div>
            ${p.figureId ? `<figure>${p.figure ? `<img src="book/${p.figure}.jpg" alt="">` : '<span class="drawing">Drawing made by eLearn</span>'}<figcaption>${F(`figures/${p.figureId}/alt`, 'small')}</figcaption></figure>` : ''}
          </div>`).join('')}
        </section>`;
      }).join('');
    },
    map() {
      const root = D.nodes.find(n => !n.parent);
      return `<div class="map-root">${F(`mindmap/${root.id}/label`, 'big name')}</div><div class="branches">
        ${BRANCH(root.id).map((b, i) => {
          const node = (n, main) => `<div class="${main ? '' : 'node'}">
            ${F(`mindmap/${n.id}/label`, main ? 'big name' : 'name')}
            ${T(`mindmap/${n.id}/definition`, 'en') ? F(`mindmap/${n.id}/definition`) : ''}
            ${T(`mindmap/${n.id}/example`, 'en') ? `<div class="label">Example</div>${F(`mindmap/${n.id}/example`, 'small')}` : ''}
            ${n.exam ? '<span class="chip">Important for exams</span>' : ''}</div>`;
          return `<section class="branch" style="--a:var(--accent-${i % 6 + 1})">${node(b, true)}${BRANCH(b.id).map(c => node(c)).join('')}</section>`;
        }).join('')}</div>`;
    },
    cards() {
      return `<div class="grid">${D.cards.map((id, i) => `<article class="card fc" data-card="${i}">
        <div class="front"><span class="num">Card ${i + 1} of ${D.cards.length}</span>${F(`flashcards/${id}/front`, 'big')}</div>
        <div class="back">${F(`flashcards/${id}/back`)}</div></article>`).join('')}</div>`;
    },
    quiz() {
      const nav = D.quiz.map((q, i) => `<button data-act="jumpq" data-arg="${i}" class="${openIn(S.lang).some(p => p.startsWith(`quiz/${q.id}/`)) ? 'has' : ''}">${i + 1}</button>`).join('');
      return `<div class="qnav">${nav}</div>` + D.quiz.map((q, i) => `<article class="card" id="q-${i}" data-q="${i}">
        <div class="card-head"><span class="chip">Question ${i + 1} of ${D.quiz.length}</span></div>
        ${F(`quiz/${q.id}/stem`, 'big')}
        ${q.options.map((o, j) => `<div class="opt${o === q.correct ? ' right' : ''}"><b>${o === q.correct ? '✓' : LETTERS[j]}</b><div>
          ${F(`quiz/${q.id}/options/${o}/text`)}
          ${T(`quiz/${q.id}/options/${o}/ifChosen`, 'en') ? `<div class="if"><span class="lbl">If a student picks this</span>${F(`quiz/${q.id}/options/${o}/ifChosen`)}</div>` : ''}
        </div></div>`).join('')}
        ${T(`quiz/${q.id}/hint`, 'en') ? `<div class="label">Hint</div>${F(`quiz/${q.id}/hint`, 'small')}` : ''}
        ${T(`quiz/${q.id}/explanation`, 'en') ? `<div class="label">Explanation after answering</div>${F(`quiz/${q.id}/explanation`, 'small')}` : ''}
      </article>`).join('');
    },
    summary() {
      return `<section class="card"><div class="card-head"><h3>Chapter in one minute</h3></div>${F('summary/text')}</section>
        ${D.examples.map(w => `<section class="card"><div class="label">Worked example</div>${F(`workedExamples/${w.id}/title`, 'big')}
          <ol class="steps">${Array.from({ length: w.steps }, (_, i) => `<li>${F(`workedExamples/${w.id}/steps/${i}`)}</li>`).join('')}</ol></section>`).join('')}
        ${D.tables.map(t => `<section class="card"><div class="label">Table</div>${F(`comparisonTables/${t.id}/title`, 'big')}
          <table class="cmp"><thead><tr>${Array.from({ length: t.columns }, (_, c) => `<th>${F(`comparisonTables/${t.id}/columns/${c}`)}</th>`).join('')}</tr></thead>
          <tbody>${Array.from({ length: t.rows }, (_, r) => `<tr>${Array.from({ length: t.columns }, (_, c) => `<td>${F(`comparisonTables/${t.id}/rows/${r}/${c}`)}</td>`).join('')}</tr>`).join('')}</tbody></table></section>`).join('')}`;
    },
    words() {
      return `<div class="grid">${D.terms.map(g => `<article class="card">
        <div class="card-head"><span class="chip">${esc(g.en)}</span></div>
        ${F(`glossary/${g.id}/localized`, 'big')}
        <div class="label">Meaning</div>${F(`glossary/${g.id}/definition`)}
        <div class="label">Example</div>${F(`glossary/${g.id}/example`, 'small')}</article>`).join('')}</div>`;
    },
    listen() {
      return D.topics.map((topic, i) => {
        const n = topic.lines.filter(l => whyFor(S.lang, `lesson/${l.id}/text`)).length;
        return `<details class="card" data-topic="${i}" ${i === S.topic ? 'open' : ''}><summary>${icon('turn', 'turn')}<span lang="${S.lang}">${esc(T(`topics/${topic.id}/title`))}</span>
          <span class="chip${n ? ' warn' : ''}">${n ? `${n} to check` : `${topic.lines.length} lines`}</span></summary>
          ${topic.lines.map(l => `<div class="bubble ${l.speaker}"><span class="who">${l.speaker === 'teacher' ? 'T' : 'S'}</span><div class="say">
            <div class="by"><span lang="${S.lang}">${esc(T(`speakers/${l.speaker}`))}</span><button class="ghost" data-act="play" data-arg="lesson/${l.id}/text">${icon('play')}Listen</button></div>
            ${F(`lesson/${l.id}/text`)}</div></div>`).join('')}
        </details>`;
      }).join('');
    },
    ask() {
      return D.qa.map(q => `<article class="card"><div class="label">Students may ask</div>
        ${Array.from({ length: q.questions }, (_, i) => F(`qa/${q.id}/questions/${i}`, 'big')).join('')}
        <div class="label">The saved answer</div>${F(`qa/${q.id}/answer`)}</article>`).join('');
    },
    pages() {
      const MODE = { full: 'Explained', explain: 'Explained', short: 'Shortened', summary: 'Shortened', skip: 'Left out' };
      return `<div class="sheets">${D.pages.map(p => `<article class="card">
        <img src="book/${p.image}" alt="Page ${p.label} of the book" loading="lazy" data-act="book" data-arg="${p.n}">
        <div class="card-head"><b>Page ${p.label}</b><span class="chip${MODE[p.mode] === 'Explained' ? ' ok' : ''}">${MODE[p.mode] || p.mode}</span></div>
        ${F(`pages/${p.n}/title`)}</article>`).join('')}</div>`;
    }
  };

  function overview() {
    const todo = LANGS.flatMap(l => openIn(l.code).map(path => ({ l, path, why: whyFor(l.code, path) })));
    const UNIT = { read: 'parts', map: 'cards', cards: 'cards', quiz: 'questions', summary: 'blocks', words: 'words', listen: 'topics', ask: 'answers', pages: 'pages' };
    return `<div class="sec-head"><div><h2>Overview</h2><p>Every section in every language. Press a box to open it.</p></div></div>
      ${todo.length ? `<div class="note"><span><b>${todo.length} ${todo.length === 1 ? 'line needs' : 'lines need'} a look</b> before you approve.</span></div>` : `<div class="note"><span><b>${S.stage === 'live' ? 'This is what students have.' : 'Nothing left to check.'}</b> ${S.stage === 'live' ? 'To change anything, edit and publish a new version.' : 'Read what you like, then go on to Approve.'}</span></div>`}
      <table class="matrix"><thead><tr><th></th>${LANGS.map(l => `<th><span lang="${l.code}">${l.own}</span><small>${l.name || l.role}</small></th>`).join('')}</tr></thead>
      <tbody>${ORDER.map(id => `<tr><th scope="row">${secOf(id).name}<small>${COUNT[id]} ${UNIT[id]}</small></th>
        ${LANGS.map(l => {
          const n = issueCount(l.code, id);
          return `<td><button class="${n ? 'warn' : 'ok'}" data-act="open" data-arg="${l.code}:${id}" aria-label="${secOf(id).name}, ${l.name || 'English'}: ${n ? `${n} to check` : 'ready'}">${n ? `${n} to check` : '✓ Ready'}</button></td>`;
        }).join('')}</tr>`).join('')}</tbody></table>
      ${todo.length ? `<h3 style="margin:22px 0 4px">To check</h3>${todo.map(x => `<button class="fix-row" data-act="goto" data-arg="${x.l.code}:${esc(x.path)}">
        <span class="chip warn">${x.l.name || 'English'}</span><span><b>${secOf(sectionOf(x.path)).name} · ${esc(x.why)}</b><small lang="${x.l.code}">${esc(T(x.path, x.l.code))}</small></span>${icon('turn')}</button>`).join('')}` : ''}`;
  }

  // ---------------------------------------------------------------- the student's phone
  const phoneSec = () => (S.stage === 'preview' ? S.pv : S.sec === 'overview' ? 'home' : S.sec);
  function phone() {
    const L = S.lang;
    const sec = phoneSec();
    if (sec === 'apphome' || sec === 'subject') return M.appScreen(sec);
    const top = `<div class="p-top" style="${M.coverStyle()}"><span class="p-art" aria-hidden="true">${M.coverDrawing()}</span><small>Class 6 A · Science</small><b lang="${L}">${esc(T('title/title'))}</b>${sec !== 'home' ? `<small lang="${L}">${esc(appT(secOf(sec).key))}</small>` : ''}</div>`;
    let body = '';
    if (sec === 'home') {
      body = `<div class="p-card"><small lang="${L}">${esc(appT('learn.path'))}</small></div>` +
        ['read', 'map', 'cards', 'quiz'].map((id, i) => `<button class="p-opt" data-act="sec" data-arg="${id}">${i + 1}. <span lang="${L}">${esc(appT(secOf(id).key))}</span></button>`).join('') +
        `<div class="p-card"><small lang="${L}">${esc(appT('learn.more'))}</small></div>` +
        ['summary', 'words', 'listen'].map(id => `<button class="p-opt" data-act="sec" data-arg="${id}" lang="${L}">${esc(appT(secOf(id).key))}</button>`).join('');
    } else if (sec === 'read' || sec === 'pages') {
      const page = D.pages.find(p => p.n === S.page) || D.pages[0];
      if (sec === 'pages') body = `<div class="p-card"><img style="max-height:none" src="book/${page.image}" alt=""><p lang="${L}">${esc(T(`pages/${page.n}/title`))}</p></div>`;
      else body = D.paragraphs.filter(p => p.page === page.n).map(p => `<div class="p-card">
        ${p.figure ? `<img src="book/${p.figure}.jpg" alt="${esc(T(`figures/${p.figureId}/alt`))}">` : ''}
        <p lang="${L}" ${p.kind === 'heading' ? 'style="font-weight:600"' : ''}>${p.sentences.map(id => esc(T(`sentences/${id}/${S.level}`))).join(' ')}</p></div>`).join('');
    } else if (sec === 'map') {
      const root = D.nodes.find(n => !n.parent);
      body = `<div class="p-card"><b lang="${L}">${esc(T(`mindmap/${root.id}/label`))}</b></div>` + BRANCH(root.id).map((b, i) => `<div class="p-card"><div class="p-node" style="border-color:var(--accent-${i % 6 + 1})"><b lang="${L}">${esc(T(`mindmap/${b.id}/label`))}</b></div>
        ${BRANCH(b.id).map(c => `<div class="p-node" style="border-color:var(--accent-${i % 6 + 1});margin-left:14px" lang="${L}">${esc(T(`mindmap/${c.id}/label`))}</div>`).join('')}</div>`).join('');
    } else if (sec === 'cards') {
      const id = D.cards[S.card];
      body = `<button class="p-flip" data-act="flip" lang="${L}">${esc(T(`flashcards/${id}/${S.flipped ? 'back' : 'front'}`))}</button>
        <div class="p-nav"><button data-act="step" data-arg="-1">‹</button><span>${S.card + 1} / ${D.cards.length}</span><button data-act="step" data-arg="1">›</button></div>`;
    } else if (sec === 'quiz') {
      const q = D.quiz[S.q];
      const why = S.picked && S.picked !== q.correct ? T(`quiz/${q.id}/options/${S.picked}/ifChosen`) : '';
      body = `<div class="p-card"><b lang="${L}">${esc(T(`quiz/${q.id}/stem`))}</b></div>
        ${q.options.map(o => `<button class="p-opt${S.picked === o ? (o === q.correct ? ' yes' : ' no') : ''}" data-act="pick" data-arg="${o}" lang="${L}">${esc(T(`quiz/${q.id}/options/${o}/text`))}</button>`).join('')}
        ${why ? `<div class="p-card" lang="${L}">${esc(why)}</div>` : ''}
        <div class="p-nav"><button data-act="step" data-arg="-1">‹</button><span>${S.q + 1} / ${D.quiz.length}</span><button data-act="step" data-arg="1">›</button></div>`;
    } else if (sec === 'summary') {
      body = `<div class="p-card"><p lang="${L}">${esc(T('summary/text'))}</p></div>` + D.examples.map(w => `<div class="p-card"><b lang="${L}">${esc(T(`workedExamples/${w.id}/title`))}</b>
        <ol style="padding-left:18px" lang="${L}">${Array.from({ length: w.steps }, (_, i) => `<li>${esc(T(`workedExamples/${w.id}/steps/${i}`))}</li>`).join('')}</ol></div>`).join('');
    } else if (sec === 'words') {
      body = D.terms.map(g => `<div class="p-card"><b lang="${L}">${esc(T(`glossary/${g.id}/localized`))}</b> <small>${L === 'en' ? '' : esc(g.en)}</small><p lang="${L}">${esc(T(`glossary/${g.id}/definition`))}</p></div>`).join('');
    } else if (sec === 'listen') {
      const topic = D.topics[S.topic];
      body = topic.lines.map(l => `<div class="p-say${l.speaker === 'student' ? ' me' : ''}" lang="${L}">${esc(T(`lesson/${l.id}/text`))}</div>`).join('');
    } else if (sec === 'ask') {
      body = D.qa.map(q => `<div class="p-say me" lang="${L}">${esc(T(`qa/${q.id}/questions/0`))}</div><div class="p-say" lang="${L}">${esc(T(`qa/${q.id}/answer`))}</div>`).join('');
    }
    return top + `<div class="p-body">${body}</div>`;
  }

  // ---------------------------------------------------------------- drawing
  function render(keepScroll = true) {
    const y = window.scrollY;
    document.documentElement.style.setProperty('--read', S.size + 'rem');
    M.draw();
    window.scrollTo(0, keepScroll ? y : 0);
  }
  function drawPhone() {
    const el = document.getElementById('phone');
    if (el) el.innerHTML = phone();
  }
  function reveal(path) {
    const el = document.querySelector(`.f[data-path="${CSS.escape(path)}"]`);
    if (!el) return;
    const box = el.closest('details');
    if (box) box.open = true;
    el.scrollIntoView({ block: 'center' });
    el.classList.add('flash');
    el.querySelector('.v').focus({ preventScroll: true });
  }
  /** Show the phone the item the teacher is looking at. */
  function follow(el) {
    const at = (name, key) => { const x = el.closest(`[data-${name}]`); if (x) S[key] = Number(x.dataset[name]); return x; };
    if (at('card', 'card')) S.flipped = false;
    if (at('q', 'q')) S.picked = null;
    at('page', 'page');
    at('topic', 'topic');
    const path = el.closest('.f')?.dataset.path;
    if (path?.startsWith('pages/')) S.page = Number(path.split('/')[1]);
    drawPhone();
  }
  function goPath(lang, path) {
    S.lang = lang;
    S.sec = sectionOf(path) || 'overview';
    if (S.sec === 'read' && path.startsWith('sentences/')) {
      const [, id, level] = path.split('/');
      S.level = level;
      S.page = D.paragraphs.find(p => p.sentences.includes(id))?.page || 1;
    }
    if (S.sec === 'quiz') { S.q = D.quiz.findIndex(q => path.startsWith(`quiz/${q.id}/`)); S.picked = null; }
    if (S.sec === 'listen') S.topic = Math.max(0, D.topics.findIndex(t => path.startsWith(`lesson/${t.id}.`) || path === `topics/${t.id}/title`));
    render(false);
    reveal(path);
  }

  let toastTimer;
  function toast(message) {
    const el = document.getElementById('toast');
    el.textContent = message;
    el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 3200);
  }

  const drawer = document.getElementById('drawer');
  function sheet(title, body) {
    drawer.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sheet-head"><h2>${esc(title)}</h2><button class="ghost" data-act="close" aria-label="Close">${icon('x')}</button></div>${body}</div>`;
    drawer.hidden = false;
    drawer.querySelector('button').focus();
  }
  // ---------------------------------------------------------------- actions
  const ACT = {
    lang(code) { S.lang = code; S.picked = null; render(); },
    sec(id) {
      if (S.stage === 'preview') { S.pv = id; S.picked = null; S.flipped = false; return render(); }
      S.sec = id;
      render(false);
    },
    open(arg) { const [lang, id] = arg.split(':'); S.lang = lang; S.sec = id; render(false); },
    goto(arg) { const i = arg.indexOf(':'); goPath(arg.slice(0, i), arg.slice(i + 1)); },
    level(v) { S.level = v; render(); },
    size(d) { S.size = Math.min(1.5, Math.max(1, S.size + Number(d) * 0.0625)); render(); },
    compare() { S.compare = !S.compare; render(); },
    phone() { S.phone = !S.phone; render(); },
    ok(path) { delete issues[S.lang][path]; delete notes[path]; delete notes[path.replace(/\/simple$/, '/standard')]; render(); toast('Marked as checked.'); },
    jumppage(n) { S.page = Number(n); document.getElementById('page-' + n)?.scrollIntoView({ block: 'start' }); drawPhone(); },
    jumpq(i) { S.q = Number(i); S.picked = null; document.getElementById('q-' + i)?.scrollIntoView({ block: 'start' }); drawPhone(); },
    flip() { S.flipped = !S.flipped; drawPhone(); },
    pick(o) { S.picked = o; drawPhone(); },
    step(d) {
      const key = phoneSec() === 'cards' ? 'card' : 'q';
      const n = key === 'card' ? D.cards.length : D.quiz.length;
      S[key] = (S[key] + Number(d) + n) % n;
      S.flipped = false; S.picked = null;
      drawPhone();
    },
    play(path) {
      const want = { hi: 'hi-IN', te: 'te-IN', kn: 'kn-IN', en: 'en-IN' }[S.lang];
      const voice = window.speechSynthesis?.getVoices().find(v => v.lang.replace('_', '-').startsWith(S.lang));
      if (!voice) return toast(`This computer has no ${langOf(S.lang).name || 'English'} voice. In the app the phone's voice reads it.`);
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(T(path));
      u.voice = voice; u.lang = want;
      speechSynthesis.speak(u);
    },
    source() { sheet('Source file', `<p><b>TestBook.pdf</b></p><p class="ref">18 pages · 7.1 MB · used for this draft</p><img src="book/page-01.jpg" alt="First page of the file" style="margin-top:12px">`); },
    book(n) { const p = D.pages.find(x => x.n === Number(n)); sheet(`Book page ${p.label}`, `<img src="book/${p.image}" alt="Page ${p.label}">`); },
    close() { drawer.hidden = true; }
  };

  document.addEventListener('click', e => {
    if (e.target === drawer) return ACT.close();
    const b = e.target.closest('[data-act]');
    if (b && b.dataset.act !== 'compare') { e.preventDefault(); return ACT[b.dataset.act](b.dataset.arg); }
    if (e.target.closest('.content')) follow(e.target);
    if (!e.target.closest('.search')) { const r = document.getElementById('results'); if (r) r.hidden = true; }
  });
  document.addEventListener('change', e => { if (e.target.dataset?.act === 'compare') ACT.compare(); });
  document.addEventListener('focusin', e => { if (e.target.matches('.content .v')) follow(e.target); });

  document.addEventListener('input', e => {
    if (e.target.id === 'q') return search(e.target.value);
    if (!e.target.matches('.f .v')) return;
    const path = e.target.closest('.f').dataset.path;
    text[S.lang][path] = e.target.innerText;
    S.edits++;
    delete issues[S.lang][path];
    delete notes[path];
    // A change to the English leaves the other languages to be looked at again, as the real app does.
    if (S.lang === 'en') ['hi', 'te', 'kn'].forEach(l => { issues[l][path] = 'The English changed. Check this line.'; });
    drawPhone();
  });
  document.addEventListener('focusout', e => { if (e.target.matches('.f .v') && S.edits) setTimeout(() => { if (!document.activeElement?.matches('.f .v') && drawer.hidden) render(); }, 150); });

  function search(q) {
    const box = document.getElementById('results');
    const want = q.trim().toLocaleLowerCase();
    box.hidden = want.length < 2;
    if (box.hidden) return;
    const found = Object.keys(text.en).filter(p => sectionOf(p) && (T(p).toLocaleLowerCase().includes(want) || T(p, 'en').toLocaleLowerCase().includes(want))).slice(0, 25);
    box.innerHTML = found.length ? found.map(p => `<button data-act="goto" data-arg="${S.lang}:${esc(p)}"><small>${secOf(sectionOf(p)).name}</small><span lang="${S.lang}">${esc(T(p))}</span></button>`).join('') : '<p style="padding:10px">Nothing found.</p>';
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { drawer.hidden = true; const r = document.getElementById('results'); if (r) r.hidden = true; }
  });
  window.speechSynthesis?.getVoices();

  // what review-flow.js builds on
  const M = window.M = { D, S, LANGS, SECTIONS, ACT, app, text, issues, notes, newNotes, T, appT, esc, icon, I, langOf, secOf, issueCount,
    openIn, statusOf, workspace, phone, render, toast, sheet, drawer, goPath, drawPhone };
})();
