// Plan sections 6.1 to 6.7: chapter card, Learn, Read, audio, Words, Summary, Listen mode.
(function () {
  const M = window.M;
  const { CH, S, icon, rich, plain, esc, paras, paraText, sentences, term, item, toggle, seg, top, more, btnIcon, tabs, homeNav, mainBtn, fromChapter, screens, sheets, acts } = M;

  const { lang, langName, enName } = M;
  const title2 = () => CH.content.title.target;
  const subtitle = hindi => S.lang === 'en' ? '<div class="small muted">English · हिन्दी</div>' : `<div ${lang} class="small muted">${hindi}</div>`;

  // ---------- which step is next ----------
  const STEPS = [
    { id: 'read', name: 'Read', card: 'Read', sub: () => S.step.read ? '5 of 5 parts' : '0 of 5 parts', next: 'Read · 5 parts · about 2 min', go: 'read' },
    { id: 'map', name: 'Mind map', card: 'Map', sub: () => S.step.map ? 'Seen' : 'See how the ideas connect', next: 'Mind map · 4 branches · about 2 min', go: 'map' },
    { id: 'cards', name: 'Flashcards', card: 'Cards', sub: () => `${knownCards()} of ${CH.study.flashcards.length} known`, next: 'Flashcards · 8 cards · about 3 min', go: 'cards' },
    { id: 'quiz', name: 'Quiz', card: 'Quiz', sub: () => S.step.quiz ? `${Object.values(S.quiz.first).filter(Boolean).length} of 6 right first time` : '6 questions', next: 'Quiz · 6 questions · about 4 min', go: 'quiz' }
  ];
  const knownCards = () => Object.values(S.cards.res).filter(r => r === 'know').length;
  const nextStep = () => STEPS.find(s => !S.step[s.id]);
  M.nextStep = nextStep;
  M.STEPS = STEPS;

  // ---------- 6.1 Home and the chapter card ----------
  const chapterCard = () => {
    const n = nextStep();
    const started = S.ch2 === 'started';
    const dots = `<div class="path-mini">${STEPS.map(s => `<span class="${S.step[s.id] ? 'done' : started && n && n.id === s.id ? 'now' : ''}">${S.step[s.id] ? '✓ ' : ''}${s.card}</span>`).join('')}</div>`;
    let action;
    if (S.ch2 === 'none') action = `<p class="small muted" style="margin:10px 0">161 KB with audio</p>${mainBtn(`${icon('download')} Download`, 'data-act="download"', 'tonal')}`;
    else if (S.ch2 === 'loading') action = `<div class="bar blue" style="margin:14px 0 8px"><i style="width:${S.ch2Pct}%"></i></div>${mainBtn('Downloading…', 'disabled', 'tonal')}`;
    else if (S.ch2 === 'ready') action = `<p class="small" style="margin:10px 0;color:var(--ok);font-weight:700">✓ Ready. Works without internet.</p>${mainBtn('Start', 'data-act="startChapter"')}`;
    else action = `${dots}${mainBtn(n ? `Continue: ${n.name}` : 'Practise again', `data-go="${n ? n.go : 'cards'}"`)}`;
    return `<article class="card">
      <div class="row"><div class="grow"><b>Food from sunlight</b>${subtitle(title2())}</div>
        ${S.ch2 === 'none' || S.ch2 === 'loading' ? '' : more('cardmenu')}</div>
      ${S.update ? `<p class="tag info" style="margin-top:8px">Your teacher updated this chapter</p><p class="small muted">“I made paragraph 3 simpler.”</p>` : ''}
      ${action}
    </article>`;
  };

  screens.home = () => {
    const bell = `<button class="iconbtn" data-act="openReply" aria-label="Teacher replies">${icon('bell')}${M.unread() ? `<span class="dotn">${M.unread()}</span>` : ''}</button>`;
    const head = `<div class="top solo"><div class="brand">${window.BRAND} eLearn <em>AI</em></div>${bell}</div>`;
    if (S.loading) return head + `<div class="scroll stack" aria-label="Loading"><div class="skel" style="height:66px"></div><div class="skel" style="height:76px"></div><div class="skel" style="height:190px"></div><div class="skel" style="height:190px"></div></div>` + homeNav('home');
    const cls = `<div class="class-line"><span class="tile-ic">${icon('dna', 28)}</span><div class="grow"><b class="big">Class 10 Biology – A</b><div class="small muted">Priya Menon</div></div></div>`;
    if (S.noChapters) return head + `<div class="scroll stack">${cls}<div class="empty"><span class="art">${icon('chapter', 44)}</span><p class="big">No chapter yet</p><p class="muted">Your teacher has not shared a chapter. You will see it here.</p>${mainBtn('Check again', 'data-act="checkAgain"')}</div></div>` + homeNav('home');
    return head + `<div class="scroll stack" data-key="home">
      ${cls}
      <button class="practice-line" data-go="review"><span class="tile-ic" style="--t:var(--a3)">${icon('flashcards')}</span><span class="grow"><b>Practise 10 questions</b><br><span class="small muted">about 3 min</span></span>${icon('chevron-right')}</button>
      ${M.unread() ? `<button class="practice-line" data-act="openReply" style="background:var(--surface)"><span class="tile-ic" style="--t:var(--a5)">${icon('ask')}</span><span class="grow"><b>Your teacher replied</b><br><span class="small muted" ${lang}>${esc(S.threads.find(t => t.unread).q)}</span></span>${icon('chevron-right')}</button>` : ''}
      <div class="eyebrow">Chapters</div>
      ${chapterCard()}
      <article class="card">
        <div class="row"><div class="grow"><b>How plants make food</b>${subtitle('पौधे भोजन कैसे बनाते हैं')}</div>${more('cardmenu')}</div>
        <div class="path-mini">${STEPS.map(s => `<span class="done">✓ ${s.card}</span>`).join('')}</div>
        ${mainBtn('Practise again', 'data-act="otherChapter"', 'line')}
      </article>
      <button class="dashed" data-act="importFile">${icon('folder')} Add a chapter from a file</button>
    </div>` + homeNav('home');
  };
  sheets.cardmenu = () => ['This chapter', `<div class="list">
    ${item('ladder', 'Chapter language', langName(), 'data-sheet="language"', 3)}
    ${item('download', S.audio2 ? 'Audio is on this phone' : 'Download audio', S.audio2 ? '161 KB' : '161 KB, then works offline', 'data-act="getAudio"', 5)}
    ${item('share', 'Share chapter', 'Send it to a friend', 'data-act="share"', 2)}
    ${item('trash', 'Delete from this phone', 'Your progress is kept', 'data-sheet="delete"', 6)}
  </div>`];
  sheets.delete = () => ['Delete this chapter?', `<p>The chapter leaves this phone. Your progress and questions are kept, and you can download it again.</p>
    ${mainBtn('Delete', 'data-act="deleteChapter"')}${mainBtn('Keep it', 'data-back', 'line')}`];

  Object.assign(acts, {
    download() {
      S.ch2 = 'loading'; S.ch2Pct = 8;
      const t = setInterval(() => {
        S.ch2Pct += 23;
        if (S.ch2Pct >= 100) { clearInterval(t); S.ch2 = 'ready'; S.audio2 = true; }
        M.render();
      }, 320);
    },
    startChapter() { S.ch2 = 'started'; S.tipsSeen = false; S.tip = 0; M.go('learn'); },
    checkAgain() { S.noChapters = false; M.toast('1 new chapter'); },
    otherChapter() { M.toast('This mockup opens one full chapter: Food from sunlight'); },
    importFile() { M.toast('Opens the phone’s file picker'); },
    getAudio() { S.audio2 = true; M.back(); M.toast('Audio is ready for offline listening'); },
    share() { M.back(); M.toast('Opens Android’s share sheet'); },
    deleteChapter() { M.back(); S.ch2 = 'none'; S.audio2 = false; M.audio.stop(); M.toast('Chapter deleted'); },
    openReply() {
      const t = S.threads.find(x => x.unread) || S.threads.find(x => x.reply);
      if (t) M.go('thread:' + t.id); else M.go('ask:teacher');
    }
  });

  // ---------- 6.2 Learn ----------
  screens.learn = () => {
    const n = nextStep();
    const stopped = S.cards.queue && S.cards.at > 0 && S.cards.at < S.cards.queue.length;
    const rows = STEPS.map(s => `<button class="step ${S.step[s.id] ? 'done' : n && n.id === s.id ? 'now' : ''}" data-go="${s.go}">
        <span class="dot">${icon(S.step[s.id] ? 'check' : { read: 'chapter', map: 'mindmap', cards: 'flashcards', quiz: 'quiz' }[s.id])}</span>
        <span class="box grow"><b>${s.name}</b><br><span class="small muted">${s.id === 'cards' && stopped ? `You stopped at card ${S.cards.at + 1}. Continue?` : s.sub()}</span></span></button>`).join('');
    const tile = (ic, t, s, attrs, tone) => `<button class="tile" ${attrs}><span class="tile-ic" style="--t:var(--a${tone})">${icon(ic)}</span><span><b>${t}</b><small>${s}</small></span></button>`;
    return top('Food from sunlight', { actions: more('learnmenu') }) + `<div class="scroll stack" data-key="learn">
      <div class="hero"><div class="eyebrow">${n ? 'Next' : 'All steps done'}</div><div class="big">${n ? n.next : 'Well done. Keep it fresh.'}</div>
        ${mainBtn(n ? (n.id === 'cards' && stopped ? 'Continue' : 'Start') : 'Daily practice', `data-go="${n ? n.go : 'review'}"`)}</div>
      <div><div class="eyebrow">Your path</div>${rows}</div>
      <div class="eyebrow">More ways to learn</div>
      <div class="grid2">
        ${tile('listen', 'Listen mode', 'No reading needed', 'data-go="listen"', 5)}
        ${tile('terms', `Words · ${CH.glossary.terms.length}`, `${S.words.length} saved`, 'data-go="words"', 4)}
        ${tile('summary', 'Summary', 'about 1 min', 'data-go="summary"', 1)}
        ${tile('ladder', 'Language', langName(), 'data-sheet="language"', 3)}
        ${S.lang === 'en' ? '' : `<button class="tile" data-sheet="english" style="grid-column:1/-1"><span class="tile-ic" style="--t:var(--a2)">${icon('terms')}</span><span><b>English help</b><small>${S.ladder ? `Level ${S.ladder}` : 'Off'}</small></span></button>`}
      </div>
      <div class="list">
        <button class="item" data-act="soon" aria-expanded="${S.soonOpen}"><span class="grow"><b>Coming later (samples)</b><small>Made-up examples, not your lessons</small></span><span>${S.soonOpen ? '▾' : '▸'}</span></button>
        ${S.soonOpen ? item('listen', 'Audio dialogue', 'Sample', 'data-go="sample:dialogue"', 5) + item('mindmap', 'Subject atlas', 'Sample', 'data-go="sample:atlas"', 4) + item('terms', 'Glossary Commons', 'Sample', 'data-go="sample:commons"', 2) : ''}
      </div>
    </div>` + tabs('learn') + (S.tipsSeen ? '' : tips());
  };
  const tips = () => {
    const T = [['Follow your path', 'Read, look at the mind map, practise cards, then take the quiz. You can open any step at any time.'],
      ['Tap a word or a sentence', 'A dotted word shows its meaning. A sentence lets you listen, ask or report.'],
      ['Ask when you are stuck', 'The tutor answers from your chapter. You can also send a question to your teacher.']];
    return `<div class="scrim"><div class="sheet" role="dialog" aria-label="How this works"><div class="grab"></div><header><h2>${T[S.tip][0]}</h2></header><div class="in"><p>${T[S.tip][1]}</p><p class="small muted">${S.tip + 1} of 3</p>${mainBtn(S.tip < 2 ? 'Next' : 'Got it', 'data-act="tipNext"')}<button class="link" data-act="tipSkip">Skip</button></div></div></div>`;
  };
  sheets.learnmenu = () => ['Chapter', `<div class="list">${item('help', 'How this works', 'Three short tips', 'data-act="showTips"', 1)}${item('info', 'About this chapter', '', 'data-sheet="about"', 4)}</div>`];
  sheets.about = () => ['About this chapter', `<div class="list">
    <div class="item"><span class="grow"><b>Made by your teacher</b><small>Checked by your teacher ✓</small></span></div>
    <div class="item"><span class="grow"><b>Updated today</b><small>Version 1</small></span></div>
    <div class="item"><span class="grow"><b>You may share it</b><small>Teacher-authored licence</small></span></div></div>`];
  Object.assign(acts, {
    soon() { S.soonOpen = !S.soonOpen; M.render(); },
    showTips() { S.tipsSeen = false; S.tip = 0; M.back(); },
    tipNext() { if (S.tip < 2) S.tip++; else S.tipsSeen = true; M.render(); },
    tipSkip() { S.tipsSeen = true; M.render(); }
  });

  screens.sample = kind => {
    const body = {
      dialogue: ['Audio dialogue', ['Teacher: Today we meet a made-up chapter about rivers.', 'Student: Why do rivers curve?', 'Teacher: Fast water wears away the outside of a bend.']],
      atlas: ['Subject atlas', ['How rivers shape land — bridge: water carries material', 'Why seasons change — bridge: sunlight and angle']],
      commons: ['Glossary Commons', ['delta — land made where a river drops sand near the sea', 'erosion — slow wearing away of soil or rock']]
    }[kind || 'dialogue'];
    return top(body[0]) + `<div class="scroll stack"><p class="hintbox">This is a made-up sample. It is not part of your lessons.</p>${body[1].map(x => `<div class="card">${x}</div>`).join('')}</div>`;
  };

  // ---------- 6.3 Read ----------
  const EXTRA_AFTER = 'p004';
  const sentenceText = (s, level) => {
    if (level === 'source') {
      let h = esc(s.source);
      if (S.ladder === 3) CH.glossary.terms.forEach(t => { h = h.replace(new RegExp(`(${t.en})`, 'i'), `<button class="word" data-sheet="word:${t.id}">$1</button> (<span ${lang}>${t.localized}</span>)`); });
      return h;
    }
    let h = rich(s[level]);
    if (S.lang !== 'en' && (S.ladder === 1 || S.ladder === 2)) {
      h = h.replace(/data-sheet="word:([a-z0-9-]+)">([^<]*)<\/button>/g, (_, id, w) => S.ladder === 1
        ? `data-sheet="word:${id}">${w}</button> (<span lang="en">${term(id).en}</span>)`
        : `data-sheet="word:${id}"><span lang="en">${term(id).en}</span></button> (${w})`);
    }
    return h;
  };
  const markChanged = (a, b) => {
    const has = new Set(plain(a).split(/\s+/));
    return plain(b).split(/\s+/).map(w => has.has(w) ? esc(w) : `<span class="changed">${esc(w)}</span>`).join(' ');
  };
  const shownLevel = () => S.lang !== 'en' && S.ladder === 3 ? 'source' : S.level;

  screens.read = () => {
    const level = shownLevel();
    const lv = level === 'source' ? 'lang="en"' : String(lang);
    let idx = -1;
    const body = paras().map((p, pi) => {
      const heading = p.kind === 'heading';
      let inner;
      if (S.compare) {
        const other = level === 'simple' ? 'standard' : 'simple';
        inner = p.sentences.map(s => { idx++; return `<div class="pairv"><div class="eyebrow">${label(level)}</div><span class="sent ${S.sel === s.id ? 'sel' : ''}" data-act="sel" data-arg="${s.id}" ${lv}>${sentenceText(s, level)}</span><div class="eyebrow" style="margin-top:6px">${label(other)}</div><span ${lang}>${markChanged(level === 'source' ? s.standard : s[level], s[other])}</span></div>`; }).join('');
      } else {
        inner = p.sentences.map(s => { idx++; return `<span class="sent ${S.sel === s.id ? 'sel' : ''} ${S.player.i === idx ? 'playing' : ''}" data-act="sel" data-arg="${s.id}" ${lv}>${sentenceText(s, level)}</span>`; }).join(' ');
      }
      const eq = p.id === EXTRA_AFTER ? `<div class="eq"><div class="eyebrow">Equation (sample of the design)</div><div class="f">6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂</div><button class="link" data-sheet="steps">Step by step</button></div>` : '';
      return `<div class="para ${S.focus && S.focusAt === pi ? 'focus' : ''} ${S.flashPara === p.id ? 'flash' : ''}" id="${p.id}" data-pi="${pi}">${heading ? `<h3>${inner}</h3>` : inner}</div>${eq}`;
    }).join('');

    const playing = S.player.playing;
    const actions = btnIcon('Aa', 'Reading options', 'data-sheet="aa"') + btnIcon(playing ? 'focus' : 'play', playing ? 'Pause' : 'Listen to the chapter', 'data-act="listenAll"') + more('readmenu');
    const chrome = `<div class="chrome">
      <div class="top">${btnIcon('back', 'Back', 'data-back')}<h1>Food from sunlight <span style="color:var(--ok)" title="Checked by your teacher">✓</span></h1>${actions.replace(icon('focus'), '<span style="font-weight:700;font-size:18px">❚❚</span>')}</div>
      <div class="levelbar"><div class="row" style="gap:8px"><button class="chip" data-sheet="language" aria-label="Chapter language: ${langName()}">${icon('ladder', 18)} ${langName()} ▾</button><div class="grow">${seg([['standard', 'Standard'], ['simple', 'Simple']], S.level, 'level')}</div></div>
        <div class="progressline"><div class="bar blue"><i style="width:${S.step.read ? 100 : 60}%"></i></div>${S.step.read ? '5' : '3'} of 5</div></div>
    </div>`;
    const sel = S.sel && sentences().find(s => s.id === S.sel);
    const bar = sel ? `<div class="actionbar"><button data-act="listenSel">${icon('play')}Listen</button><button data-act="askSel">${icon('ask')}Ask</button><button data-sheet="report">${icon('help')}Report</button><button data-sheet="sentmore"><span style="font-size:22px;line-height:1">⋯</span>More</button></div>` : '';
    const end = `<div class="card tc stack" data-end><div class="big">You finished reading.</div><p class="muted">Remember it better with 8 quick cards.</p>${mainBtn('Start flashcards', 'data-go="cards"')}<button class="link" data-go="learn">Choose something else</button></div>`;
    const backTo = S.returnTo ? `<div class="mini" style="justify-content:center;border:0;background:none;box-shadow:none;margin:0 0 4px">${mainBtn(`${icon('back')} Back to ${S.returnTo}`, 'data-act="returnBack"', 'tonal')}</div>` : '';
    return chrome + `<div class="scroll read ${S.focus ? 'focusing' : ''}" data-key="read">
      <h2 class="read-title" ${lv}>${level === 'source' ? CH.content.title.source : title2()}</h2>
      ${body}${end}</div>` + backTo + (bar || mini()) + tabs('read');
  };
  const label = l => ({ source: 'English', standard: 'Standard', simple: 'Simple' }[l]);

  // ---------- 6.4 Audio ----------
  const mini = () => {
    if (S.player.i < 0) return '';
    if (!S.audio2) return `<div class="mini">${mainBtn(`${icon('download')} Download audio (161 KB)`, 'data-act="needAudio"', 'tonal')}</div>`;
    const s = sentences()[S.player.i];
    return `<div class="mini"><button class="playbtn" data-act="toggle" aria-label="${S.player.playing ? 'Pause' : 'Play'}">${S.player.playing ? '<b>❚❚</b>' : icon('play')}</button>
      <button class="txt" data-go="player" ${lang}>${esc(plain(s.standard))}</button>
      <button class="speed" data-act="speed" aria-label="Speed">${S.player.speed}×</button>${btnIcon('close', 'Close player', 'data-act="stop"')}</div>`;
  };
  M.mini = mini;
  screens.player = () => {
    const list = sentences();
    const i = Math.max(0, S.player.i);
    const s = list[i];
    return top('Now listening') + `<div class="scroll col" data-key="player">
      <div class="listen-line" ${lang}>${esc(plain(s.standard))}</div>
      <div class="bar blue"><i style="width:${(i + 1) / list.length * 100}%"></i></div><p class="small muted tc">${i + 1} of ${list.length}</p>
      <div class="bigctl"><button class="iconbtn" data-act="prev" aria-label="Previous sentence">⏮</button><button class="playbtn xl" data-act="toggle" aria-label="Play or pause">${S.player.playing ? '<b style="font-size:26px">❚❚</b>' : icon('play', 36)}</button><button class="iconbtn" data-act="next" aria-label="Next sentence">⏭</button></div>
      <div class="list">
        ${toggle('Repeat sentence', 'Hear it again and again', S.player.repeat, 'repeat')}
        ${item('', 'Speed', '', 'data-act="speed"', 1, `<b>${S.player.speed}×</b>`)}
        ${item('', 'Sleep timer', '', 'data-act="sleep"', 1, `<b>${S.player.sleep}</b>`)}
        ${toggle('Follow text', 'Scroll with the voice', S.player.follow, 'follow')}
      </div></div>`;
  };
  Object.assign(acts, {
    sel(id) { S.sel = S.sel === id ? null : id; S.flashPara = null; S.focusAt = +document.querySelector(`[data-arg="${id}"]`).closest('.para').dataset.pi; M.render(); },
    level(v) { S.level = v; if (S.ladder === 3) S.ladder = 0; M.render(); },
    setLanguage(code) {
      const l = window.LANGS.find(x => x.code === code);
      const isNew = !S.langs.includes(code);
      M.setLang(code);
      M.chosen = code;
      M.back();
      M.toast(isNew ? `${l.name} downloaded. It works without internet.` : `Chapter is now in ${l.name}`);
    },
    listenAll() { if (!S.audio2) { S.player.i = 0; M.render(); return; } if (S.player.i < 0) M.audio.play(0); else M.audio.toggle(); },
    listenSel() { const i = sentences().findIndex(s => s.id === S.sel); S.sel = null; if (!S.audio2) { S.player.i = i; M.render(); } else M.audio.play(i); },
    needAudio() { S.audio2 = true; M.render(); M.toast('Audio is ready'); },
    askSel() { const s = sentences().find(x => x.id === S.sel); S.quoted = plain(s[S.level === 'source' ? 'standard' : S.level]); S.sel = null; M.go('ask'); },
    returnBack() { const to = { quiz: 'quiz', 'mind map': 'map', answer: 'ask', cards: 'cards', summary: 'summary' }[S.returnTo]; S.returnTo = null; S.flashPara = null; M.go(to); },
    toggle() { M.audio.toggle(); }, next() { M.audio.next(); }, prev() { M.audio.prev(); }, speed() { M.audio.speed(); },
    stop() { M.audio.stop(); M.render(); },
    repeat() { S.player.repeat = !S.player.repeat; M.render(); },
    follow() { S.player.follow = !S.player.follow; M.render(); },
    sleep() { const o = ['Off', '10 min', '20 min', '30 min']; S.player.sleep = o[(o.indexOf(S.player.sleep) + 1) % o.length]; M.render(); }
  });

  sheets.word = id => {
    const t = term(id);
    const saved = S.words.includes(id);
    return [t.localized, `${enName(t) ? `<p class="small muted" lang="en">${enName(t)}</p>` : ''}<p ${lang}>${t.definition}</p><div class="quote" ${lang}>${t.example}</div>
      <div class="row"><button class="btn tonal grow" data-act="sayWord">${icon('listen')} Listen</button><button class="btn grow" data-act="save" data-arg="${id}">${icon('star')} ${saved ? 'Saved ✓' : 'Save'}</button></div>
      <button class="link" data-act="uses" data-arg="${id}">See every place it is used</button>`];
  };
  sheets.source = pid => ['From the chapter', `<div class="quote" ${lang}>${paraText(pid)}</div>${mainBtn('Open in the chapter', `data-act="openPara" data-arg="${pid}"`, 'tonal')}`];
  sheets.report = () => ['What is the problem?', `<div class="list">${['This is confusing', 'Wrong word', 'Wrong audio', 'Something else'].map(r => item('', r, '', `data-act="report" data-arg="${r}"`)).join('')}</div>
    <p class="small muted">${S.share ? 'Your teacher sees which sentence, not your name.' : 'Sharing is off. Sending this will share only this one note.'}</p>`];
  sheets.sentmore = () => ['More', `<div class="list">${item('share', 'Share this sentence', 'Text and chapter name', 'data-act="share"', 2)}${item('copy', 'Copy text', '', 'data-act="copy"', 1)}</div>`];
  sheets.readmenu = () => ['Read', `<div class="list">${item('arrow', 'Go to the start', '', 'data-act="toStart"', 1)}${item('info', 'About this chapter', '', 'data-sheet="about"', 4)}</div>`];
  sheets.steps = () => ['Step by step', `<ol class="stack" ${lang} style="margin:0;padding-left:22px">${window.EXTRA[S.lang].steps.map(x => `<li>${x}</li>`).join('')}</ol>`];
  sheets.aa = () => ['Reading options', `
    <div><div class="eyebrow">Text size</div>${seg([[0, 'A-'], [1, 'A'], [2, 'A+'], [3, 'A++']], S.textSize, 'size')}</div>
    <div><div class="eyebrow">Line spacing</div>${seg([[0, 'Tight'], [1, 'Normal'], [2, 'Wide']], S.spacing, 'spacing')}</div>
    <div class="quote" ${lang} style="line-height:${[1.55, 1.95, 2.4][S.spacing]}">${window.EXTRA[S.lang].sample}</div>
    <div class="list">
      ${toggle('Focus reading', 'One paragraph bright, the rest dimmed', S.focus, 'focus')}
      ${toggle('Show two versions together', 'Changed words are marked', S.compare, 'compare')}
      ${item('', 'Chapter language', langName(), 'data-sheet="language"')}
      ${S.lang === 'en' ? '' : item('', 'English help', S.ladder ? `Level ${S.ladder}` : 'Off', 'data-sheet="english"')}
      ${toggle('High contrast', '', S.contrast, 'contrast')}
      ${toggle('Calm mode', 'No movement', S.calm, 'calm')}
    </div>`];
  sheets.language = () => ['Chapter language', `<p class="small muted">Changes the text, audio, words, cards, quiz, mind map and tutor. Buttons and menus stay as they are. Your progress is kept.</p>
    <div class="list">${window.LANGS.map(l => l.off
    ? `<div class="item" aria-disabled="true" style="opacity:.55"><span class="grow"><b>${l.native}</b><small>${l.name} · not added by your teacher yet</small></span></div>`
    : item('', l.native, `${l.name === l.native ? '' : `${l.name} · `}${S.langs.includes(l.code) ? 'On this phone' : `Download · ${l.size}`}`, `data-act="setLanguage" data-arg="${l.code}" aria-pressed="${S.lang === l.code}"`, 1, S.lang === l.code ? icon('check') : '<span></span>')).join('')}</div>`];
  sheets.english = () => ['English help', `<p class="small muted">Adds more English to the chapter, step by step.</p><div class="list">${[
    ['Off', 'Text as in the chapter'], ['Level 1', 'English term in brackets after each key word'], ['Level 2', 'English term first, local word in brackets'], ['Level 3', 'English sentences; key words show the local word']
  ].map(([t, d], i) => item('', t, d, `data-act="ladder" data-arg="${i}" aria-pressed="${S.ladder === i}"`, 1, S.ladder === i ? icon('check') : '<span></span>')).join('')}</div>`];
  Object.assign(acts, {
    sayWord() { M.toast('Says the word with the phone’s voice'); },
    save(id) { S.words = S.words.includes(id) ? S.words.filter(x => x !== id) : [...S.words, id]; M.render(); },
    uses(id) { const p = term(id).paragraphIds[0]; M.back(); setTimeout(() => acts.openPara(p), 60); },
    openPara(pid) {
      const from = M.route().name;
      const name = { quiz: 'quiz', map: 'mind map', ask: 'answer', thread: 'answer', cards: 'cards', summary: 'summary' }[from];
      if (name) S.returnTo = name;
      S.flashPara = pid;
      M.go('read', true);
      setTimeout(() => { const el = document.getElementById(pid); if (el) el.scrollIntoView({ block: 'center' }); }, 30);
    },
    report() { S.sel = null; M.back(); M.toast(S.share ? 'Sent to your teacher' : 'This one note was sent'); },
    copy() { S.sel = null; M.back(); M.toast('Text copied'); },
    toStart() { M.back(); setTimeout(() => { const s = document.querySelector('.scroll'); if (s) s.scrollTop = 0; }, 60); },
    size(v) { S.textSize = +v; M.render(); }, spacing(v) { S.spacing = +v; M.render(); },
    focus() { S.focus = !S.focus; M.render(); }, compare() { S.compare = !S.compare; M.render(); },
    contrast() { S.contrast = !S.contrast; M.render(); }, calm() { S.calm = !S.calm; M.render(); },
    ladder(v) { S.ladder = +v; M.back(); }
  });

  // ---------- 6.5 Words ----------
  const toPractise = ['chlorophyll', 'oxygen'];
  screens.words = () => {
    const list = CH.glossary.terms.filter(t => (S.wordFilter === 'all' || (S.wordFilter === 'saved' ? S.words : toPractise).includes(t.id))
      && (!S.wordSearch || (t.en + t.localized).toLowerCase().includes(S.wordSearch.toLowerCase())));
    return top('Words') + `<div class="scroll stack" data-key="words">
      <input class="input" data-input="search" placeholder="Search a word" aria-label="Search a word" value="${esc(S.wordSearch)}">
      ${seg([['all', 'All'], ['saved', 'Saved'], ['practise', 'To practise']], S.wordFilter, 'wordFilter')}
      ${list.length ? `<div class="list">${list.map(t => `<div class="row" style="border-bottom:1px solid var(--border)"><button class="item grow" data-sheet="word:${t.id}"><span class="grow"><b ${lang}>${t.localized}</b><small>${enName(t) || t.definition}</small></span></button>
        <button class="iconbtn" data-act="save" data-arg="${t.id}" aria-pressed="${S.words.includes(t.id)}" aria-label="Save ${t.en}" style="margin-right:8px;color:${S.words.includes(t.id) ? 'var(--a3)' : 'var(--text2)'}">${S.words.includes(t.id) ? '<span style="font-size:26px">★</span>' : icon('star', 26)}</button></div>`).join('')}</div>`
      : `<div class="empty"><span class="art">${icon('star', 40)}</span><p>No saved words yet. Tap the star beside a word.</p>${mainBtn('Show all words', 'data-act="wordFilter" data-arg="all"')}</div>`}
    </div><div class="foot">${mainBtn(`Practise my words (${S.words.length})`, `data-act="practiseWords" ${S.words.length ? '' : 'disabled'}`)}</div>`;
  };
  Object.assign(acts, {
    wordFilter(v) { S.wordFilter = v; M.render(); },
    practiseWords() { M.startCards(CH.study.flashcards.filter(c => S.words.includes(c.termId)).map(c => c.id)); }
  });

  // ---------- 6.6 Summary ----------
  screens.summary = () => {
    const steps = window.EXTRA[S.lang].worked;
    const table = CH.study.comparisonTables[0];
    return top('Chapter in one minute') + `<div class="scroll stack" data-key="summary">
      <div class="card stack"><button class="btn tonal" data-act="listenSummary">${icon('listen')} Listen</button>
        <p ${lang} style="line-height:1.95">${rich(CH.study.summary.text)}</p>${fromChapter('p002', 'From the chapter: 4 parts')}</div>
      <div class="card stack"><div class="eyebrow">Worked example (sample of the design)</div>
        ${steps.slice(0, S.example).map((s, i) => `<div class="row" style="align-items:flex-start"><span class="tag info">${i + 1}</span><p ${lang}>${s}</p></div>`).join('')}
        ${S.example < steps.length ? `<button class="btn line" data-act="example">Show next step</button>` : `<button class="link" data-act="exampleReset">Start again</button>`}</div>
      <div class="eyebrow" ${lang}>${table.title}</div>
      ${table.rows.map(r => `<div class="card"><div class="small muted" ${lang}>${table.columns[0]}</div><b ${lang}>${r[0]}</b><div class="small muted" ${lang} style="margin-top:8px">${table.columns[1]}</div><b ${lang}>${r[1]}</b></div>`).join('')}
    </div>`;
  };
  Object.assign(acts, {
    example() { S.example++; M.render(); }, exampleReset() { S.example = 1; M.render(); },
    listenSummary() { M.toast('Reads the summary aloud'); }
  });

  // ---------- 6.7 Listen mode ----------
  screens.listen = () => {
    const i = Math.max(0, S.player.i);
    const s = sentences()[i];
    let body;
    if (S.listenQuiz !== null) {
      const q = CH.study.quiz[S.listenQuiz];
      body = `<div class="listen-line" ${lang} style="font-size:1.2rem">${M.clean(q.stem)}<br>${q.options.map(o => `${o.id.toUpperCase()}. ${o.text}`).join('<br>')}</div>
        <div class="bigctl">${q.options.map(o => `<button class="iconbtn" data-act="voiceAnswer" data-arg="${o.id}"><b>${o.id.toUpperCase()}</b></button>`).join('')}</div>`;
    } else {
      body = `<div class="listen-line" ${lang}>${esc(plain(s.standard))}</div>
        <div class="bigctl"><button class="iconbtn" data-act="prev" aria-label="Back a sentence">⏮</button><button class="playbtn xl" data-act="toggle" aria-label="Play or pause">${S.player.playing ? '<b style="font-size:26px">❚❚</b>' : icon('play', 36)}</button><button class="iconbtn" data-act="next" aria-label="Next sentence">⏭</button></div>
        <p class="tc muted small">${i + 1} of ${sentences().length}</p>`;
    }
    return top('Listen mode') + `<div class="scroll col" data-key="listen">${body}</div><div class="foot">
      <div class="pair2"><button class="btn tonal" data-sheet="voiceask">${icon('voice')} Ask by voice</button><button class="btn tonal" data-act="voiceQuiz">${icon('quiz')} ${S.listenQuiz === null ? 'Quiz by voice' : 'Stop quiz'}</button></div></div>`;
  };
  const voiceQ = () => CH.qa.items.find(i => i.id === 'what-is-chlorophyll').questions[0];
  sheets.voiceask = () => ['Ask by voice', `<div class="tc stack"><span class="art" style="margin:0 auto">${icon('voice', 44)}</span><p class="big" ${lang}>“${voiceQ()}”</p>
    <p class="small muted">Your voice is turned into text by your phone’s speech service.</p>${mainBtn('Ask this', 'data-act="voiceSend"')}<button class="link" data-go="ask">Type instead</button></div>`];
  Object.assign(acts, {
    voiceSend() { M.back(); setTimeout(() => { const q = voiceQ(); M.go('ask'); acts.ask(q); }, 60); },
    voiceQuiz() { S.listenQuiz = S.listenQuiz === null ? 0 : null; M.render(); },
    voiceAnswer(o) {
      const q = CH.study.quiz[S.listenQuiz];
      const ok = o === q.correctOptionId;
      M.toast(ok ? '✓ Right' : '↻ Not yet. Listen again');
      if (ok) { S.listenQuiz = S.listenQuiz + 1 < CH.study.quiz.length ? S.listenQuiz + 1 : null; setTimeout(M.render, 900); }
    }
  });
})();
