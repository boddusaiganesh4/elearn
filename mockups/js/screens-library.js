// Home, Subjects and one subject with its chapters: two taps from Home to any chapter.
(function () {
  const M = window.M;
  const { CH, S, icon, esc, homeNav, more, mainBtn, btnIcon, scene, over, ring, screens, sheets, acts, CLASSES } = M;
  const { LOOK, CHAPTER_ART, draw, look } = window.LOOKS;
  const chev = icon('chevron-right', 20);
  const ready = () => S.pub !== 'none';   // has the teacher published chapter 4?
  const openable = ch => ch.id && (ch.id !== 'magnets' || ready());

  // What one chapter row says about itself.
  const chapterState = ch => {
    if (ch.done) return { kind: 'done', text: 'Finished' };
    if (!openable(ch)) return { kind: 'locked', text: 'Not added by your teacher yet' };
    const st = M.peek(ch.id);
    const size = M.DATA[ch.id].size;
    if (st.ch2 === 'loading') return { kind: 'open', text: 'Downloading…' };
    if (st.ch2 === 'none') return { kind: 'download', isNew: ch.id === 'magnets' && S.pub === 'new', text: `Download, ${size}` };
    const done = Object.values(st.step).filter(Boolean).length;
    return { kind: 'open', done, text: done ? `${done} of 4 steps done` : 'On this phone' };
  };
  const chaptersOf = sub => sub.books.flatMap(b => b.chapters);
  const hasNew = sub => S.pub === 'new' && chaptersOf(sub).some(c => c.id === 'magnets');
  const readyCount = chapters => chapters.filter(c => c.done || openable(c)).length;
  const doneCount = chapters => chapters.filter(c => c.done || (openable(c) && chapterState(c).done === 4)).length;
  const newTag = '<span class="tag new">New</span>';
  const artOf = (ch, sub) => CHAPTER_ART[ch.id] || CHAPTER_ART[ch.title] || LOOK[sub.id].art;
  M.chapterLook = chid => { const at = M.whereIs(chid); return { look: at.sub.id, art: artOf(at.ch, at.sub), share: 'ch-' + chid, at }; };

  // ---------- Home: one thing to do now, a short list for today, then the subjects ----------
  const steps = () => {
    const n = M.nextStep();
    return `<ol class="steps" aria-label="Steps in this chapter">${M.STEPS.map(s => `<li class="${S.step[s.id] ? 'done' : n && n.id === s.id ? 'now' : ''}">${S.step[s.id] ? icon('check', 15) : ''}${s.card}</li>`).join('')}</ol>`;
  };
  M.stepsBar = steps;
  const minutes = { read: 'about 5 min', map: 'about 2 min', cards: 'about 3 min', quiz: 'about 4 min' };
  const doNow = () => {
    const n = M.nextStep(), left = M.resume();
    if (S.ch2 === 'none') return `<p class="sc-note">${CH.size} with audio. Then it works without internet.</p>${mainBtn(`${icon('download')} Download`, 'data-act="download"', 'glow')}`;
    if (S.ch2 === 'loading') return `<div class="bar"><i style="width:${S.ch2Pct}%"></i></div>${mainBtn('Downloading…', 'disabled', 'glow')}`;
    if (S.ch2 === 'ready') return `<p class="sc-note">${icon('check', 18)} Ready. Works without internet.</p>${mainBtn('Start', 'data-act="startChapter"', 'glow')}`;
    const name = left ? { cards: 'Flashcards', quiz: 'Quiz' }[left] : n && n.name;
    return `${steps()}${S.update ? '<p class="sc-note">Your teacher updated this chapter: “I made paragraph 3 simpler.”</p>' : ''}${mainBtn(name ? `<span>Continue: ${name}<small>${minutes[left || n.id]}</small></span>${icon('arrow')}` : `Practise again ${icon('arrow')}`, `data-go="${left || (n ? n.go : 'cards')}"`, 'glow wide')}`;
  };
  const homeHero = () => {
    const l = M.chapterLook(S.chapter), open = S.ch2 === 'started' ? 'data-go="learn"' : S.ch2 === 'ready' ? 'data-act="startChapter"' : '';
    return scene({ ...l, cls: 'hero home', sky: '<h1>Good afternoon, Kabir</h1><p>Friday, 4 December</p>',
      sea: `<div class="row"><button class="sc-title grow" ${open || 'disabled'}><small>${l.at.sub.name} · Chapter ${l.at.ch.n}</small><b>${CH.content.title.target}</b></button>${S.ch2 === 'none' || S.ch2 === 'loading' ? '' : more('cardmenu')}</div>${doNow()}` });
  };
  const todo = () => {
    const reply = S.threads.find(t => t.unread);
    const row = (art, title, sub, attrs, extra = '') => `<button class="item" ${attrs}>${art}<span class="grow"><b>${title}</b><small class="two">${sub}</small></span>${extra || chev}</button>`;
    const mini = id => { const l = M.chapterLook(id); return `<span class="thumb" style="${look(l.look)}" data-share="ch-${id}">${draw(l.art)}</span>`; };
    return [
      S.pub === 'new' ? row(mini('magnets'), M.titleOf('magnets'), 'New chapter from Priya Menon', 'data-act="chapter" data-arg="magnets"', newTag) : '',
      reply ? row('<span class="avatar">PM</span>', 'Priya Menon replied', esc(reply.reply), 'data-act="openReply"') : '',
      row(`<span class="tile-ic" style="--t:var(--a3)">${icon('flashcards')}</span>`, 'Practise 10 questions', 'About 3 minutes', 'data-go="review"')
    ].filter(Boolean);
  };
  const week = () => {
    const days = [3, 0, 5, 8, 0, 0, 0], today = 4;
    return `<button class="week" data-tab="progress" aria-label="You studied on 3 days this week. Open Progress">${days.map((d, i) => `<span class="${d ? 'on' : ''} ${i === today ? 'today' : ''} ${i > today ? 'later' : ''}"><i>${d ? icon('check', 18) : ''}</i>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][i]}</span>`).join('')}</button>`;
  };
  // A subject's card: its colour, its drawing, and how far the student is.
  const subjectCard = (c, s, cls = '') => {
    const all = chaptersOf(s), n = readyCount(all), done = doneCount(all);
    return `<button class="subject ${cls} ${n ? '' : 'waiting'}" data-go="subject:${c.id}.${s.id}" data-grow style="${look(s.id)}">
      <span class="sub-art" data-share="sub-${s.id}">${draw(LOOK[s.id].art)}</span>${hasNew(s) ? newTag : ''}
      <span class="sub-words"><b>${s.name}</b><small>${n ? `${done} of ${n} chapters done` : 'No chapters yet'}</small>${n ? `<span class="bar"><i style="width:${done / n * 100}%"></i></span>` : ''}</span></button>`;
  };

  screens.home = () => {
    M.useChapter(S.recent);
    const bell = btnIcon('bell', 'Teacher replies', 'data-act="openReply"', M.unread() ? `<span class="dotn">${M.unread()}</span>` : '');
    const head = over(`<span class="brand">${window.BRAND} eLearn</span>`, { back: false, always: true, actions: bell });
    if (S.loading) return head + `<div class="scroll" aria-label="Loading"><div class="skel scene-skel scene"></div><div class="page stack"><div class="skel" style="height:220px"></div><div class="skel" style="height:150px"></div></div></div>` + homeNav('home');
    if (S.noClasses) return head + `<div class="scroll" data-key="home">${scene({ look: 'app', art: 'book', cls: 'hero home', sky: '<h1>Welcome to eLearn</h1>', sea: `<div class="sc-title"><b>You are not in a class yet</b></div><p class="sc-note">Ask your teacher for the class code.</p>${mainBtn('Enter class code', 'data-sheet="join"', 'glow')}` })}</div>` + homeNav('home');
    const list = todo();
    const all = CLASSES.flatMap(c => c.subjects.map(s => [c, s])).sort((a, b) => !!readyCount(chaptersOf(b[1])) - !!readyCount(chaptersOf(a[1])));
    return head + `<div class="scroll" data-key="home">${homeHero()}<div class="page stack">
      <div class="head"><h2>Today</h2><span>${list.length} thing${list.length === 1 ? '' : 's'} to do</span></div>
      <div class="list">${list.join('')}</div>
      <div class="head"><h2>Subjects</h2><button class="link" data-tab="subjects">See all</button></div>
      <div class="rail">${all.map(([c, s]) => subjectCard(c, s)).join('')}</div>
      <div class="head"><h2>This week</h2></div>
      ${week()}
    </div></div>` + homeNav('home');
  };

  // ---------- Subjects: every subject of a class on one page ----------
  screens.subjects = id => {
    const c = M.classBy(id || S.classId), subs = [...c.subjects].sort((a, b) => !!readyCount(chaptersOf(b)) - !!readyCount(chaptersOf(a)));
    return `<div class="top big"><h1>Subjects</h1><button class="chip" data-sheet="join">${icon('plus', 20)} Join a class</button></div><div class="scroll stack" data-key="subjects-${c.id}">
      ${CLASSES.length > 1 ? M.seg(CLASSES.map(x => [x.id, x.name]), c.id, 'pickClass') : ''}
      <div class="subjects">${subs.map((s, i) => subjectCard(c, s, i === 0 && subs.length % 2 ? 'full' : '')).join('')}</div>
      <p class="muted small">${c.note}: ${c.teacher}</p>
    </div>` + homeNav('subjects');
  };
  screens.class = id => { S.classId = id || S.classId; return screens.subjects(id); };

  // ---------- one subject: its chapters. Textbooks are a switch at the top, not another page ----------
  screens.subject = ref => {
    const { cls, sub } = M.subjectBy(ref);
    const b = sub.books.find(x => x.id === (S.book || {})[sub.id]) || sub.books[0];
    return subjectPage(cls, sub, b);
  };
  screens.book = id => { const { cls, sub, book } = M.bookBy(id); return subjectPage(cls, sub, book); };
  const subjectPage = (cls, sub, b) => {
    const open = b.chapters.filter(c => c.done || openable(c)), closed = b.chapters.filter(c => !c.done && !openable(c));
    const past = open.filter(c => c.done || chapterState(c).done === 4), now = open.filter(c => !past.includes(c));
    const pastRow = ch => `<button class="item" ${ch.id ? `data-act="chapter" data-arg="${ch.id}"` : 'data-act="noChapter" data-arg="done"'}><span class="thumb" style="${look(sub.id)}" ${ch.id ? `data-share="ch-${ch.id}"` : ''}>${draw(artOf(ch, sub))}</span><span class="grow"><b>${ch.title}</b><small>Chapter ${ch.n}</small></span><span class="mark ok">${icon('check', 18)}</span></button>`;
    const row = ch => {
      const st = chapterState(ch), live = openable(ch) && st.done !== 4, act = openable(ch) ? `data-act="chapter" data-arg="${ch.id}"` : `data-act="noChapter" data-arg="${st.kind}"`;
      const end = { done: `<span class="end ok">${icon('check', 24)}</span>`, download: `<span class="end">${icon('download', 24)}</span>`, open: `<span class="end">${icon('chevron-right', 24)}</span>` }[st.kind];
      return `<button class="chapter ${live ? 'live' : ''}" ${act} data-grow style="${look(sub.id)}"><span class="thumb" ${ch.id ? `data-share="ch-${ch.id}"` : ''}>${draw(artOf(ch, sub))}</span>
        <span class="grow"><small class="nr">Chapter ${ch.n} ${st.isNew ? newTag : ''}</small><b>${ch.title}</b><small class="st">${st.text}</small>${st.done ? `<span class="bar"><i style="width:${st.done * 25}%"></i></span>` : ''}</span>${end}</button>`;
    };
    const later = closed.length ? `<div class="list"><button class="item" data-act="showLater" aria-expanded="${!!S.showLater}"><span class="tile-ic quiet">${icon('lock')}</span><span class="grow"><b>${closed.length} more chapters</b><small>They open when ${sub.teacher} adds them</small></span><span class="turn ${S.showLater ? 'on' : ''}">${icon('down')}</span></button>
        ${S.showLater ? closed.map(ch => `<button class="item waiting" data-act="noChapter" data-arg="locked"><span class="num">${ch.n}</span><span class="grow">${ch.title}</span></button>`).join('') : ''}</div>` : '';
    return over(sub.name, { actions: btnIcon('ask', `Message ${sub.teacher}`, 'data-go="teacher"') }) + `<div class="scroll" data-key="subject-${cls.id}-${sub.id}-${b.id}">
      ${scene({ look: sub.id, art: LOOK[sub.id].art, share: 'sub-' + sub.id, cls: 'hero', sky: `<h1>${sub.name}</h1><p>${cls.name}<br>${sub.teacher}</p>` })}
      <div class="page stack" style="${look(sub.id)}">
        ${sub.books.length > 1 ? M.seg(sub.books.map(x => [`${sub.id}.${x.id}`, x.title]), `${sub.id}.${b.id}`, 'pickBook') : `<p class="muted small">${b.title} · ${b.sub}</p>`}
        ${b.chapters.length ? `${now.length ? `<div class="head"><h2>Study now</h2></div>${now.map(row).join('')}` : ''}${past.length ? `<div class="head"><h2>Finished</h2><span>${past.length} of ${open.length} chapters</span></div><div class="list">${past.map(pastRow).join('')}</div>` : ''}${later}`
        : `<div class="empty"><span class="art draw">${draw('notes')}</span><p class="big">No chapters yet</p><p class="muted">When ${sub.teacher} adds one, it appears here and on Home.</p><button class="btn tonal small-btn" data-go="teacher">${icon('ask', 20)} Message ${sub.teacher}</button></div>`}
      </div></div>` + homeNav('subjects');
  };
  Object.assign(acts, {
    pickClass(id) { S.classId = id; M.go('subjects', true); },
    pickBook(ref) { const [s, b] = ref.split('.'); (S.book = S.book || {})[s] = b; M.go('subject:' + CLASSES.find(c => c.subjects.some(x => x.id === s)).id + '.' + s, true); },
    showLater() { S.showLater = !S.showLater; M.render(); }
  });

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
