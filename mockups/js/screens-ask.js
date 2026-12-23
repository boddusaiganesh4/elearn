// Plan sections 8.1 and 9: the tutor, Progress and Settings. The teacher chat is in screens-chat.js.
(function () {
  const M = window.M;
  const { CH, S, icon, rich, plain, esc, para, paraText, item, toggle, seg, top, more, btnIcon, tabs, homeNav, mainBtn, fromChapter, screens, sheets, acts } = M;
  const { lang, langName } = M;
  const STYLES = { simple: ['Explain simply', 'Plain words, one idea at a time'], hints: ['Give me hints', 'You try first'], exam: ['Exam revision', 'Short points to remember'], test: ['Test me', 'The tutor asks you'] };
  const suggestions = () => CH.qa.items.slice(0, 2).map(i => i.questions[0]).concat(CH.extra[S.lang].green);

  const askSeg = () => `<div class="askseg"><div class="seg"><button aria-pressed="true" data-tab="ask">Tutor</button><button aria-pressed="false" data-go="teacher">My teacher${M.unread() ? ` <span class="tag warn">${M.unread()}</span>` : ''}</button></div></div>`;

  // ---------- 8.1 Tutor ----------
  const answerFor = q => {
    const words = q.toLowerCase();
    const hit = CH.match.find(([keys]) => keys.some(k => words.includes(k)));
    return hit ? CH.qa.items.find(i => i.id === hit[1]) : null;
  };
  const bubbles = () => S.chat.map((m, i) => {
    if (m.me) return `<div class="bubble me" ${lang}>${m.quote ? `<div class="quote" style="color:var(--text);margin-bottom:6px">${esc(m.quote)}</div>` : ''}${esc(m.text)}</div>`;
    const last = i === S.chat.length - 1;
    if (m.offline) return `<div class="bubble ai">No internet. Here are the closest parts of your chapter.<div class="quote" ${lang} style="margin-top:8px">${paraText(CH.offlinePid)}</div>${fromChapter(CH.offlinePid)}
      <button class="btn tonal block" data-act="later">${m.saved ? 'Will ask when you are online ✓' : 'Ask when I am online'}</button></div>`;
    if (m.none) return `<div class="bubble ai">I could not find that in this chapter. Your teacher can help.<button class="btn tonal block" style="margin-top:8px" data-sheet="consent:${i}">Ask my teacher</button></div>`;
    return `<div class="bubble ai"><div ${lang}>${rich(m.text)}</div>${fromChapter(m.pid)}
      <div class="row wrap" style="gap:0"><button class="link" data-act="listenAnswer">${icon('listen', 18)} Listen</button><button class="link" data-act="testMeOn">${icon('quiz', 18)} Test me on this</button><button class="link" data-sheet="consent:${i}">${icon('user', 18)} Ask my teacher</button></div></div>
      ${last && m.follow ? m.follow.map(f => `<button class="sugg" ${lang} data-act="ask" data-arg="${f}">${f}</button>`).join('') : ''}`;
  }).join('');

  const classQ = () => CH.extra[S.lang].classQ || 'Do plants make food at night too?';
  const classA = () => CH.extra[S.lang].classA || 'No. Making food needs sunlight, so it happens during the day.';

  screens.ask = arg => {
    if (arg === 'teacher') return screens.teacher();
    const empty = !S.chat.length;
    const classAnswers = `<div class="eyebrow">Asked in your class</div><button class="sugg" data-sheet="classqa">${classQ()}<div class="small muted">Answered by your teacher</div></button>`;
    return top(CH.content.title.target, { actions: more('askmenu'), solo: false }) + askSeg() + `<div class="scroll stack" data-key="ask" data-bottom>
      ${empty ? `<div class="tc stack" style="gap:6px;padding:14px 0"><span class="art" style="margin:0 auto">${icon('ask', 44)}</span><p class="big">Ask anything about this chapter</p><p class="muted">Answers come only from your chapter.</p></div>
        ${S.quoted ? '' : suggestions().map(q => `<button class="sugg" ${lang} data-act="ask" data-arg="${q}">${q}</button>`).join('') + classAnswers}` : bubbles()}
      ${S.asking ? `<div class="bubble ai"><span class="typing"><i></i><i></i><i></i></span>Looking in your chapter… <button class="link" data-act="stopAsk">Stop</button></div>` : ''}
    </div><div class="composer">
      ${S.quoted ? `<div class="row"><div class="quote grow" ${lang}>${esc(S.quoted)}</div>${btnIcon('close', 'Remove quote', 'data-act="unquote"')}</div>
        <div class="row"><button class="chip" data-act="ask" data-arg="Explain this">Explain this</button><button class="chip" data-act="ask" data-arg="Give an example">Give an example</button></div>` : ''}
      <button class="stylebtn" data-sheet="styles">${STYLES[S.askStyle][0]} ▾</button>
      <form class="line" data-form="ask"><input name="q" aria-label="Your question" placeholder="Type your question…" autocomplete="off">${btnIcon('voice', 'Speak your question', 'type="button" data-sheet="voiceask"')}<button class="playbtn" type="submit" aria-label="Send">${icon('arrow')}</button></form>
    </div>` + tabs('ask');
  };
  sheets.styles = () => ['How should I help?', `<div class="list">${Object.entries(STYLES).map(([k, [t, d]]) => item('', t, d, `data-act="style" data-arg="${k}"`, 1, S.askStyle === k ? icon('check') : '<span></span>')).join('')}</div>`];
  sheets.askmenu = () => ['Ask', `<div class="list">${item('trash', 'Clear chat', 'Your teacher questions are kept', 'data-act="clearChat"', 6)}</div>`];
  sheets.classqa = () => ['Asked in your class', `<p><b>${classQ()}</b></p><div class="quote">${classA()}</div><p class="small muted">Priya Menon added this to the chapter. No student names are shown.</p>`];

  let askTimer;
  Object.assign(acts, {
    ask(q) {
      if (!q.trim()) return;
      const quote = S.quoted;
      S.chat.push({ me: true, text: q, quote });
      S.quoted = null;
      S.asking = true;
      M.render();
      clearTimeout(askTimer);
      askTimer = setTimeout(() => {
        S.asking = false;
        const hit = answerFor(q + ' ' + (quote || ''));
        if (S.offline && !(hit && /क्या है|कैसे|what is|how /i.test(q))) S.chat.push({ offline: true });
        else if (!hit) S.chat.push({ none: true, q });
        else S.chat.push({ text: hit.answer, pid: hit.paragraphIds[0], q, follow: CH.extra[S.lang].follow.filter(f => f !== q) });
        M.render();
      }, 900);
    },
    stopAsk() { clearTimeout(askTimer); S.asking = false; M.render(); },
    unquote() { S.quoted = null; M.render(); },
    style(k) { S.askStyle = k; M.back(); },
    clearChat() { S.chat = []; M.back(); },
    later() { const m = S.chat.find(x => x.offline && !x.saved); if (m) m.saved = true; M.render(); },
    listenAnswer() { M.toast('Reads the answer aloud'); },
    testMeOn() { S.askStyle = 'test'; S.chat.push({ text: CH.extra[S.lang].testQ, pid: CH.testPid }); M.render(); }
  });

  // ---------- asking the teacher from a tutor answer ----------
  sheets.consent = i => {
    const m = S.chat[+i] || {};
    return ['Send to your teacher?', `<div class="quote" ${lang}>${esc(m.q || 'I did not understand this part.')}</div><p class="small muted">Your teacher will see this question. Your name and phone number are not sent.</p>
      ${mainBtn('Send to teacher', `data-act="sendQ" data-arg="${i}"`)}${mainBtn('Cancel', 'data-back', 'line')}`];
  };
  // ---------- 9 Progress ----------
  const chapterProgress = id => {
    const st = M.peek(id), data = M.DATA[id], at = M.whereIs(id);
    const known = Object.values(st.cards.res).filter(r => r === 'know').length;
    const total = data.study.flashcards.length;
    const chips = M.STEPS.map(s => `<span class="tag ${st.step[s.id] ? 'ok' : s.id === 'cards' && known ? 'info' : ''}">${st.step[s.id] ? '✓' : s.id === 'cards' && known ? '●' : '○'} ${s.id === 'cards' ? `Cards ${known} of ${total}` : s.card}</span>`).join('');
    const hard = data.toPractise.map(t => data.glossary.terms.find(x => x.id === t).localized).join(' · ');
    return `<div class="card stack"><div><div class="small muted">${at.sub.name} · Chapter ${at.ch.n}</div><b>${M.titleOf(id)}</b></div><div class="row wrap" style="gap:6px">${chips}</div>
      <div><div class="small muted">To practise</div><b>${hard}</b></div>${mainBtn('Practise', `data-act="practiseTopics" data-arg="${id}"`, 'tonal')}</div>`;
  };
  screens.progress = () => {
    M.useChapter(S.recent);
    const known = Object.values(S.cards.res).filter(r => r === 'know').length;
    const total = CH.study.flashcards.length;
    const ids = Object.keys(M.DATA).filter(id => id === 'food' || S.pub !== 'none' && M.peek(id).ch2 !== 'none').sort(id => id === S.recent ? -1 : 1);
    const days = [3, 0, 5, 8, 4, 0, 6];
    return `<div class="top solo"><h1 style="padding-left:12px">Progress</h1></div><div class="scroll stack" data-key="progress">
      ${ids.map(chapterProgress).join('')}
      <div class="eyebrow">This week</div>
      <div class="grid2">${[['32 min', 'learning'], ['11 min', 'listening'], ['24', 'questions practised'], [String(S.words.length + 4), 'words saved']].map(([n, l]) => `<div class="card"><div class="big">${n}</div><div class="small muted">${l}</div></div>`).join('')}</div>
      <div class="card"><b>Quiz results over time</b>
        <div class="row" style="align-items:flex-end;height:110px;gap:8px;margin-top:10px">${[33, 50, 67, 83].map((v, i) => `<div class="grow tc"><div style="height:${v * 0.85}px;background:var(--primary);border-radius:8px 8px 0 0"></div><div class="small muted">${[2, 3, 4, 5][i]}/6</div></div>`).join('')}</div></div>
      <div class="card stack" style="gap:8px"><b>Likely remembered today</b><div class="bar"><i style="width:${known / total * 100}%"></i></div><p class="small muted">${known ? `About ${known} of ${total} cards. Practise to keep them.` : 'Practise some cards to see this.'}</p></div>
      <div class="card stack" style="gap:8px"><b>English words recognised</b><p class="small muted">3 of 4 key words, from your quiz answers.</p></div>
      <div class="card"><b>Days you studied</b><div class="row" style="justify-content:space-between;margin-top:10px">${days.map((d, i) => `<div class="tc"><div class="tag ${d ? 'ok' : ''}">${d ? '✓' : '·'}</div><div class="small muted">${'MTWTFSS'[i]}</div></div>`).join('')}</div></div>
      <p class="small muted tc">${S.share ? 'Shared with your teacher without your name. Change this in Settings.' : 'Only on this phone. Not shared with your teacher.'}</p>
    </div>` + homeNav('progress');
  };
  acts.practiseTopics = id => { M.openChapter(id); M.startCards(CH.toPractise.map(t => 'term-' + t)); };

  // ---------- Settings (only what the plan touches) ----------
  screens.settings = () => `<div class="top solo"><h1 style="padding-left:12px">Settings</h1></div><div class="scroll stack" data-key="settings">
    <div class="eyebrow">Study</div><div class="list">
      ${toggle('Show four choices on flashcards', 'Again, Hard, Good, Easy instead of two', S.four, 'four')}
      ${toggle('Share progress with my teacher', 'Your name is not sent', S.share, 'shareToggle')}</div>
    <div class="eyebrow">Reading</div><div class="list">
      ${item('text', 'Reading options', 'Size, spacing, contrast, calm mode', 'data-sheet="aa"', 1)}
      ${item('ladder', 'Chapter language', langName(), 'data-sheet="language"', 3)}
      ${S.lang === 'en' ? '' : item('terms', 'English help', S.ladder ? `Level ${S.ladder}` : 'Off', 'data-sheet="english"', 2)}</div>
    <p class="small muted tc">Account, app language and storage pages stay as they are today.</p>
  </div>` + homeNav('settings');
  Object.assign(acts, {
    four() { S.four = !S.four; M.render(); },
    shareToggle() { S.share = !S.share; M.render(); }
  });
})();
