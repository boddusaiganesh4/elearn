// Plan section 7: one practice screen shared by flashcards, quiz and daily review, then the mind map.
(function () {
  const M = window.M;
  const { CH, S, icon, esc, clean, term, item, toggle, seg, top, more, btnIcon, practiceTop, mainBtn, fromChapter, screens, sheets, acts } = M;
  const { lang, enName, prevBtn } = M;
  const navRow = (prev, main) => `<div class="navrow">${prev}${main}</div>`;
  const cardBy = id => CH.study.flashcards.find(c => c.id === id);
  const quizBy = id => CH.study.quiz.find(q => q.id === id);
  const frontOf = c => {
    const t = c.termId && term(c.termId);
    return t ? `<p class="cue">What does this mean?</p><p class="big" ${lang}>${t.localized}</p>${enName(t) ? `<p class="muted" lang="en">${enName(t)}</p>` : ''}` : `<p class="big" ${lang}>${c.front}</p>`;
  };

  // ---------- 7.2 Flashcards ----------
  M.startCards = ids => {
    S.cards = { queue: ids || CH.study.flashcards.map(c => c.id), at: 0, flipped: false, res: ids ? S.cards.res : {}, again: {}, hist: [] };
    S.cards.set = [...S.cards.queue];
    M.go('cards', M.route().name === 'cards');
  };
  const ensureCards = () => { if (!S.cards.queue) { S.cards.queue = CH.study.flashcards.map(c => c.id); S.cards.set = [...S.cards.queue]; } };

  screens.cards = () => {
    ensureCards();
    const K = S.cards;
    if (K.at >= K.queue.length) return cardsEnd();
    const c = cardBy(K.queue[K.at]);
    let foot;
    if (!K.flipped) foot = mainBtn('Show answer', 'data-act="flip"');
    else if (S.four) foot = `<div class="pair2">${[['Again', 'learn'], ['Hard', 'line'], ['Good', 'tonal'], ['Easy', 'good']].map(([t, cls]) => `<button class="btn ${cls}" data-act="rate" data-arg="${t === 'Again' ? 'learn' : 'know'}" style="padding:4px">${t}</button>`).join('')}</div>`;
    else foot = `<div class="pair2"><button class="btn learn" data-act="rate" data-arg="learn">${icon('again', 20)} Still learning</button><button class="btn good" data-act="rate" data-arg="know">${icon('check', 20)} I know it</button></div>`;
    return practiceTop(K.at, K.queue.length) + `<div class="scroll col" data-key="cards-${K.at}">
      <div class="flip deck left${Math.min(2, K.queue.length - K.at - 1)} ${K.flipped ? 'on' : ''}" data-act="flip" data-swipe="1" role="button" tabindex="0" aria-label="Turn the card">
        <div class="inner">
          <div class="face" aria-hidden="${K.flipped}">${c.page ? `<span class="tag">Book page ${c.page}</span>` : ''}${frontOf(c)}<p class="turnme">${icon('again', 18)} Tap to turn</p></div>
          <div class="face back" aria-hidden="${!K.flipped}"><p class="big" ${lang}>${c.back}</p>${fromChapter(c.paragraphIds[0], 'From the chapter')}</div>
        </div>
      </div>
      <div class="row" style="justify-content:space-between;min-height:48px;margin-top:6px">
        <span class="small muted">${K.flipped ? 'Swipe left or right, or use the buttons' : ''}</span>
        </div>
    </div><div class="foot">${navRow(K.hist.length ? prevBtn('undo', 'Previous card') : '', foot)}</div>`;
  };
  const cardsEnd = () => {
    const K = S.cards;
    const weak = K.set.filter(id => K.res[id] !== 'know');
    const known = K.set.length - weak.length;
    return practiceTop(1, 1, 'Done') + `<div class="scroll stack" data-key="cards-end">
      <div class="score">${M.ring(known / K.set.length, { size: 172, w: 14, text: `<i data-count="${known}">${known}</i><small>of ${K.set.length}</small>` })}<p class="big">${weak.length ? 'Good work' : 'Every card known'}</p>
        <p class="muted">${weak.length ? `You know ${known} cards. ${weak.length === 1 ? 'One needs' : `${weak.length} need`} another look.` : 'Take the quiz while it is fresh.'}</p></div>
      ${weak.length ? `<div class="list">${weak.map(id => `<div class="item"><span class="grow"><b ${lang}>${cardBy(id).front}</b></span><span class="mark warn">${icon('again', 18)}</span></div>`).join('')}</div>` : ''}
      <p class="small muted tc">They will come back in your daily practice tomorrow.</p>
    </div><div class="foot">${weak.length ? mainBtn(`Practise these ${weak.length}`, 'data-act="practiseWeak"') : mainBtn('Next: Quiz', 'data-go="quiz"')}
      <button class="link" data-go="learn">Back to the chapter path</button></div>`;
  };
  Object.assign(acts, {
    flip() { S.cards.flipped = !S.cards.flipped; const f = document.querySelector('.flip'); if (f) f.classList.toggle('on'); setTimeout(M.render, 240); },
    rate(r) {
      const K = S.cards;
      const id = K.queue[K.at];
      K.hist.push({ at: K.at, id, prev: K.res[id], added: false });
      K.res[id] = r;
      // A card that is still being learned comes back once at the end of the same session.
      if (r === 'learn' && !K.again[id]) { K.again[id] = 1; K.queue.push(id); K.hist[K.hist.length - 1].added = true; }
      K.at++;
      K.flipped = false;
      S.last = 'cards';
      if (K.at >= K.queue.length) S.step.cards = true;
      if (navigator.vibrate) navigator.vibrate(15);
      M.render();
    },
    undo() {
      const K = S.cards;
      const h = K.hist.pop();
      if (!h) return;
      if (h.added) { K.queue.pop(); delete K.again[h.id]; }
      if (h.prev) K.res[h.id] = h.prev; else delete K.res[h.id];
      K.at = h.at;
      K.flipped = true;
      M.render();
    },
    practiseWeak() { M.startCards(S.cards.set.filter(id => S.cards.res[id] !== 'know')); }
  });

  // ---------- 7.3 Quiz ----------
  const newQuiz = ids => ({ queue: ids || CH.study.quiz.map(q => q.id), at: 0, pick: null, tries: 0, state: 'answer', hint: false, first: ids ? S.quiz.first : {}, picked: {}, view: null, redo: null });
  M.newQuiz = newQuiz;
  const easierThan = q => CH.study.quiz.find(o => o.id !== q.id && o.difficulty === 'easy' && o.paragraphIds.some(p => q.paragraphIds.includes(p)));

  const options = (q, st, act) => q.options.map(o => {
    let cls = '';
    let mark = o.id.toUpperCase();
    if (st.state === 'right' || st.state === 'reveal') {
      if (o.id === q.correctOptionId) { cls = 'right'; mark = icon('check', 20); }
      else if (o.id === st.pick) { cls = 'wrong'; mark = icon('again', 20); }
    } else if (st.state === 'wrong' && o.id === st.pick) { cls = 'wrong'; mark = icon('again', 20); }
    return `<button class="opt ${cls}" data-act="${act}" data-arg="${o.id}" aria-pressed="${st.state === 'answer' && st.pick === o.id}" ${st.state !== 'answer' ? 'data-locked' : ''}><i>${mark}</i><span ${lang}>${o.text}</span></button>`;
  }).join('');

  screens.quiz = () => {
    if (!S.quiz.queue) S.quiz = newQuiz();
    const Q = S.quiz;
    if (Q.view !== null) return earlier();
    if (Q.at >= Q.queue.length) return quizEnd();
    const prev = Q.at ? prevBtn('prevQ', 'Previous question') : '';
    const q = quizBy(Q.queue[Q.at]);
    const picked = q.options.find(o => o.id === Q.pick);
    const links = `<div class="row wrap">${fromChapter(q.paragraphIds[0])}<button class="link" data-act="askTutor" data-arg="${q.id}">${icon('ask', 18)} Ask tutor</button></div>`;
    let bottom;
    if (Q.state === 'answer') bottom = `<div class="foot">${navRow(prev, mainBtn('Check', `data-act="check" ${Q.pick ? '' : 'disabled'}`))}</div>`;
    else if (Q.state === 'wrong') bottom = `<div class="result look" role="status"><h3><i>${icon('again')}</i>Not yet. Look again</h3><p ${lang}>${clean(picked.ifChosen || '')}</p>${links}${navRow(prev, mainBtn('Try again', 'data-act="retry"'))}</div>`;
    else {
      const right = Q.state === 'right';
      const easier = !right && easierThan(q);
      bottom = `<div class="result ${right ? 'good' : 'look'}" role="status"><h3><i>${icon(right ? 'check' : 'again')}</i>${right ? 'Right' : 'Here is the answer'}</h3><p ${lang}>${clean(q.explanation)}</p>${links}
        ${navRow(prev, mainBtn(Q.at === Q.queue.length - 1 ? 'See how you did' : 'Next question', 'data-act="nextQ"'))}${easier ? `<button class="link" data-act="easier" data-arg="${easier.id}">Try an easier one</button>` : ''}</div>`;
    }
    return practiceTop(Q.at, Q.queue.length) + `<div class="scroll" data-key="quiz-${Q.at}"><div class="qhead">${q.page ? `<small>Book page ${q.page}</small>` : '<small>Choose one answer</small>'}<p class="q" ${lang}>${q.stem}</p></div>${options(q, Q, 'pick')}
      ${Q.state === 'answer' ? (Q.hint ? `<div class="hintbox" ${lang}>${clean(q.hint)}</div>` : `<button class="link" data-act="hint">${icon('bulb')} Hint</button>`) : ''}</div>` + bottom;
  };
  // A question already answered: shows the right answer, and can be tried again without changing the score.
  const earlier = () => {
    const Q = S.quiz;
    const q = quizBy(Q.queue[Q.view]);
    const mine = Q.picked[q.id];
    const trying = Q.redo !== null;
    const shown = trying ? (Q.redo ? { state: 'reveal', pick: Q.redo } : { state: 'answer', pick: null }) : { state: 'reveal', pick: mine };
    const right = shown.pick === q.correctOptionId;
    const back = Q.view === Q.at - 1 ? `Back to question ${Q.at + 1}` : 'Next';
    return practiceTop(Q.view, Q.queue.length) + `<div class="scroll" data-key="earlier-${Q.view}">
      <div class="qhead"><small>${trying ? 'Trying it again' : mine ? (Q.first[q.id] ? 'You got this right' : 'You answered this') : 'Answered earlier'}</small><p class="q" ${lang}>${q.stem}</p></div>${options(q, shown, 'redoPick')}
      ${shown.state === 'reveal' ? `<div class="hintbox" ${lang}>${trying ? (right ? 'Right. ' : 'Not this one. ') : ''}${clean(q.explanation)}</div>
        <div class="row wrap">${fromChapter(q.paragraphIds[0])}<button class="link" data-act="redo">${trying ? 'Try again' : 'Try it again'}</button></div>` : '<p class="small muted">Pick an answer. Your score does not change.</p>'}
    </div><div class="foot">${navRow(Q.view ? prevBtn('prevQ', 'Previous question') : '', mainBtn(back, 'data-act="forwardQ"'))}</div>`;
  };
  const quizEnd = () => {
    const Q = S.quiz;
    const all = CH.study.quiz;
    const right = all.filter(q => Q.first[q.id]).length;
    const missed = all.filter(q => Q.first[q.id] === false);
    return practiceTop(1, 1, 'Done') + `<div class="scroll stack" data-key="quiz-end">
      <div class="score">${M.ring(right / all.length, { size: 172, w: 14, text: `<i data-count="${right}">${right}</i><small>of ${all.length}</small>` })}<p class="big">Right on the first try</p><p class="muted">Tap a question to see why.</p></div>
      <div class="list">${all.map((q, i) => `<button class="item" data-sheet="why:${q.id}"><span class="mark ${Q.first[q.id] ? 'ok' : 'warn'}">${icon(Q.first[q.id] ? 'check' : 'again', 18)}</span><span class="grow"><small>Question ${i + 1}</small><b ${lang}>${q.stem}</b></span>${icon('chevron-right', 18)}</button>`).join('')}</div>
    </div><div class="foot">${missed.length ? mainBtn(`Practise the ${missed.length} I missed`, 'data-act="practiseMissed"') : mainBtn('Back to the chapter path', 'data-go="learn"')}
      <button class="link" data-act="quizAgain">Do the whole quiz again</button></div>`;
  };
  sheets.why = id => { const q = quizBy(id); return ['Why', `<p ${lang}><b>${q.stem}</b></p><p ${lang} class="hintbox good">${q.options.find(o => o.id === q.correctOptionId).text}</p><p ${lang}>${clean(q.explanation)}</p>${fromChapter(q.paragraphIds[0])}`]; };
  Object.assign(acts, {
    pick(id) { if (S.quiz.state !== 'answer') return; S.quiz.pick = id; M.render(); },
    check() {
      const Q = S.quiz;
      const q = quizBy(Q.queue[Q.at]);
      const ok = Q.pick === q.correctOptionId;
      Q.tries++;
      S.last = 'quiz';
      if (Q.tries === 1) Q.picked[q.id] = Q.pick;
      if (Q.tries === 1) Q.first[q.id] = ok;
      Q.state = ok ? 'right' : Q.tries >= 2 ? 'reveal' : 'wrong';
      if (navigator.vibrate) navigator.vibrate(ok ? 25 : [20, 60, 20]);
      M.render();
    },
prevQ() { const Q = S.quiz; Q.view = (Q.view === null ? Q.at : Q.view) - 1; Q.redo = null; M.render(); },
    forwardQ() { const Q = S.quiz; Q.view = Q.view + 1 >= Q.at ? null : Q.view + 1; Q.redo = null; M.render(); },
    redo() { S.quiz.redo = ''; M.render(); },
    redoPick(id) { if (S.quiz.redo !== '') return; S.quiz.redo = id; M.render(); },
    retry() { S.quiz.state = 'answer'; S.quiz.pick = null; M.render(); },
    hint() { S.quiz.hint = true; M.render(); },
    nextQ() { const Q = S.quiz; Q.at++; Q.pick = null; Q.tries = 0; Q.state = 'answer'; Q.hint = false; if (Q.at >= Q.queue.length) S.step.quiz = true; M.render(); },
    easier(id) { const Q = S.quiz; const next = Q.queue.indexOf(id); if (next >= 0) Q.at = next; else Q.queue.splice(Q.at + 1, 0, id), Q.at++; Q.pick = null; Q.tries = 0; Q.state = 'answer'; Q.hint = false; M.render(); },
    practiseMissed() { S.quiz = newQuiz(CH.study.quiz.filter(q => S.quiz.first[q.id] === false).map(q => q.id)); M.render(); },
    quizAgain() { S.quiz = newQuiz(); M.render(); },
    askTutor(id) { S.quoted = quizBy(id).stem; M.go('ask'); }
  });

  // ---------- 7.4 Daily review: same frame, label says which chapter ----------
  const reviewQueue = () => [0, 1, 2, 3, 4].flatMap(i => [{ quiz: CH.study.quiz[i] }, { card: CH.study.flashcards[i] }]);
  screens.review = () => {
    const R = S.review;
    if (R.at >= reviewQueue().length) return practiceTop(1, 1, 'Done') + `<div class="scroll"><div class="score">${M.ring(1, { size: 172, w: 14, text: '<i data-count="10">10</i><small>of 10</small>' })}<p class="big">Done for today</p><p class="muted">3 of these come back tomorrow.</p></div></div>
      <div class="foot">${mainBtn('Back to home', 'data-go="home"')}<button class="link" data-act="reviewAgain">Show this practice again</button></div>`;
    const it = reviewQueue()[R.at];
    const tag = `<small>${CH.content.title.target}</small>`;
    if (it.card) {
      const c = it.card;
      return practiceTop(R.at, reviewQueue().length) + `<div class="scroll col" data-key="rv-${R.at}">
        <div class="flip deck left2 ${R.flipped ? 'on' : ''}" data-act="rflip" role="button" tabindex="0" aria-label="Turn the card"><div class="inner">
          <div class="face">${frontOf(c)}<p class="turnme">${icon('again', 18)} Tap to turn</p></div><div class="face back"><p class="big" ${lang}>${c.back}</p>${fromChapter(c.paragraphIds[0])}</div></div></div></div>
        <div class="foot">${navRow(R.at ? prevBtn('rprev', 'Previous question') : '', R.flipped ? `<div class="pair2"><button class="btn learn" data-act="rnext">${icon('again', 20)} Still learning</button><button class="btn good" data-act="rnext">${icon('check', 20)} I know it</button></div>` : mainBtn('Show answer', 'data-act="rflip"'))}</div>`;
    }
    const q = it.quiz;
    const ok = R.pick === q.correctOptionId;
    const prev = R.at ? prevBtn('rprev', 'Previous question') : '';
    return practiceTop(R.at, reviewQueue().length) + `<div class="scroll" data-key="rv-${R.at}"><div class="qhead">${tag}<p class="q" ${lang}>${q.stem}</p></div>${options(q, R, 'rpick')}</div>` +
      (R.state === 'answer' ? `<div class="foot">${navRow(prev, mainBtn('Check', `data-act="rcheck" ${R.pick ? '' : 'disabled'}`))}</div>`
        : `<div class="result ${ok ? 'good' : 'look'}"><h3><i>${icon(ok ? 'check' : 'again')}</i>${ok ? 'Right' : 'Here is the answer'}</h3><p ${lang}>${clean(q.explanation)}</p>${fromChapter(q.paragraphIds[0])}${navRow(prev, mainBtn('Next', 'data-act="rnext"'))}</div>`);
  };
  // Answers already given are shown again when the student goes back.
  const reviewGo = at => {
    const R = S.review;
    const answers = R.answers || {};
    if (R.pick) answers[R.at] = R.pick;
    const it = reviewQueue()[at];
    const pick = answers[at] || null;
    S.review = { at, pick, answers, flipped: false, state: !pick || !it.quiz ? 'answer' : pick === it.quiz.correctOptionId ? 'right' : 'reveal' };
    M.render();
  };
  Object.assign(acts, {
    rflip() { S.review.flipped = !S.review.flipped; const f = document.querySelector('.flip'); if (f) f.classList.toggle('on'); setTimeout(M.render, 240); },
    rpick(id) { if (S.review.state !== 'answer') return; S.review.pick = id; M.render(); },
    rcheck() { S.review.state = S.review.pick === reviewQueue()[S.review.at].quiz.correctOptionId ? 'right' : 'reveal'; M.render(); },
    rnext() { reviewGo(S.review.at + 1); },
    rprev() { reviewGo(S.review.at - 1); },
    reviewAgain() { S.review = { at: 0, pick: null, state: 'answer', flipped: false }; M.render(); }
  });

  // ---------- 7.5 Mind map ----------
  const nodes = () => CH.mindmap.nodes;
  const byId = id => nodes().find(n => n.id === id);
  const kids = id => nodes().filter(n => n.parentId === id);
  const tones = { c1: 1, c2: 2, c3: 3, c4: 4, c5: 5 };
  const toneOf = n => n.id === 'root' ? 1 : tones[n.depth === 1 ? n.id : n.parentId] || 1;
  const FILTERS = [['all', 'All'], ['exam', 'Important for exams'], ['weak', 'Topics to practise'], ['terms', 'Key words only']];
  const passes = n => S.map.filter === 'all' || (S.map.filter === 'exam' ? n.examImportant : S.map.filter === 'terms' ? n.termId : n.paragraphIds.some(p => CH.weak.includes(p)));
  const visible = n => passes(n) || kids(n.id).some(visible);
  const hidden = n => S.map.test && n.depth > 0 && !S.map.shown.includes(n.id);
  const nameOf = n => hidden(n) ? '••••••' : n.label;

  const topicCard = n => `<div class="card topic stack" style="--t:var(--a${toneOf(n)});gap:8px">
    <div class="row"><b class="grow" ${lang}>${nameOf(n)}</b>${n.examImportant ? '<span class="tag warn">For the exam</span>' : ''}</div>
    ${hidden(n) ? `<p class="small muted" ${lang}>${n.definition || ''}</p>${mainBtn('Show the word', `data-act="showTopic" data-arg="${n.id}"`, 'tonal')}` : `
      ${n.definition ? `<p class="small" ${lang}>${n.definition}</p>` : ''}
      ${S.map.test ? `<div class="row"><button class="btn learn grow" data-act="recall">Not yet</button><button class="btn good grow" data-act="recall">I knew it</button></div>` : `
      <div class="row" style="justify-content:space-between;flex-wrap:wrap"><button class="link" data-act="hearTopic" data-arg="${n.paragraphIds[0]}">${icon('listen', 18)} Listen</button><button class="link" data-act="askTopic" data-arg="${n.id}">${icon('ask', 18)} Ask</button><button class="link" data-act="openPara" data-arg="${n.paragraphIds[0]}">${icon('chapter', 18)} Read in chapter</button></div>`}`}
  </div>`;

  const layout = () => {
    const pos = {};
    let row = 0;
    const place = n => {
      const open = S.map.open.includes(n.id);
      const ch = open ? kids(n.id).filter(visible) : [];
      const x = [0, 182, 392][n.depth];
      if (!ch.length) { pos[n.id] = { x, y: row * 84 }; row++; }
      else { ch.forEach(place); pos[n.id] = { x, y: (pos[ch[0].id].y + pos[ch[ch.length - 1].id].y) / 2 }; }
    };
    place(byId('root'));
    return pos;
  };
  const canvas = () => {
    const pos = layout();
    const M2 = S.map;
    const lines = Object.keys(pos).filter(id => byId(id).parentId && pos[byId(id).parentId]).map(id => {
      const n = byId(id), a = pos[n.parentId], b = pos[id];
      const w = byId(n.parentId).depth === 0 ? 148 : 176;
      return `<path d="M${a.x + w} ${a.y + 32} C ${a.x + w + 22} ${a.y + 32}, ${b.x - 22} ${b.y + 32}, ${b.x} ${b.y + 32}" fill="none" stroke="var(--a${toneOf(n)})" stroke-width="2.5"/>`;
    }).join('');
    const boxes = Object.entries(pos).map(([id, p]) => {
      const n = byId(id), k = kids(id).filter(visible).length;
      return `<button class="node ${n.depth ? '' : 'root'} ${M.route().sheetArg === id ? 'sel' : ''}" style="left:${p.x}px;top:${p.y}px;--t:var(--a${toneOf(n)})" data-act="node" data-arg="${id}" ${lang}><span>${nameOf(n)}</span>${k && !M2.open.includes(id) ? `<i>${k}</i>` : ''}</button>`;
    }).join('');
    return `<div class="canvas" data-canvas><div class="inner" style="transform:translate(${M2.x}px,${M2.y}px) scale(${M2.z})"><svg width="600" height="600">${lines}</svg>${boxes}</div>
      <div class="zoom">${btnIcon('minus', 'Zoom out', 'data-act="zoom" data-arg="-1"')}<button class="link" data-act="seeAll">See all</button>${btnIcon('plus', 'Zoom in', 'data-act="zoom" data-arg="1"')}</div></div>`;
  };

  screens.map = () => {
    const P = S.map;
    S.step.map = S.step.map || S.map.opened >= 2;
    const root = byId('root');
    const filterName = FILTERS.find(f => f[0] === P.filter)[1];
    if (P.view === 'list' && P.branch) {
      const b = byId(P.branch);
      return top('Mind map', { actions: more('mapmenu') }) + `<div class="scroll stack" data-key="branch-${b.id}">
        <div class="row wrap"><button class="link" data-act="branchBack">Mind map</button><span>›</span><b ${lang}>${nameOf(b)}</b></div>
        ${kids(b.id).filter(visible).map(topicCard).join('')}</div>` + mapFoot(filterName);
    }
    const head = `<div class="chrome"><div class="top">${btnIcon('back', 'Back', 'data-back')}<div class="grow">${seg([['list', 'List'], ['map', 'Map']], P.view, 'mapView')}</div>${more('mapmenu')}</div></div>`;
    let body;
    if (P.view === 'map') body = canvas();
    else {
      const list = kids('root').filter(visible);
      body = `<div class="scroll stack" data-key="maplist"><p class="big" ${lang}>${root.label}</p>
        ${list.length ? list.map(n => `<button class="branch" style="--t:var(--a${toneOf(n)})" data-act="branch" data-arg="${n.id}"><span class="grow"><b ${lang}>${nameOf(n)}</b><small ${lang}>${S.map.test ? `${kids(n.id).filter(visible).length} ideas` : kids(n.id).filter(visible).map(k => k.label).join(', ')}</small></span>${icon('chevron-right', 18)}</button>
          ${P.meanings ? kids(n.id).filter(visible).map(k => `<div style="margin:-6px 0 0 24px" ${lang}><b>${nameOf(k)}</b>${hidden(k) ? '' : `<div class="small muted">${k.definition || ''}</div>`}</div>`).join('') : ''}`).join('')
        : `<div class="empty"><p>No topics match “${filterName}”.</p>${mainBtn('Show all topics', 'data-act="filter" data-arg="all"')}</div>`}</div>`;
    }
    return head + body + mapFoot(filterName);
  };
  const mapFoot = filterName => `<div class="foot"><div class="pair2"><button class="btn line" data-sheet="filter">Show: ${S.map.filter === 'all' ? 'All' : filterName.split(' ')[0] + '…'} ${icon('down', 18)}</button><button class="btn ${S.map.test ? '' : 'tonal'}" data-act="testMe">${S.map.test ? 'Stop testing' : 'Test me'}</button></div></div>`;

  sheets.filter = () => ['Show', `<div class="list">${FILTERS.map(([v, l]) => item('', l, '', `data-act="filter" data-arg="${v}"`, 1, S.map.filter === v ? icon('check') : '<span></span>')).join('')}</div>`];
  sheets.topic = id => { const n = byId(id); return ['Topic', topicCard(n)]; };
  sheets.mapmenu = () => ['Mind map', `<div class="list">
    ${item('unfold', 'Expand all', '', 'data-act="expandAll"', 1)}${item('fold', 'Collapse all', '', 'data-act="collapseAll"', 1)}
    <div class="item"><span class="grow"><b>Levels</b></span><div style="width:190px">${seg([[1, '1'], [2, '2'], [3, '3']], 0, 'levels')}</div></div>
    ${toggle('Show meanings', 'The list with every definition', S.map.meanings, 'meanings')}
    ${item('download', 'Save picture', 'Opens Android’s share sheet', 'data-act="savePicture"', 2)}</div>`];

  const seen = () => { S.map.opened = (S.map.opened || 0) + 1; if (S.map.opened >= 2) S.step.map = true; };
  Object.assign(acts, {
    mapView(v) { S.map.view = v; S.map.branch = null; M.render(); },
    branch(id) { S.map.branch = id; seen(); M.render(); },
    branchBack() { S.map.branch = null; M.render(); },
    node(id) {
      const n = byId(id);
      const hasKids = kids(id).length > 0;
      if (hidden(n)) { S.map.shown.push(id); M.render(); return; }
      if (n.depth === 2 || (n.depth === 1 && S.map.open.includes(id))) { M.openSheet('topic:' + id); return; }
      if (hasKids) {
        if (!S.map.open.includes(id)) S.map.open.push(id);
        if (n.depth === 1) { seen(); S.map.x = -150; }
        M.render();
      }
    },
    zoom(d) { S.map.z = Math.max(0.9, Math.min(1.6, S.map.z + 0.15 * +d)); M.render(); },
    seeAll() { S.map.open = nodes().map(n => n.id); S.map.x = 26; S.map.y = 24; S.map.z = 0.9; S.step.map = true; M.render(); },
    showTopic(id) { S.map.shown.push(id); M.render(); },
    recall() { M.toast('Saved. It will come back in your practice.'); },
    testMe() { S.map.test = !S.map.test; S.map.shown = []; M.render(); },
    filter(v) { S.map.filter = v; if (M.route().sheet) M.back(); else M.render(); },
    expandAll() { S.map.open = nodes().map(n => n.id); S.map.view = 'map'; M.back(); },
    collapseAll() { S.map.open = ['root']; S.map.x = 26; S.map.y = 40; S.map.view = 'map'; M.back(); },
    levels(v) { S.map.open = +v === 1 ? [] : +v === 2 ? ['root'] : nodes().map(n => n.id); S.map.view = 'map'; S.map.x = 26; M.back(); },
    meanings() { S.map.meanings = !S.map.meanings; S.map.view = 'list'; S.map.branch = null; M.back(); },
    savePicture() { M.back(); M.toast('Picture ready to save or share'); },
    hearTopic(pid) { M.audio.play(M.sentences().findIndex(s => s.pid === pid)); M.toast('Playing this topic'); },
    askTopic(id) { S.quoted = byId(id).label; M.go('ask'); }
  });
})();
