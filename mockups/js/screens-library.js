// Home, then class → subject → textbook → chapters. New in the redesign: a student can be in several classes.
(function () {
  const M = window.M;
  const { CH, S, icon, esc, item, homeNav, top, more, mainBtn, screens, sheets, acts, CLASSES } = M;
  const chev = icon('chevron-right', 20);
  const tone = n => `style="--t:var(--a${n})"`;
  const ready = () => S.pub !== 'none';   // has the teacher published chapter 4?
  const openable = ch => ch.id && (ch.id !== 'magnets' || ready());

  // Short path back up. Each part is a full-size button.
  const crumbs = parts => `<nav class="crumbs" aria-label="Where you are">${parts.map(([label, to]) => `<button data-tab="${to}">${label}</button>`).join('<span aria-hidden="true">›</span>')}</nav>`;
  M.crumbs = crumbs;
  M.chapterCrumbs = () => {
    const at = M.whereIs(S.chapter);
    return crumbs([[at.cls.name, `class:${at.cls.id}`], [at.sub.name, `subject:${at.cls.id}.${at.sub.id}`], [`Chapter ${at.ch.n}`, `book:${at.book.id}`]]);
  };

  // What one chapter row says about itself.
  const chapterState = ch => {
    if (ch.done) return { kind: 'done', text: 'All 4 steps done' };
    if (!openable(ch)) return { kind: 'locked', text: 'Not added by your teacher yet' };
    const st = M.peek(ch.id);
    const size = M.DATA[ch.id].size;
    if (st.ch2 === 'loading') return { kind: 'open', text: 'Downloading…' };
    if (st.ch2 === 'none') return { kind: 'download', isNew: ch.id === 'magnets' && S.pub === 'new', text: `Tap to open · ${size}` };
    const done = Object.values(st.step).filter(Boolean).length;
    return { kind: 'open', done, text: done ? `${done} of 4 steps done` : 'On this phone · not started' };
  };
  const chaptersOf = sub => sub.books.flatMap(b => b.chapters);
  const hasNew = sub => S.pub === 'new' && chaptersOf(sub).some(c => c.id === 'magnets');
  const readyCount = chapters => chapters.filter(c => c.done || openable(c)).length;
  const doneCount = chapters => chapters.filter(c => c.done || (openable(c) && chapterState(c).done === 4)).length;
  const newTag = '<span class="tag new">New</span>';

  // ---------- Home ----------
  const chapterCard = () => {
    const n = M.nextStep();
    const left = M.resume();
    const at = M.whereIs(S.chapter);
    const dots = `<div class="path-mini">${M.STEPS.map(s => `<span class="${S.step[s.id] ? 'done' : n && n.id === s.id ? 'now' : ''}">${S.step[s.id] ? '✓ ' : ''}${s.card}</span>`).join('')}</div>`;
    let action;
    if (S.ch2 === 'none') action = `<p class="small muted" style="margin:10px 0">${CH.size} with audio</p>${mainBtn(`${icon('download')} Download`, 'data-act="download"', 'tonal')}`;
    else if (S.ch2 === 'loading') action = `<div class="bar blue" style="margin:14px 0 8px"><i style="width:${S.ch2Pct}%"></i></div>${mainBtn('Downloading…', 'disabled', 'tonal')}`;
    else if (S.ch2 === 'ready') action = `<p class="small" style="margin:10px 0;color:var(--ok);font-weight:700">✓ Ready. Works without internet.</p>${mainBtn('Start', 'data-act="startChapter"')}`;
    else action = `${dots}${left ? mainBtn(`Continue: ${left === 'cards' ? 'Flashcards' : 'Quiz'}`, `data-go="${left}"`) : mainBtn(n ? `Continue: ${n.name}` : 'Practise again', `data-go="${n ? n.go : 'cards'}"`)}`;
    const open = S.ch2 === 'started' ? 'data-go="learn"' : S.ch2 === 'ready' ? 'data-act="startChapter"' : '';
    return `<article class="card ${open ? 'opens' : ''}" ${open}>
      <div class="row"><div class="grow"><div class="small muted">${at.sub.name} · Chapter ${at.ch.n}</div><b class="title">${CH.content.title.target}</b></div>
        ${S.ch2 === 'none' || S.ch2 === 'loading' ? '' : more('cardmenu')}</div>
      ${S.update ? `<p class="tag info" style="margin-top:8px">Your teacher updated this chapter</p><p class="small muted">“I made paragraph 3 simpler.”</p>` : ''}
      ${action}
      ${open ? `<button class="link all" ${open}>See everything in this chapter ${icon('chevron-right', 18)}</button>` : ''}
    </article>`;
  };

  const newCard = () => {
    const at = M.whereIs('magnets');
    return `<article class="newcard">
      <div class="eyebrow">New from ${at.sub.teacher}</div>
      <div class="big">${M.titleOf('magnets')}</div>
      <div class="small">${at.cls.name} · ${at.sub.name} · Chapter ${at.ch.n}</div>
      ${mainBtn('Open chapter', 'data-act="chapter" data-arg="magnets"')}
    </article>`;
  };

  const classCard = c => {
    const fresh = c.subjects.some(hasNew);
    return `<button class="classcard" data-go="class:${c.id}" ${tone(c.tone)}>
      <span class="tile-ic" ${tone(c.tone)}>${icon(c.icon, 26)}</span>
      <span class="grow"><b>${c.name}</b><small>${c.subjects.length} ${c.subjects.length === 1 ? 'subject' : 'subjects'} · ${c.teacher}</small></span>
      ${fresh ? newTag : ''}${chev}</button>`;
  };

  screens.home = () => {
    M.useChapter(S.recent);
    const bell = `<button class="iconbtn" data-act="openReply" aria-label="Teacher replies">${icon('bell')}${M.unread() ? `<span class="dotn">${M.unread()}</span>` : ''}</button>`;
    const head = `<div class="top solo"><div class="brand">${window.BRAND} eLearn <em>AI</em></div>${bell}</div>`;
    const join = `<button class="dashed" data-sheet="join">${icon('plus')} Join a class with a code</button>`;
    if (S.loading) return head + `<div class="scroll stack" aria-label="Loading"><div class="skel" style="height:120px"></div><div class="skel" style="height:200px"></div><div class="skel" style="height:80px"></div><div class="skel" style="height:80px"></div></div>` + homeNav('home');
    if (S.noClasses) return head + `<div class="scroll stack" data-key="home"><div class="empty"><span class="art">${icon('classes', 44)}</span><p class="big">You are not in a class yet</p><p class="muted">Ask your teacher for the class code.</p>${mainBtn('Enter class code', 'data-sheet="join"')}</div></div>` + homeNav('home');
    const reply = S.threads.find(t => t.unread);
    return head + `<div class="scroll stack" data-key="home">
      ${S.pub === 'new' ? newCard() : ''}
      <div class="eyebrow">Continue learning</div>
      ${chapterCard()}
      <div class="eyebrow">My classes</div>
      ${CLASSES.map(classCard).join('')}
      <div class="eyebrow">To do today</div>
      <button class="practice-line" data-go="review"><span class="tile-ic" ${tone(3)}>${icon('flashcards')}</span><span class="grow"><b>Practise 10 questions</b><br><span class="small muted">about 3 min</span></span>${icon('chevron-right')}</button>
      ${reply ? `<button class="practice-line" data-act="openReply" style="background:var(--surface)"><span class="tile-ic" ${tone(5)}>${icon('ask')}</span><span class="grow"><b>Your teacher replied</b><br><span class="small muted">${esc(reply.q)}</span></span>${icon('chevron-right')}</button>` : ''}
      ${join}
      <button class="link" data-act="importFile">${icon('folder', 18)} Add a chapter from a file</button>
    </div>` + homeNav('home');
  };

  // ---------- one class: its subjects ----------
  screens.class = id => {
    const c = M.classBy(id);
    const tile = s => `<button class="subject" data-go="subject:${c.id}.${s.id}" ${tone(s.tone)}>
      <span class="row" style="justify-content:space-between"><span class="tile-ic" ${tone(s.tone)}>${icon(s.icon, 26)}</span>${hasNew(s) ? newTag : ''}</span>
      <b>${s.name}</b><small>${s.teacher}</small>
      <small class="count">${readyCount(chaptersOf(s)) ? `${readyCount(chaptersOf(s))} ${readyCount(chaptersOf(s)) === 1 ? 'chapter' : 'chapters'}` : 'No chapters yet'}</small></button>`;
    return top(c.name) + `<div class="scroll stack" data-key="class-${c.id}">
      ${crumbs([['Home', 'home']])}
      <div class="who-row"><span class="avatar">PM</span><span class="grow"><b>${c.teacher}</b><small>${c.note}</small></span></div>
      <div class="eyebrow">Subjects</div>
      <div class="grid2">${c.subjects.map(tile).join('')}</div>
    </div>` + homeNav('home');
  };

  // ---------- one subject: its textbooks ----------
  const cover = b => `<span class="cover" ${tone(b.tone)}><b>${b.title}</b><i>${b.sub.includes('Grade 6') ? 'Grade 6' : 'Notes'}</i></span>`;
  const bookProgress = b => {
    if (!b.chapters.length) return '<small>No chapters yet</small>';
    const done = doneCount(b.chapters);
    return `<small>${readyCount(b.chapters)} of ${b.chapters.length} chapters added</small><span class="bar"><i style="width:${done / b.chapters.length * 100}%"></i></span><small>${done} finished</small>`;
  };
  screens.subject = ref => {
    const { cls, sub } = M.subjectBy(ref);
    return top(sub.name) + `<div class="scroll stack" data-key="subject-${cls.id}-${sub.id}">
      ${crumbs([['Home', 'home'], [cls.name, `class:${cls.id}`]])}
      <div class="who-row"><span class="avatar">${sub.teacher.split(' ').map(w => w[0]).join('')}</span><span class="grow"><b>${sub.teacher}</b><small>Teaches ${sub.name}</small></span>
        <button class="chip" data-go="teacher">${icon('ask', 18)} Message</button></div>
      <div class="eyebrow">Textbooks</div>
      ${sub.books.map(b => `<button class="bookrow" data-go="book:${b.id}">${cover(b)}<span class="grow"><b>${b.title}</b><small>${b.sub}</small>${bookProgress(b)}</span>${hasNew({ books: [b] }) ? newTag : ''}${chev}</button>`).join('')}
    </div>` + homeNav('home');
  };

  // ---------- one textbook: its chapters ----------
  screens.book = id => {
    const { cls, sub, book: b } = M.bookBy(id);
    const row = ch => {
      const st = chapterState(ch);
      const end = { done: `<span class="end ok">${icon('check')}</span>`, locked: `<span class="end">${icon('lock', 20)}</span>`, download: `<span class="end go">${icon('download')}</span>`, open: `<span class="end go">${icon('chevron-right')}</span>` }[st.kind];
      const act = openable(ch) ? `data-act="chapter" data-arg="${ch.id}"` : `data-act="noChapter" data-arg="${st.kind}"`;
      return `<button class="chrow ${st.kind} ${openable(ch) && st.done !== 4 ? 'live' : ''}" ${act}>
        <span class="num">${ch.n}</span>
        <span class="grow"><b>${ch.title}</b><small>${st.isNew ? `${newTag} ` : ''}${st.text}</small>
          ${st.done ? `<span class="bar"><i style="width:${st.done * 25}%"></i></span>` : ''}</span>${end}</button>`;
    };
    const body = b.chapters.length
      ? `<div class="eyebrow">Chapters</div><div class="list">${b.chapters.map(row).join('')}</div>`
      : `<div class="empty"><span class="art">${icon('chapter', 44)}</span><p class="big">No chapters yet</p><p class="muted">When ${sub.teacher} adds one, it appears here and on Home.</p></div>`;
    return top(b.title) + `<div class="scroll stack" data-key="book-${b.id}">
      ${crumbs([['Home', 'home'], [cls.name, `class:${cls.id}`], [sub.name, `subject:${cls.id}.${sub.id}`]])}
      <div class="bookhead">${cover(b)}<span class="grow"><b class="big">${b.title}</b><small>${b.sub}</small>${bookProgress(b)}</span></div>
      ${body}
    </div>` + homeNav('home');
  };

  sheets.join = () => ['Join a class', `<p class="small muted">Your teacher gives you the code.</p>
    <input class="input code" aria-label="Class code" placeholder="Class code" maxlength="8" autocomplete="off" autocapitalize="characters">
    ${mainBtn('Join', 'data-act="joinClass"')}`];

  Object.assign(acts, {
    chapter(id) {
      M.openChapter(id);
      if (S.ch2 === 'ready') S.ch2 = 'started';
      S.notify = false;
      M.go('learn');
    },
    noChapter(kind) { M.toast(kind === 'done' ? 'This mockup holds the text of chapter 4 and “Food from sunlight” only' : 'Your teacher has not added this chapter yet'); },
    joinClass() {
      const joined = !S.noClasses;
      S.noClasses = false;
      M.back();
      M.toast(joined ? 'This mockup already shows your classes' : 'Joined Class 6 – A');
    }
  });
})();
