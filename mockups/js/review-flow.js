// The whole journey of a chapter: add it, give it a file, watch it being drafted, check it, approve, build, try it,
// publish. The checking screen itself is in review.js. Drawings are the app's own (voice-data.js).
(function () {
  const M = window.M;
  if (!M) return;
  const { D, S, LANGS, ACT, app, T, esc, icon, I, langOf, secOf, issueCount, statusOf, render, toast, sheet, drawer } = M;
  const C = window.COVERS;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  Object.assign(I, {
    plus: '<path d="M12 5v14M5 12h14"/>', scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M4 12h16"/>', list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1"/>',
    translate: '<path d="M4 6h9M8.5 4v2c0 4-2 7-5 9M6 10c1 2 3 4 6 5"/><path d="m12 20 4-10 4 10M13.5 17h5"/>', sparkle: '<path d="M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M19 16l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>',
    tick: '<path d="m5 12 4 4 10-10"/>', pause: '<path d="M8 5v14M16 5v14"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    box: '<path d="M3 8l9-5 9 5v9l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v9"/>', redo: '<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>', users: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 20a6 6 0 0 0-2-4"/>',
    map: '<circle cx="12" cy="12" r="2.500"/><circle cx="4" cy="6" r="2"/><circle cx="20" cy="6" r="2"/><circle cx="4" cy="18" r="2"/><circle cx="20" cy="18" r="2"/><path d="M6 7l4 3M18 7l-4 3M6 17l4-3M18 17l-4-3"/>',
    cards: '<path d="M7 3h12v14H7z"/><path d="M5 7H4v14h12v-1"/>', quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .900-1 1.700M12 17h.010"/>',
    lock: '<path d="M6 11h12v10H6z"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>', send: '<path d="M21 3 3 10l8 3 3 8z"/><path d="m11 13 10-10"/>', bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    phone: '<path d="M7 3h10v18H7z"/><path d="M11 18h2"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  });

  const STEPS = [['sources', 'Sources', 'Add the file'], ['draft', 'Draft', 'eLearn makes it'], ['review', 'Review', 'You check it'], ['approve', 'Approve', 'You sign it off'],
    ['build', 'Build', 'Audio and pack'], ['preview', 'Preview', 'Try it'], ['publish', 'Publish', 'Send it']];
  const WALK = [['add', 'Add chapter'], ...STEPS.map(s => [s[0], s[1]]), ['live', 'Published'], ['messages', 'Messages']];
  const at = stage => (stage === 'live' ? STEPS.length : STEPS.findIndex(x => x[0] === stage));
  const FILE = D.source;
  const MB = (FILE.bytes / 1048576).toFixed(1);
  const CLASSES = [['a', 'Class 6 – A', 'Science', 24, 'blue'], ['b', 'Class 6 – B', 'Science', 18, 'purple'], ['bio', 'Science Club', 'Biology', 15, 'teal']];
  const pageImg = n => `book/page-${String(n).padStart(2, '0')}.jpg`;
  const el = id => document.getElementById(id);
  const art = (name, cls = '') => `<span class="art ${cls}" aria-hidden="true">${C.draw(name)}</span>`;
  const made = () => [['Read', D.paragraphs.length, 'parts', 'book'], ['Mind map', D.nodes.length, 'cards', 'map'], ['Flashcards', D.cards.length, 'cards', 'cards'],
    ['Quiz', D.quiz.length, 'questions', 'quiz'], ['Summary', 1 + D.examples.length + D.tables.length, 'blocks', 'doc'], ['Words', D.terms.length, 'words', 'list'],
    ['Listen', D.topics.length, 'topics', 'audio'], ['Ask', D.qa.length, 'answers', 'chat']];

  Object.assign(S, { pv: 'home', file: 'none', uploaded: 0, tab: 'upload', langs: { te: true, kn: true }, dialog: false, building: -1, also: {}, note: '', announce: true,
    tried: {}, sending: false, noteAt: 0, cover: null, added: false, subject: 'Science', shelves: {} });
  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; };

  // ---------------------------------------------------------------- chapter covers
  // Nothing is listed ahead of time: a chapter is on the class page only once the teacher has added it.
  const shelf = subject => S.shelves[subject] || (S.shelves[subject] = []);
  const takenIn = subject => shelf(subject).map(x => x.cover);
  /** The cover of this chapter, once a file has been uploaded for it. */
  const cover = () => (S.cover ? C.get(S.cover) : null);
  const ensureCover = () => { if (!S.cover) S.cover = C.pick('Science', takenIn('Science')); };
  /** A subject's own colour, for a page that is about the subject and not one chapter. */
  const plain = subject => C.get(C.all(C.groupOf(subject))[0]);
  const colours = cv => `--cv-sky:${cv.sky};--cv-sea:${cv.sea};--cv-glow:${cv.glow}`;
  const swatch = (id, cls = '') => { const cv = C.get(id); return `<span class="swatch ${cls}" style="${colours(cv)}">${art(cv.art)}</span>`; };
  /** The six drawings of a subject's set, with the picked one marked. */
  const setRow = (subject, picked) => {
    const now = picked && C.get(picked);
    const group = C.groupOf(subject);
    return `<div class="set-row">${C.SETS[group].art.map(a => swatch(now && now.art === a ? picked : `${group}/${a}/0`, now && now.art === a ? 'on' : '')).join('')}</div>`;
  };
  M.coverStyle = () => colours(cover() || plain('Science'));
  M.coverDrawing = () => C.draw(cover() ? cover().art : C.SETS.science.art[0]);

  // ---------------------------------------------------------------- moving through the steps
  /** Everything a chapter needs to be at this step, so the walkthrough can jump anywhere. */
  function ready(stage) {
    const i = at(stage);
    if (i >= 1) { S.file = 'added'; ensureCover(); }
    if (i >= 2 && !S.drafted) { S.drafted = true; M.newNotes(); }
    if (i >= 4 && !S.approved.hi) approveAll();
    if (i >= 5) S.building = 100;
    if (stage === 'live' && !S.version) S.version = 1;
    S.reached = Math.max(S.reached, i);
  }
  function approveAll() {
    Object.keys(M.notes).forEach(k => delete M.notes[k]);
    LANGS.forEach(l => { S.approved[l.code] = !Object.keys(M.issues[l.code]).length; });
    S.approved.hi = true;
  }
  function go(stage) {
    stop();
    if (stage !== 'add' && stage !== 'messages') { S.added = true; S.dialog = false; }
    drawer.hidden = true;
    ready(stage);
    S.stage = stage;
    S.sending = false;
    S.editing = stage === 'review';
    if (stage === 'preview') S.pv = 'apphome';
    render(false);
    if (stage === 'draft' && !S.drafted) runDraft();
    if (stage === 'live') party();
  }

  // ---------------------------------------------------------------- the frame every step shares
  function side() {
    if (window.SIDE) return window.SIDE.html({ rail: true, base: 'studio.html', active: S.stage === 'messages' ? 'messages' : 'classes', badges: { messages: M.messages.waitingCount(), people: 3, inbox: 3 } });
    return `<nav class="side" aria-label="Main"><div class="logo">e</div>
      <span title="Dashboard">${icon('home')}</span><button class="side-btn${S.stage === 'messages' ? '' : ' on'}" data-act="stage" data-arg="add" title="Classes" aria-label="Classes">${icon('book')}</button>
      <button class="side-btn${S.stage === 'messages' ? ' on' : ''}" data-act="stage" data-arg="messages" title="Messages" aria-label="Messages">${icon('chat')}<em id="side-waiting" ${M.messages.waitingCount() ? '' : 'hidden'}>${M.messages.waitingCount()}</em></button><span title="Glossary Commons">${icon('doc')}</span>
      <span title="Analytics">${icon('chart')}</span><span title="Resources">${icon('folder')}</span><span title="Settings">${icon('gear')}</span></nav>`;
  }

  function status() {
    const v = S.version;
    return {
      sources: ['wait', S.file === 'added' ? 'File added · not drafted yet' : 'New chapter · no file yet'],
      draft: ['wait', S.drafted ? 'Draft ready' : 'Drafting…'],
      review: ['wait', v ? `Editing version ${v + 1} · students still see version ${v}` : 'In review · students see nothing yet'],
      approve: ['wait', 'Waiting for your approval'],
      build: ['wait', S.building >= 0 && S.building < 100 ? 'Building…' : 'Approved · not shared yet'],
      preview: ['wait', 'Built · not shared yet'],
      publish: ['wait', 'Ready to publish'],
      live: ['ok', `Live · version ${v}`]
    }[S.stage];
  }

  /** The seven steps as one line that fills up as the chapter moves along. */
  function journey() {
    const here = at(S.stage);
    const published = S.stage === 'live';
    const last = Math.min(STEPS.length - 1, here);
    return `<ol class="journey" aria-label="Steps" style="--fill:${last / (STEPS.length - 1)}">${STEPS.map(([id, name, sub], n) => {
      const now = id === S.stage;
      const done = !now && (published || n < Math.max(S.reached, here) + (S.version ? 1 : 0));
      const working = now && ((id === 'draft' && !S.drafted) || (id === 'build' && S.building >= 0 && S.building < 100));
      return `<li class="${now ? 'is-now' : done ? 'is-done' : 'is-next'}${working ? ' is-busy' : ''}"><button data-act="stage" data-arg="${id}" ${now || done ? '' : 'disabled'} ${now ? 'aria-current="step"' : ''}>
        <span class="j-dot">${done ? icon('tick') : n + 1}</span><span class="j-words"><b>${name}</b><small>${sub}</small></span></button></li>`;
    }).join('')}</ol>`;
  }

  function hero() {
    const [kind, words] = status();
    const i = at(S.stage);
    const cv = cover();
    return `<header class="hero">
      ${cv ? art(cv.art, 'hero-art a1') : ''}
      <div class="hero-top">
        ${cv ? swatch(S.cover, 'mine') : '<span class="swatch mine none" title="The cover is picked when you upload">?</span>'}
        <div class="hero-names"><div class="hero-crumbs">Classes / Class 6 – A / Science</div><div class="hero-title"><h1>Exploring Magnets</h1><span class="pill ${kind}"><i></i>${words}</span></div></div>
        ${S.file === 'added' ? `<button class="glass" data-act="source">${icon('doc')}${FILE.filename}</button>` : ''}
        ${i >= 1 ? `<button class="glass" data-act="restart" title="Teachers only">${icon('redo')}Restart</button>` : ''}
        ${S.stage === 'review' || S.stage === 'live' ? `<button class="glass" data-act="phone" aria-pressed="${S.phone}">${icon('eye')}${S.phone ? 'Hide' : 'Show'} student view</button>` : ''}
      </div>
      ${journey()}
    </header>`;
  }

  /** One bar at the bottom of every step: going back on the left, the next thing to do on the right. */
  function bar(back, middle, next) {
    return `<div class="bar"><div class="bar-in">${back}<div class="bar-mid">${middle}</div>${next}</div></div>`;
  }
  const backTo = (stage, words) => `<button class="quiet" data-act="stage" data-arg="${stage}">${icon('back')}${words}</button>`;

  // ---------------------------------------------------------------- 0. the class page
  const SUBJECT_TABS = ['English', 'Hindi', 'Mathematics', 'Science', 'Social Science'];

  /** A chapter that has been uploaded: it wears its cover. */
  const bookCard = (n, title, id, chip, i) => {
    const cv = C.get(id);
    return `<li class="book-card" style="--i:${i};${colours(cv)}"><div class="book-art">${art(cv.art)}</div><small>Chapter ${n}</small><b>${esc(title)}</b><span class="chip ${chip[0]}">${chip[1]}</span></li>`;
  };
  /** The chapter the teacher just added: its cover comes with the file. */
  const myCard = () => {
    const next = S.version ? 'live' : S.drafted ? 'review' : 'sources';
    const chip = S.version ? ['ok', 'Published'] : S.cover ? ['warn', 'Not published yet'] : ['warn', 'No file yet'];
    const cv = cover();
    return `<li class="book-card${cv ? '' : ' empty'}" style="--i:0${cv ? ';' + colours(cv) : ''}"><div class="book-art">${cv ? art(cv.art) : icon('up')}</div><small>Chapter 4</small><b>${esc(D.book.chapters[3].title)}</b><span class="chip ${chip[0]}">${chip[1]}</span>
      <button class="soft" data-act="stage" data-arg="${next}">${cv ? 'Open' : 'Add the file'}</button></li>`;
  };

  function classPage() {
    const subject = S.subject;
    const science = subject === 'Science';
    const have = shelf(subject);
    const group = C.groupOf(subject);
    const set = C.SETS[group];
    const list = D.book.chapters;
    const used = [...takenIn(subject), ...(science && S.cover ? [S.cover] : [])];
    const tiles = science
      ? (S.added ? [myCard()] : [])
      : have.map((c, i) => bookCard(i + 1, c.title, c.cover, ['warn', 'Just uploaded'], i));
    return `<header class="hero class-hero">
        ${art(set.art[0], 'hero-art a1')}${art(set.art[2], 'hero-art a2')}
        <div class="hero-crumbs">Classes / Class 6 – A</div>
        <div class="subjects">${SUBJECT_TABS.map(n => `<button data-act="subject" data-arg="${n}" aria-pressed="${n === subject}">${n}</button>`).join('')}</div>
        <div class="hero-title"><h1>${subject}</h1></div>
        <p class="hero-sub">Class 6 – A · Hindi · Priya Menon</p>
        <div class="hero-stats"><div>${icon('users')}<b>24</b>students</div><button data-act="stage" data-arg="messages">${icon('chat')}<b>${M.messages.waitingCount()}</b>questions waiting</button><div>${icon('book')}<b>${tiles.length}</b>${tiles.length === 1 ? 'chapter' : 'chapters'}</div></div>
      </header>
      <div class="flow">
        <div class="flow-head"><div><h2>Chapters</h2><p>Every chapter gets a cover when you upload it. Students see the same one.</p></div>
          ${science ? `<button class="primary big" data-act="dialog" data-arg="open">${icon('plus')}Add chapter</button>`
            : `<button class="soft big" data-act="trial">${icon('up')}Try it: upload a chapter</button>`}</div>
        ${tiles.length ? `<ol class="shelf">${tiles.join('')}</ol>` : `<div class="nothing">${art(set.art[0])}<p>No chapters yet. Add one, and it gets a cover from the set below when you upload its pages.</p></div>`}
        <section class="panel-card cover-set"><div class="panel-head"><div><h3>${subject} covers</h3>
            <p>${set.art.length} drawings in ${set.shades.length} colours. eLearn picks one at random, choosing drawings this subject has not used first.</p></div></div>
          <div class="set-grid">${set.shades.map((_, k) => set.art.map(a => {
            const id = `${group}/${a}/${k}`;
            return swatch(id, used.includes(id) ? 'used' : '');
          }).join('')).join('')}</div></section>
      </div>
      ${S.dialog ? `<div class="modal"><div class="dialog" role="dialog" aria-modal="true" aria-label="Add chapter">
        <aside><div class="cover-fan">${['science/atom/1', 'science/flask/0', 'science/telescope/2'].map((id, i) => swatch(id, `f${i}`)).join('')}</div>
          <small>Chapter 4 · ${esc(D.book.title)}</small><h2>Exploring Magnets</h2>
          <p class="aside-note">eLearn picks one of the Science covers when you upload the pages.</p>
          <ol><li>Add the textbook pages</li><li>eLearn drafts the lessons</li><li>You check and approve</li><li>Students get it</li></ol></aside>
        <div class="form"><h2>Add chapter</h2><p>Name the chapter, then add its textbook pages and draft it.</p>
          <label class="field">Chapter of the textbook<select>${list.map(c => `<option ${c.number === 4 ? 'selected' : ''}>${c.number}. ${esc(c.title)}</option>`).join('')}</select></label>
          <label class="field">Chapter title<input type="text" value="Exploring Magnets"><em>Web address: exploring-magnets</em></label>
          <div class="field">Licence
            <div class="picks"><label class="pick"><input type="radio" name="lic">${icon('pen')}<b>My own material</b><small>May be shared</small></label>
              <label class="pick"><input type="radio" name="lic" checked>${icon('lock')}<b>NCERT or restricted</b><small>Stays with your class</small></label></div></div>
          <div class="actions"><button class="quiet" data-act="dialog">Cancel</button><button class="primary big" data-act="stage" data-arg="sources">Add chapter ${icon('arrow')}</button></div></div>
      </div></div>` : ''}`;
  }

  // ---------------------------------------------------------------- the student app's screens
  /** A chapter as one line of a list on the phone. */
  const appRow = (n, title, id, lang, extra = '') => `${swatch(id)}<span class="app-words"><small>${esc(M.appT('crumbs.chapter_n', lang).replace('{n}', n))}${extra}</small><b lang="${lang}">${esc(title)}</b></span>`;
  const fresh = lang => (S.announce ? ` <em>${esc(M.appT('chapter.new', lang))}</em>` : '');

  /** The app's Home and Subject screens, as a student of this class sees them once the chapter is published. */
  M.appScreen = sec => {
    const L = S.lang;
    const cv = cover() || plain('Science');
    const title = T('title/title');
    const subject = M.appT('subject.name.science', L);
    if (sec === 'apphome') {
      return `<div class="app-sky" style="${colours(cv)}"><h4 lang="${L}">${esc(M.appT('home.morning', L).replace('{name}', 'Sai'))}</h4>${art(cv.art, 'app-art')}</div>
        <div class="app-sea" style="${colours(cv)}"><small lang="${L}">${esc(M.appT('progress.place', L).replace('{subject}', subject).replace('{n}', 4))}</small><b lang="${L}">${esc(title)}</b>
          <button class="p-gold" data-act="sec" data-arg="read" lang="${L}">${esc(M.appT('step.read', L))} →</button></div>
        <div class="p-body"><h5 lang="${L}">${esc(M.appT('today.title', L))}</h5><button class="app-row" data-act="sec" data-arg="home">${appRow(4, title, S.cover, L, fresh(L))}</button></div>`;
    }
    const base = plain('Science');
    return `<div class="p-top" style="${colours(base)}"><span class="p-art" aria-hidden="true">${C.draw(base.art)}</span><small>Class 6 A</small><b lang="${L}">${esc(subject)}</b></div>
      <div class="p-body"><button class="app-row mine" data-act="sec" data-arg="home">${appRow(4, title, S.cover, L, fresh(L))}</button></div>`;
  };

  // ---------------------------------------------------------------- 1. sources
  function sources() {
    const added = S.file === 'added';
    const locked = S.reached > 0;
    const fan = n => `<div class="fan">${Array.from({ length: n }, (_, i) => `<img src="${pageImg(i + 1)}" alt="" style="--i:${i};--n:${n}">`).join('')}</div>`;
    let drop;
    if (added) {
      drop = `<div class="file-ready">${fan(5)}
        <div class="file-line"><span class="ok-mark">${icon('tick')}</span><div><b>${FILE.filename}</b><small>${FILE.pages} pages · ${MB} MB${locked ? ' · used for the draft' : ' · ready to draft'}</small></div>
          <button class="soft" data-act="source">${icon('eye')}View</button>${locked ? '' : `<button class="quiet" data-act="removeFile">${icon('redo')}Replace</button>`}</div></div>`;
    } else if (S.tab === 'paste') {
      drop = `<div class="paste"><textarea id="paste" placeholder="Paste the chapter or your own notes here" aria-label="Chapter text"></textarea>
        <div class="actions"><span class="hint">Pasting is not connected in this mockup.</span><button class="primary" disabled>Use this text</button></div></div>`;
    } else if (S.file === 'uploading') {
      drop = `<div class="drop busy"><div class="ring" id="up-ring" style="--p:${S.uploaded}"><span><b id="up-pct">${S.uploaded}</b>%</span></div><h3>Uploading ${FILE.filename}</h3><p>${MB} MB</p></div>`;
    } else if (S.file === 'chosen') {
      drop = `<div class="drop chosen"><img class="thumb" src="${pageImg(1)}" alt="First page"><h3>${FILE.filename}</h3><p>${FILE.pages} pages · ${MB} MB</p>
        <div class="row"><button class="primary big" data-act="upload">${icon('up')}Upload</button><button class="quiet" data-act="removeFile">Choose another</button></div></div>`;
    } else {
      drop = `<button class="drop" data-act="choose" id="drop"><span class="drop-art">${art('book')}<i>${icon('up')}</i></span>
        <h3>Drop your chapter PDF here</h3><p>or <u>browse your computer</u></p><small>PDF or text · up to 50 MB · several scanned pages? Make them one PDF first.</small></button>`;
    }
    const tile = (code, glyph, name, note, locked2) => `<label class="lang-pick${locked2 ? ' fixed' : ''}"><input type="checkbox" ${locked2 ? 'checked disabled' : `data-lang="${code}" ${S.langs[code] ? 'checked' : ''} ${locked ? 'disabled' : ''}`}>
      <span class="glyph" lang="${code}">${glyph}</span><b>${name}</b><small>${note}</small><i>${icon(locked2 ? 'lock' : 'tick')}</i></label>`;
    const cv = cover();
    const coverCard = cv
      ? `<section class="panel-card cover-card new"><h3>Chapter cover</h3><p class="hint">Picked from the Science covers. It stays with this chapter, here and in the app.</p>
          <div class="app-row">${appRow(4, 'Exploring Magnets', S.cover, 'en')}</div>${setRow('Science', S.cover)}
          ${locked ? '' : '<button class="mock-only" data-act="repick">Mockup only: show another random pick</button>'}</section>`
      : `<section class="panel-card cover-card"><h3>Chapter cover</h3><p class="hint">eLearn picks one of the Science covers when you upload.</p>${setRow('Science')}</section>`;
    return `${hero()}
      <div class="flow split">
        <section class="panel-card">
          <div class="panel-head"><div><h2>Add your chapter</h2><p>One PDF of the chapter is all eLearn needs.</p></div>
            ${added || locked ? '' : `<span class="seg"><button data-act="tab" data-arg="upload" aria-pressed="${S.tab === 'upload'}">Upload a PDF</button><button data-act="tab" data-arg="paste" aria-pressed="${S.tab === 'paste'}">Paste text</button></span>`}</div>
          ${drop}
          ${locked ? '<p class="hint">To start over with a different file, use Restart at the top.</p>' : ''}
        </section>
        <div class="stack">
          ${coverCard}
          <section class="panel-card"><h3>Languages</h3><p class="hint">Each added language takes about 45 AI requests. You can add one later too.</p>
            <div class="lang-picks">${tile('hi', 'हि', 'Hindi', 'Class language', true)}${tile('en', 'En', 'English', 'Always written', true)}${tile('te', 'తె', 'Telugu', 'Add it')}${tile('kn', 'ಕ', 'Kannada', 'Add it')}</div></section>
          <section class="panel-card"><h3>What you will get</h3><ul class="gets">${[['book', 'Lessons to read'], ['map', 'Mind map'], ['cards', 'Flashcards'], ['quiz', 'Quiz'], ['doc', 'Summary'], ['list', 'Word list'], ['audio', 'Audio lesson'], ['chat', 'Saved answers']]
            .map(([i, n], k) => `<li style="--i:${k}">${icon(i)}${n}</li>`).join('')}</ul></section>
        </div>
      </div>
      ${bar(locked ? backTo('review', 'Back to review') : '<button class="quiet" data-act="stage" data-arg="add">' + icon('back') + 'Back to the class</button>',
        added ? 'Drafting takes a few minutes. You can leave the page while it works.' : 'Add the file first.',
        locked ? `<button class="primary big" data-act="stage" data-arg="draft">See the draft ${icon('arrow')}</button>`
          : `<button class="primary big shine" data-act="stage" data-arg="draft" ${added ? '' : 'disabled'}>${icon('sparkle')}Generate draft</button>`)}`;
  }

  // ---------------------------------------------------------------- 2. drafting
  const PIPE = [['extract', 'scan', 'Read pages', 'Reading your pages'], ['pages', 'doc', 'Explain pages', 'Explaining the book, page by page'],
    ['ids', 'list', 'Number sentences', 'Numbering paragraphs and sentences'], ['translate', 'translate', 'Translate to Hindi', 'Translating and simplifying'],
    ['verify', 'check', 'Check', 'Checking numbers, terms and equations'], ['generate', 'sparkle', 'Study tools', 'Making the mind map, quiz and more']];
  const TOTAL = D.layouts.length;
  const PAGE_MS = 650;
  const READ_MS = PAGE_MS * TOTAL;
  /** When each later stage starts, in milliseconds after the last page was read, and the percent it starts at. */
  const LATER = [[0, 'pages', 15], [3500, 'ids', 40], [6500, 'translate', 42], [13500, 'verify', 60], [17000, 'generate', 75], [25000, 'done', 100]];
  let run = { ms: 0, paused: false, shown: {} };
  const sentenceAt = i => `sentences/${D.paragraphs[i].sentences[0]}/standard`;
  const SAMPLES = [3, 4, 5].map(sentenceAt);
  const letters = s => (window.Intl?.Segmenter ? [...new Intl.Segmenter('hi').segment(s)].map(x => x.segment) : [...s]);

  function draftPage() {
    return `${hero()}
    <div class="studio-night" id="night">
      <div class="dx">
        <div class="dx-top">
          <div class="dx-ring" id="dx-ring" style="--p:0"><span id="dx-pct">0%</span></div>
          <div class="dx-say" role="status"><h2 id="dx-title">Reading your pages</h2><p id="dx-sub"></p><small id="dx-log"></small></div>
          <div class="dx-tools"><button class="glass" id="dx-pause" data-act="pause">${icon('pause')}Pause animation</button></div>
        </div>
        <ol class="dx-track">${PIPE.map(p => `<li data-stage="${p[0]}"><span>${icon(p[1])}</span><b>${p[2]}</b></li>`).join('')}</ol>
        <div class="dx-body">
          <figure class="dx-view"><div class="dx-desk">
              <img class="under u2" id="dx-u2" alt=""><img class="under u1" id="dx-u1" alt="">
              <div class="dx-sheet" id="dx-sheet" style="aspect-ratio:${D.layouts[0].width}/${D.layouts[0].height}"><img id="dx-img" alt="The page being read"><div id="dx-boxes"></div><span class="dx-scan" id="dx-scan"></span></div>
            </div><figcaption id="dx-cap"></figcaption></figure>
          <div class="dx-bench" id="dx-bench" aria-live="off"></div>
        </div>
        <ol class="dx-strip" id="dx-strip">${D.layouts.map((l, i) => `<li><img src="${pageImg(i + 1)}" alt="" loading="lazy"><span>${i + 1}</span></li>`).join('')}</ol>
      </div>
    </div>
    ${bar('<button class="quiet" data-act="stage" data-arg="sources">' + icon('back') + 'Back to sources</button>',
      '<span id="dx-hint">This takes a few minutes. You can leave this page; the draft keeps building.</span>',
      `<button class="primary big shine" id="dx-open" data-act="stage" data-arg="review" disabled>Open the draft ${icon('arrow')}</button>`)}`;
  }

  /** What is on the right-hand bench while each stage runs: the real things being made. */
  const BENCH = {
    extract: () => `<div class="counts">${[['dx-c-text', 'blocks of text'], ['dx-c-head', 'headings'], ['dx-c-fig', 'pictures']].map(([id, n]) => `<div><b id="${id}">0</b><span>${n}</span></div>`).join('')}</div>
      <div class="bench-card"><h3>Pictures found</h3><ul class="wall" id="dx-wall"></ul></div>`,
    pages: () => `<div class="bench-card"><h3>Writing each page in plain words</h3><ul class="explain">${D.pages.slice(0, 6).map((p, i) => `<li style="--i:${i}"><img src="${pageImg(p.n)}" alt=""><span><b>${esc(T(`pages/${p.n}/title`, 'en'))}</b><i></i><i></i></span>${icon('tick')}</li>`).join('')}</ul></div>`,
    ids: () => `<div class="bench-card"><h3>Every sentence gets a number</h3><ul class="numbers">${D.paragraphs.slice(0, 7).map((p, i) => `<li style="--i:${i}"><span>${p.id.replace('p00', 'p').replace('p0', 'p')}</span>${esc(T(sentenceAt(i), 'en'))}</li>`).join('')}</ul></div>`,
    translate: () => `<div class="bench-card"><h3>From English to Hindi</h3><div class="pairs">${SAMPLES.map((path, i) => `<div class="pair-x" style="--i:${i}"><p lang="en">${esc(T(path, 'en'))}</p><p lang="hi" class="typed" id="dx-type-${i}"></p></div>`).join('')}</div></div>`,
    verify: () => `<div class="bench-card"><h3>Checking it against the book</h3><ul class="checks">${['Numbers are the same as in the book', 'Each word is used the same way everywhere', 'Equations are unchanged', 'No sentence was left out'].map((c, i) => `<li style="--i:${i}"><span>${icon('tick')}</span>${c}</li>`).join('')}</ul></div>`,
    generate: () => {
      const root = D.nodes.find(n => !n.parent);
      const branches = D.nodes.filter(n => n.parent === root.id);
      const spots = [[60, 34], [260, 30], [282, 118], [56, 126], [170, 150]];
      const extra = ['te', 'kn'].filter(c => S.langs[c]).map(c => langOf(c).name);
      return `<div class="tools">
        <div class="tool wide" style="--i:0"><h4>${icon('map')}Mind map</h4><svg viewBox="0 0 340 176" class="mm">
          ${branches.slice(0, 5).map((b, i) => `<path d="M170 88 Q ${(170 + spots[i][0]) / 2} 88 ${spots[i][0]} ${spots[i][1]}" style="--i:${i}"/>`).join('')}
          <g class="root"><rect x="125" y="72" width="90" height="32" rx="16"/><text x="170" y="93" lang="hi">${esc(T(`mindmap/${root.id}/label`, 'hi'))}</text></g>
          ${branches.slice(0, 5).map((b, i) => `<g style="--i:${i}"><rect x="${spots[i][0] - 42}" y="${spots[i][1] - 13}" width="84" height="26" rx="13"/><text x="${spots[i][0]}" y="${spots[i][1] + 5}" lang="hi">${esc(T(`mindmap/${b.id}/label`, 'hi'))}</text></g>`).join('')}</svg></div>
        <div class="tool" style="--i:1"><h4>${icon('cards')}Flashcards</h4><div class="mini-flip"><span lang="hi">${esc(T(`flashcards/${D.cards[0]}/front`, 'hi'))}</span><span lang="hi">${esc(T(`flashcards/${D.cards[0]}/back`, 'hi'))}</span></div></div>
        <div class="tool" style="--i:2"><h4>${icon('quiz')}Quiz</h4><p lang="hi" class="q">${esc(T(`quiz/${D.quiz[0].id}/stem`, 'hi'))}</p><ul class="mini-opts">${D.quiz[0].options.slice(0, 3).map((o, i) => `<li class="${o === D.quiz[0].correct ? 'right' : ''}" style="--i:${i}" lang="hi">${esc(T(`quiz/${D.quiz[0].id}/options/${o}/text`, 'hi'))}</li>`).join('')}</ul></div>
        <div class="tool wide" style="--i:3"><h4>${icon('list')}Words</h4><div class="words">${D.terms.slice(0, 8).map((g, i) => `<span style="--i:${i}" lang="hi">${esc(T(`glossary/${g.id}/localized`, 'hi'))} <small lang="en">${esc(g.en)}</small></span>`).join('')}</div></div>
        ${extra.length ? `<div class="tool wide slim" style="--i:4"><h4>${icon('translate')}Also writing ${extra.join(' and ')}</h4><i></i></div>` : ''}
      </div>`;
    },
    done: () => `<div class="done-box"><span class="done-tick">${icon('tick')}</span><h3>Everything is ready for you to check</h3>
      <ul class="made">${made().map(([name, n, unit, i], k) => `<li style="--i:${k}">${icon(i)}<b data-count="${n}">0</b><span>${unit}</span><small>${name}</small></li>`).join('')}</ul></div>`
  };

  /** Change only what changed, so the animations are not started again on every tick. */
  function set(key, value, fn) {
    if (run.shown[key] === value) return;
    run.shown[key] = value;
    fn(value);
  }
  function countUp() {
    document.querySelectorAll('[data-count]').forEach(x => {
      const n = Number(x.dataset.count);
      if (calm) { x.textContent = n; return; }
      let k = 0;
      const step = setInterval(() => { k += 1; x.textContent = Math.round((n * k) / 20); if (k >= 20 || !x.isConnected) clearInterval(step); }, 35);
    });
  }

  function paintDraft() {
    if (!el('night')) return;
    const read = S.drafted ? TOTAL : Math.min(TOTAL, Math.floor(run.ms / PAGE_MS) + 1);
    const after = run.ms - READ_MS;
    const now = S.drafted ? LATER[LATER.length - 1] : after < 0 ? [0, 'extract', Math.max(1, Math.round((run.ms / READ_MS) * 14))] : [...LATER].reverse().find(x => after >= x[0]);
    const stage = now[1];
    const done = stage === 'done';
    const next = LATER[LATER.indexOf(now) + 1];
    const percent = done ? 100 : next && after >= 0 ? Math.round(now[2] + ((after - now[0]) / (next[0] - now[0])) * (next[2] - now[2])) : now[2];
    const page = done ? 1 : after < 0 ? read : ((TOTAL - 1 + Math.floor(after / 1800)) % TOTAL) + 1;
    const layout = D.layouts[page - 1];
    const index = done ? PIPE.length : PIPE.findIndex(p => p[0] === stage);

    set('stage', stage, () => {
      el('night').className = `studio-night is-${stage}`;
      document.querySelectorAll('.dx-track li').forEach((li, i) => {
        li.className = i < index ? 'done' : i === index ? 'active' : 'todo';
        li.querySelector('span').innerHTML = icon(i < index ? 'tick' : PIPE[i][1]);
      });
      el('dx-title').textContent = done ? 'Your draft is ready' : PIPE[index][3];
      el('dx-bench').innerHTML = BENCH[stage]();
      el('dx-open').disabled = !done;
      el('dx-pause').hidden = done;
      el('dx-hint').textContent = done ? 'Students see nothing until you approve and publish.' : 'This takes a few minutes. You can leave this page; the draft keeps building.';
      if (done) countUp();
    });
    set('percent', percent, () => { el('dx-ring').style.setProperty('--p', percent); el('dx-pct').textContent = percent + '%'; });
    set('sub', `${stage}/${page}`, () => { el('dx-sub').textContent = done ? `${TOTAL} pages of ${FILE.filename} became one chapter in ${2 + ['te', 'kn'].filter(c => S.langs[c]).length} languages.` : `Page ${page} of ${TOTAL} · ${FILE.filename}`; });
    set('page', page, () => {
      const img = el('dx-img');
      img.src = pageImg(page);
      img.style.animation = 'none';
      void img.offsetWidth;
      img.style.animation = '';
      el('dx-u1').src = pageImg((page % TOTAL) + 1);
      el('dx-u2').src = pageImg(((page + 1) % TOTAL) + 1);
      el('dx-boxes').innerHTML = layout.blocks.map((b, i) => `<span class="dx-box ${b.kind}" style="left:${b.box[0] * 100}%;top:${b.box[1] * 100}%;width:${b.box[2] * 100}%;height:${b.box[3] * 100}%;--i:${i}"></span>`).join('');
      el('dx-cap').textContent = `Page ${page} of ${TOTAL}`;
    });
    set('read', `${read}/${page}`, () => {
      const strip = el('dx-strip');
      [...strip.children].forEach((li, i) => {
        li.className = `${i < read ? 'read' : ''}${i + 1 === page && !done ? ' now' : ''}`;
        if (i < read && !li.querySelector('i')) li.insertAdjacentHTML('beforeend', `<i>${icon('tick')}</i>`);
      });
      strip.scrollLeft = strip.children[page - 1].offsetLeft - strip.clientWidth / 2;
    });
    const seen = D.layouts.slice(0, read).flatMap(l => l.blocks.map(b => ({ l, b })));
    const kind = k => seen.filter(x => x.b.kind === k);
    if (stage === 'extract') {
      set('counts', read, () => {
        el('dx-c-text').textContent = kind('text').length + kind('equation').length;
        el('dx-c-head').textContent = kind('heading').length;
        const figs = kind('figure');
        el('dx-c-fig').textContent = figs.length;
        el('dx-wall').innerHTML = figs.slice(-12).map(({ l, b }) => {
          const [x, y, w, h] = b.box;
          const bw = Math.max(w, .01), bh = Math.max(h, .01);
          const pos = (start, size) => (size >= 1 ? 0 : (start / (1 - size)) * 100);
          return `<li><span style="--ar:${(bw * l.width) / (bh * l.height)};background-size:${100 / bw}% ${100 / bh}%;background-position:${pos(x, bw)}% ${pos(y, bh)}%;background-image:url('${pageImg(l.page)}')"></span></li>`;
        }).join('');
      });
    }
    if (stage === 'translate') {
      const t = after - 6500;
      SAMPLES.forEach((path, i) => {
        const all = letters(T(path, 'hi'));
        const n = calm ? all.length : Math.max(0, Math.min(all.length, Math.floor((t - 500 - i * 2000) / 30)));
        set(`type${i}`, n, () => { el(`dx-type-${i}`).textContent = all.slice(0, n).join(''); });
      });
    }
    const log = done ? 'Draft saved for your review' : stage === 'extract'
      ? `Page ${page}: ${layout.blocks.filter(b => b.kind !== 'figure').length} text blocks, ${layout.blocks.filter(b => b.kind === 'figure').length} pictures`
      : PIPE[index][3];
    set('log', log, () => { el('dx-log').textContent = `› ${log}`; });

    if (done && !S.drafted) {
      S.drafted = true;
      M.newNotes();
      S.reached = Math.max(S.reached, at('draft'));
      stop();
      const pill = document.querySelector('.pill');
      if (pill) pill.innerHTML = '<i></i>Draft ready';
      document.querySelector('.journey li.is-busy')?.classList.remove('is-busy');
    }
  }
  function runDraft() {
    run = { ms: 0, paused: false, shown: {} };
    paintDraft();
    timer = setInterval(() => {
      if (run.paused) return;
      run.ms += 100;
      paintDraft();
    }, 100);
  }

  // ---------------------------------------------------------------- 4. approve
  const others = () => LANGS.filter(l => l.code === 'hi' || l.code === 'en' || S.langs[l.code]);
  function approve() {
    const notes = M.openIn(D.classLanguage);
    const open = notes.length;
    const shown = others();
    const done = shown.filter(l => S.approved[l.code] || (l.code === D.classLanguage && !open)).length;
    const sample = sentenceAt(3);
    const pageOf = path => {
      const q = D.paragraphs.find(p => p.sentences.some(id => path.startsWith(`sentences/${id}/`)));
      return q?.page || D.paragraphs.find(p => p.id === 'p051')?.page || 1;
    };
    return `${hero()}
      <div class="flow">
        <section class="ready ${open ? 'blocked' : 'clear'}">
          <div class="ring big" style="--p:${Math.round((done / shown.length) * 100)}"><span><b>${done}</b>/${shown.length}</span></div>
          <div><h2>${open ? `${open} ${open === 1 ? 'note' : 'notes'} to fix, then you can approve` : 'Ready for your approval'}</h2>
            <p>Approving marks every checked sentence as verified. Students only ever see approved text.</p>
            <ul class="ticks">${[['Source added', true], ['Draft made', true], ['Mind map has no errors', true], ['Notes fixed', !open]].map(([n, ok]) => `<li class="${ok ? 'ok' : ''}">${icon(ok ? 'tick' : 'clock')}${n}</li>`).join('')}</ul></div>
          ${art(cover().art, 'float')}
        </section>
        ${open ? `<div class="flow-head"><div><h2>Fix these first</h2></div></div>
          <div class="fixes">${notes.map((path, i) => `<button class="fix" data-act="goto" data-arg="${D.classLanguage}:${esc(path)}" style="--i:${i}">
            <img src="${pageImg(pageOf(path))}" alt=""><span><b>${esc(M.notes[path] || M.issues[D.classLanguage][path])}</b><small lang="${D.classLanguage}">${esc(T(path, D.classLanguage))}</small></span><i>${icon('arrow')}</i></button>`).join('')}</div>` : ''}
        <div class="flow-head"><div><h2>Languages</h2><p>Read what you can. A language you don't approve is left out of what students get.</p></div></div>
        <div class="approvals">${shown.map((l, i) => {
          const own = l.code === D.classLanguage;
          const ok = S.approved[l.code];
          const st = statusOf(l.code);
          return `<article class="approval${ok ? ' ok' : ''}" style="--i:${i}">
            <header><b lang="${l.code}">${l.own}</b><small>${own ? 'Class language' : l.name || 'Source text'}</small></header>
            <p lang="${l.code}">${esc(T(sample, l.code))}</p>
            <footer><button class="quiet" data-act="look" data-arg="${l.code}">${icon('eye')}Read it</button>
              ${ok ? `<span class="stamp">${icon('tick')}Approved</span>` : own ? '<span class="chip">With the chapter</span>' : `<button class="soft" data-act="approveLang" data-arg="${l.code}" ${st.warn ? 'disabled' : ''}>${icon('check')}Approve</button>`}</footer>
          </article>`;
        }).join('')}</div>
      </div>
      ${bar(backTo('review', 'Back to review'), `You approve as <b>Priya Menon</b>`,
        `<button class="primary big${open ? '' : ' shine'}" data-act="approve" ${open ? 'disabled' : ''}>${icon('check')}${open ? `Fix ${open} ${open === 1 ? 'note' : 'notes'} first` : 'Approve chapter'}</button>`)}`;
  }

  // ---------------------------------------------------------------- 5. build
  const BUILD = [[0, 'Recording audio', 'The chapter read aloud'], [55, 'Preparing search for the tutor', 'So it can find the right page'], [80, 'Packing the chapter', 'One download that works offline']];
  const included = () => LANGS.filter(l => S.approved[l.code]);
  const leftOut = () => others().filter(l => !S.approved[l.code]);
  const stateOf = (p, i) => { const to = BUILD[i + 1] ? BUILD[i + 1][0] : 100; return p >= to ? 'ok' : p >= BUILD[i][0] && p >= 0 ? 'working' : 'waiting'; };
  const SCENES = [
    `<span class="eq">${'<i></i>'.repeat(9)}</span>`,
    `<span class="find"><i></i><i></i><i></i>${icon('scan')}</span>`,
    `<span class="pack">${icon('box')}</span>`
  ];

  function build() {
    const p = S.building;
    const going = p >= 0 && p < 100;
    const built = p >= 100;
    return `${hero()}
      <div class="flow build ${going ? 'going' : built ? 'built' : 'idle'}">
        <section class="forge">
          <div class="parcel" aria-hidden="true">
            <span class="fly f1" lang="hi">हि</span><span class="fly f2">${icon('audio')}</span><span class="fly f3" lang="te">తె</span><span class="fly f4">${icon('cards')}</span><span class="fly f5" lang="kn">ಕ</span><span class="fly f6">${icon('quiz')}</span>
            <div class="crate"><div class="lid"></div><div class="body-box" style="${colours(cover())}">${art(cover().art)}</div>${built ? `<span class="seal">${icon('tick')}</span>` : ''}</div>
          </div>
          <h2>${built ? 'Packed and ready to try' : going ? 'Building the chapter…' : 'Approved by Priya Menon'}</h2>
          <p>${built ? 'Nothing is shared yet. Try it as a student first.' : 'Building adds audio and search data and packs the chapter. Nothing is shared yet.'}</p>
          ${p >= 0 ? `<div class="forge-bar"><span id="b-bar" style="width:${p}%"></span></div><small><span id="b-pct">${p}</span>%</small>` : ''}
        </section>
        <div class="forge-steps">${BUILD.map(([, name, sub], i) => `<article class="forge-step ${p < 0 ? 'waiting' : stateOf(p, i)}" data-build="${i}" style="--i:${i}">
          ${SCENES[i]}<div><b>${name}</b><small>${sub}</small></div><em>${icon('tick')}</em></article>`).join('')}</div>
        <p class="in-pack">In the pack: ${included().map(l => `<span lang="${l.code}">${l.own}</span>`).join('')}<span>Audio lesson</span>${leftOut().length ? `<i>Left out until approved: ${leftOut().map(l => l.own).join(', ')}</i>` : ''}</p>
      </div>
      ${bar(backTo('approve', 'Back'), going ? 'You can leave this page; building carries on.' : '',
        built ? `<button class="primary big shine" data-act="stage" data-arg="preview">${icon('eye')}Try it as a student</button>`
          : `<button class="primary big shine" data-act="build" ${going ? 'disabled' : ''}>${icon('box')}${going ? 'Building…' : 'Build the chapter'}</button>`)}`;
  }

  // ---------------------------------------------------------------- 6. preview
  const TRY = [['read', 'Read a page'], ['cards', 'Flip a flashcard'], ['quiz', 'Answer a question'], ['lang', 'Change the language']];
  function preview() {
    if (!S.approved[S.lang]) S.lang = D.classLanguage;
    const parts = [['apphome', 'Home', 'home'], ['subject', 'Subject', 'grid'], ['home', 'Chapter', 'doc'], ['read', 'Read', 'book'], ['map', 'Mind map', 'map'], ['cards', 'Flashcards', 'cards'], ['quiz', 'Quiz', 'quiz'],
      ['summary', 'Summary', 'list'], ['words', 'Words', 'book'], ['listen', 'Listen', 'audio'], ['ask', 'Ask', 'chat'], ['pages', 'Book pages', 'pages']];
    const done = TRY.filter(t => S.tried[t[0]]).length;
    return `${hero()}
      <div class="stage-room">
        ${art(cover().art, 'room-art r1')}
        <section class="remote"><h3>Language</h3><div class="chips">${included().map(l => `<button data-act="lang" data-arg="${l.code}" aria-pressed="${S.lang === l.code}" lang="${l.code}">${l.own}</button>`).join('')}</div>
          <h3>Go to</h3><div class="keys">${parts.map(([id, name, i]) => `<button data-act="sec" data-arg="${id}" aria-pressed="${S.pv === id}">${icon(i)}<span>${name}</span></button>`).join('')}</div></section>
        <div class="stand"><div class="phone" id="phone">${M.phone()}</div></div>
        <section class="try"><h3>Try these</h3><p>${done === TRY.length ? 'You have tried it all.' : 'Use it the way a student will.'}</p>
          <div class="try-bar"><span style="width:${(done / TRY.length) * 100}%"></span></div>
          <ul>${TRY.map(([id, name]) => `<li class="${S.tried[id] ? 'ok' : ''}"><span>${icon('tick')}</span>${name}</li>`).join('')}</ul></section>
      </div>
      ${bar(backTo('review', 'Something is wrong'), 'Nothing has reached students yet.',
        `<button class="primary big shine" data-act="stage" data-arg="publish">Looks good, continue ${icon('arrow')}</button>`)}`;
  }

  // ---------------------------------------------------------------- 7. publish
  const picked = () => CLASSES.filter(c => c[0] === 'a' || S.also[c[0]]);
  const students = () => picked().reduce((n, c) => n + c[3], 0);
  function publish() {
    return `${hero()}
      <div class="flow split publish">
        <div class="stack">
          <section class="panel-card"><h3>Who gets it</h3>
            <div class="classes">${CLASSES.map(([id, name, subject, n, tone]) => {
              const on = id === 'a' || S.also[id];
              return `<label class="class-pick ${tone}${on ? ' on' : ''}"><input type="checkbox" ${on ? 'checked' : ''} ${id === 'a' ? 'disabled' : `data-also="${id}"`}>
                <span class="band">${art(C.SETS[C.groupOf(subject)].art[0])}<i>${icon('tick')}</i></span><b>${name}</b><small>${subject}</small><em>${icon('users')}${n} students</em></label>`;
            }).join('')}</div></section>
          <section class="panel-card notify"><div><h3>Tell students</h3>
              <label class="switch-row"><input type="checkbox" id="announce" ${S.announce ? 'checked' : ''}><i></i><span>Show it as new on their Home screen</span></label>
              <label class="field">What changed? (students see this)<textarea id="note" placeholder="For example: added the compass pictures">${esc(S.note)}</textarea></label></div>
            <div class="mini-phone" aria-hidden="true"><h5 lang="hi">${esc(M.appT('subject.name.science', 'hi'))}</h5>
              <div class="app-row mine">${appRow(4, T('title/title', 'hi'), S.cover, 'hi', fresh('hi'))}</div><p>On a student’s Science page</p></div>
          </section>
        </div>
        <aside class="cover">
          <div class="cover-top">${art(cover().art, 'float')}<small>Class 6 · Science · Chapter 4</small><h2>Exploring Magnets</h2><p>${included().filter(l => l.code !== 'en').map(l => `<span lang="${l.code}">${esc(T('title/title', l.code))}</span>`).join('')}</p></div>
          <ul>${made().map(([name, n, , i]) => `<li>${icon(i)}${name}<b>${n}</b></li>`).join('')}</ul>
          <div class="cover-foot">${included().map(l => `<span lang="${l.code}">${l.own}</span>`).join('')}</div>
        </aside>
      </div>
      ${bar(backTo('preview', 'Back to preview'), `${picked().length} ${picked().length === 1 ? 'class' : 'classes'} · works offline once downloaded`,
        `<button class="primary big shine" data-act="publishNow">${icon('send')}Publish to ${students()} students</button>`)}
      ${S.sending ? `<div class="sending" role="status"><div>${icon('send')}<span>${icon('phone')}</span><span>${icon('phone')}</span><span>${icon('phone')}</span></div><h2>Publishing to ${students()} students…</h2></div>` : ''}`;
  }

  // ---------------------------------------------------------------- 8. published
  function live() {
    const also = picked().slice(1).map(c => `${c[1]} ${c[2]}`);
    return `${hero()}
      <section class="party" id="party">
        ${art(cover().art, 'party-art p1')}${art(cover().art, 'party-art p2')}
        <span class="party-tick">${icon('tick')}</span>
        <h2>Exploring Magnets is live!</h2>
        <p>Version ${S.version} is published to Class 6 – A Science${also.length ? ` and ${also.join(' and ')}` : ''}.</p>
        <div class="reach"><div class="ring big" style="--p:0"><span><b>0</b>/${students()}</span></div><div><b>students have it so far</b><small>Each phone downloads it the next time it is online.</small></div></div>
        <ol class="after">${[['phone', 'Phones download it', 'Then it works without internet'], ['chart', 'You see who has it', 'On this page and in Analytics'], ['chat', 'Questions come to you', 'In Messages']]
          .map(([i, a, b], k) => `<li style="--i:${k}">${icon(i)}<b>${a}</b><small>${b}</small></li>`).join('')}</ol>
        <div class="row"><button class="primary big" data-act="again">${icon('pen')}Edit and publish a new version</button><button class="soft big" data-act="stage" data-arg="add">Back to the class</button></div>
      </section>
      <div class="have"><h2>What students have now</h2><p>Read only. Every section, in every language.</p></div>
      ${M.workspace()}`;
  }
  /** A short burst of confetti; nothing for people who ask for less motion. */
  function party() {
    const box = el('party');
    if (!box || calm) return;
    const colours = ['#ffd257', '#ff8b7a', '#7ee2b8', '#8fb4ff', '#d9a8ff'];
    const bits = document.createElement('div');
    bits.className = 'confetti';
    bits.innerHTML = Array.from({ length: 90 }, () => `<i style="left:${Math.random() * 100}%;background:${colours[Math.floor(Math.random() * colours.length)]};--d:${Math.random() * .7}s;--x:${(Math.random() - .5) * 220}px;--r:${Math.random() * 900}deg;--t:${1.8 + Math.random() * 1.4}s"></i>`).join('');
    box.appendChild(bits);
    setTimeout(() => bits.remove(), 4200);
  }

  // ---------------------------------------------------------------- the checking screen, with its own bar
  function review() {
    const open = M.openIn(D.classLanguage).length;
    return `${hero()}${M.workspace()}
      ${bar(open ? `<button class="soft" data-act="nextNote">${icon('arrow')}Show the next note</button>` : '<span></span>',
        open ? `<b>${open} ${open === 1 ? 'note' : 'notes'}</b> to fix before you can approve` : 'All notes are fixed. Check what you like, then approve.',
        `<button class="primary big${open ? '' : ' shine'}" data-act="stage" data-arg="approve">Next: Approve ${icon('arrow')}</button>`)}`;
  }

  // ---------------------------------------------------------------- drawing
  const PAGE = { sources, draft: draftPage, review, approve, build, preview, publish, live, messages: M.messages.page };
  M.draw = () => {
    const stage = S.stage;
    const theme = stage === 'add' || stage === 'messages' ? colours(plain(S.subject)) : M.coverStyle();
    app.innerHTML = `${side()}<div class="body page-${stage}${S.editing ? ' editing' : ''}" style="${theme}">${stage === 'add' ? classPage() : PAGE[stage]()}</div>`;
    if (stage === 'draft') { run.shown = {}; paintDraft(); }
    const i = WALK.findIndex(w => w[0] === stage);
    el('walk').innerHTML = `<span>Mockup</span><button data-act="walk" data-arg="-1" ${i === 0 ? 'disabled' : ''} aria-label="Previous step">‹</button>
      <select id="walk-to" aria-label="Jump to a step">${WALK.map(([id, name], n) => `<option value="${id}" ${id === stage ? 'selected' : ''}>${n + 1}. ${name}</option>`).join('')}</select>
      <button class="go" data-act="walk" data-arg="1" ${i === WALK.length - 1 ? 'disabled' : ''}>Next ›</button>`;
  };

  // ---------------------------------------------------------------- actions
  const lang = ACT.lang;
  const sec = ACT.sec;
  const flip = ACT.flip;
  const pick = ACT.pick;
  /** Tick off what the teacher has tried on the preview step. */
  function tried(what) {
    if (S.stage !== 'preview' || S.tried[what]) return;
    S.tried[what] = true;
    render();
  }
  Object.assign(ACT, {
    stage: go,
    walk(d) { const i = WALK.findIndex(w => w[0] === S.stage) + Number(d); if (WALK[i]) go(WALK[i][0]); },
    lang(code) { const changed = code !== S.lang; lang(code); if (changed) tried('lang'); },
    sec(id) { sec(id); if (id === 'read') tried('read'); },
    flip() { flip(); tried('cards'); },
    pick(o) { pick(o); tried('quiz'); },
    dialog(open) { S.dialog = open === 'open'; render(); },
    subject(name) { S.subject = name; render(false); },
    trial() {
      const list = shelf(S.subject);
      list.push({ title: `Your new chapter ${list.length + 1}`, cover: C.pick(S.subject, takenIn(S.subject)) });
      render();
      toast('Uploaded. eLearn picked a cover.');
    },
    repick() { S.cover = C.pick('Science', [...takenIn('Science'), S.cover]); render(); },
    tab(name) { S.tab = name; render(); },
    choose() { if (S.file !== 'none') return; S.file = 'chosen'; render(); },
    removeFile() { S.file = 'none'; S.uploaded = 0; render(); },
    upload() {
      if (S.file !== 'chosen') return;
      S.file = 'uploading'; S.uploaded = 0; render();
      timer = setInterval(() => {
        S.uploaded += 4;
        if (el('up-ring')) { el('up-ring').style.setProperty('--p', S.uploaded); el('up-pct').textContent = S.uploaded; }
        if (S.uploaded >= 100) { stop(); S.file = 'added'; ensureCover(); render(); toast('File added and a cover picked.'); }
      }, 60);
    },
    pause() {
      run.paused = !run.paused;
      el('night').classList.toggle('is-paused', run.paused);
      el('dx-pause').innerHTML = `${icon(run.paused ? 'play' : 'pause')}${run.paused ? 'Play' : 'Pause'} animation`;
    },
    look(code) { S.lang = code; S.sec = 'overview'; go('review'); },
    goto(arg) { const i = arg.indexOf(':'); S.stage = 'review'; S.editing = true; stop(); M.goPath(arg.slice(0, i), arg.slice(i + 1)); },
    nextNote() {
      const notes = M.openIn(D.classLanguage);
      if (!notes.length) return;
      M.goPath(D.classLanguage, notes[S.noteAt++ % notes.length]);
    },
    approveLang(code) { S.approved[code] = true; render(); toast(`${langOf(code).name || 'English'} approved.`); },
    approve() { S.approved.hi = true; S.building = -1; go('build'); },
    build() {
      S.building = 0; render();
      timer = setInterval(() => {
        S.building = Math.min(100, S.building + 1);
        if (S.building >= 100) { stop(); S.reached = Math.max(S.reached, at('build')); return render(); }
        if (!el('b-bar')) return;
        el('b-bar').style.width = S.building + '%';
        el('b-pct').textContent = S.building;
        document.querySelectorAll('[data-build]').forEach(x => {
          const name = `forge-step ${stateOf(S.building, Number(x.dataset.build))}`;
          if (x.className !== name) x.className = name;
        });
      }, 70);
    },
    publishNow() {
      if (S.sending) return;
      S.sending = true; render();
      timer = setTimeout(() => { S.version++; S.editing = false; S.sec = 'overview'; go('live'); }, calm ? 300 : 2200);
    },
    again() {
      S.approved = { hi: false, en: false, te: false, kn: false };
      S.building = -1;
      S.reached = at('review');
      S.sec = 'overview';
      S.tried = {};
      go('review');
      toast('Press any line and type. Students keep the old version until you publish.');
    },
    restart() {
      sheet('Restart this chapter?', `<p>The draft, your corrections and the other languages are thrown away. The uploaded file stays, and students keep what is already published.</p>
        <div class="actions"><button data-act="close">Keep the chapter</button><button class="primary" data-act="restartNow">Restart</button></div>`);
    },
    restartNow() {
      Object.keys(M.notes).forEach(k => delete M.notes[k]);
      Object.assign(S, { drafted: false, reached: 0, building: -1, tried: {}, approved: { hi: false, en: false, te: false, kn: false } });
      go('sources');
    }
  });

  document.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'walk-to') return go(t.value);
    if (t.dataset?.lang) S.langs[t.dataset.lang] = t.checked;
    if (t.dataset?.also) { S.also[t.dataset.also] = t.checked; render(); }
    if (t.id === 'announce') { S.announce = t.checked; render(); }
  });
  document.addEventListener('input', e => { if (e.target.id === 'note') S.note = e.target.value; });
  // dropping a file anywhere on the drop area chooses it
  document.addEventListener('dragover', e => { const d = e.target.closest?.('#drop'); if (!d) return; e.preventDefault(); d.classList.add('over'); });
  document.addEventListener('dragleave', e => e.target.closest?.('#drop')?.classList.remove('over'));
  document.addEventListener('drop', e => { if (!e.target.closest?.('#drop')) return; e.preventDefault(); ACT.choose(); });

  // A link can open a place directly: review.html#draft, or review.html#te/quiz for the checking screen.
  const [first, second] = location.hash.slice(1).split('/');
  if (LANGS.some(l => l.code === first)) {
    S.lang = first;
    if (M.secOf(second)) S.sec = second;
    go('review');
  } else {
    go(WALK.some(w => w[0] === first) ? first : 'add');
  }
})();
