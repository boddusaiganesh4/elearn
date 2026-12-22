// Plan sections 8 and 9: Ask (tutor and My teacher), the teacher's view, Progress and Settings.
(function () {
  const M = window.M;
  const { CH, S, icon, rich, plain, esc, para, paraText, item, toggle, seg, top, more, btnIcon, tabs, homeNav, mainBtn, fromChapter, screens, sheets, acts } = M;
  const { lang, langName } = M;
  const STYLES = { simple: ['Explain simply', 'Plain words, one idea at a time'], hints: ['Give me hints', 'You try first'], exam: ['Exam revision', 'Short points to remember'], test: ['Test me', 'The tutor asks you'] };
  const suggestions = () => CH.qa.items.slice(0, 2).map(i => i.questions[0]).concat(window.EXTRA[S.lang].green);

  const askSeg = which => `<div class="askseg"><div class="seg"><button aria-pressed="${which === 'tutor'}" data-tab="ask">Tutor</button><button aria-pressed="${which === 'teacher'}" data-tab="ask:teacher">My teacher${M.unread() ? ` <span class="tag warn">${M.unread()}</span>` : ''}</button></div></div>`;

  // ---------- 8.1 Tutor ----------
  const answerFor = q => {
    const words = q.toLowerCase();
    const has = (...k) => k.some(x => words.includes(x));
    const byId = id => CH.qa.items.find(i => i.id === id);
    if (has('क्लोरोफिल', 'chlorophyll', 'हरा', 'green')) return byId('what-is-chlorophyll');
    if (has('ऑक्सीजन', 'oxygen', 'गैस', 'gas', 'कार्बन')) return byId('leaf-gas-exchange');
    if (has('कहाँ', 'where', 'पत्ति')) return byId('where-photosynthesis-occurs');
    if (has('प्रकाश संश्लेषण', 'photosynthesis')) return byId('what-is-photosynthesis');
    if (has('भोजन', 'food', 'खाना', 'समझा', 'explain', 'example', 'उदाहरण')) return byId('how-plants-make-food');
    return null;
  };
  const bubbles = () => S.chat.map((m, i) => {
    if (m.me) return `<div class="bubble me" ${lang}>${m.quote ? `<div class="quote" style="color:var(--text);margin-bottom:6px">${esc(m.quote)}</div>` : ''}${esc(m.text)}</div>`;
    const last = i === S.chat.length - 1;
    if (m.offline) return `<div class="bubble ai">No internet. Here are the closest parts of your chapter.<div class="quote" ${lang} style="margin-top:8px">${paraText('p003')}</div>${fromChapter('p003')}
      <button class="btn tonal block" data-act="later">${m.saved ? 'Will ask when you are online ✓' : 'Ask when I am online'}</button></div>`;
    if (m.none) return `<div class="bubble ai">I could not find that in this chapter. Your teacher can help.<button class="btn tonal block" style="margin-top:8px" data-sheet="consent:${i}">Ask my teacher</button></div>`;
    return `<div class="bubble ai"><div ${lang}>${rich(m.text)}</div>${fromChapter(m.pid)}
      <div class="row wrap" style="gap:0"><button class="link" data-act="listenAnswer">${icon('listen', 18)} Listen</button><button class="link" data-act="testMeOn">${icon('quiz', 18)} Test me on this</button><button class="link" data-sheet="consent:${i}">${icon('user', 18)} Ask my teacher</button></div></div>
      ${last && m.follow ? m.follow.map(f => `<button class="sugg" ${lang} data-act="ask" data-arg="${f}">${f}</button>`).join('') : ''}`;
  }).join('');

  screens.ask = arg => {
    if (arg === 'teacher') return teacher();
    const empty = !S.chat.length;
    const classAnswers = `<div class="eyebrow">Asked in your class</div><button class="sugg" data-sheet="classqa">Do plants make food at night too?<div class="small muted">Answered by your teacher</div></button>`;
    return top('Food from sunlight', { actions: more('askmenu'), solo: false }) + askSeg('tutor') + `<div class="scroll stack" data-key="ask" data-bottom>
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
  sheets.classqa = () => ['Asked in your class', `<p><b>Do plants make food at night too?</b></p><div class="quote">No. Making food needs sunlight, so it happens during the day.</div><p class="small muted">Priya Menon added this to the chapter. No student names are shown.</p>`];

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
        else S.chat.push({ text: hit.answer, pid: hit.paragraphIds[0], q, follow: window.EXTRA[S.lang].follow.filter(f => f !== q) });
        M.render();
      }, 900);
    },
    stopAsk() { clearTimeout(askTimer); S.asking = false; M.render(); },
    unquote() { S.quoted = null; M.render(); },
    style(k) { S.askStyle = k; M.back(); },
    clearChat() { S.chat = []; M.back(); },
    later() { const m = S.chat.find(x => x.offline && !x.saved); if (m) m.saved = true; M.render(); },
    listenAnswer() { M.toast('Reads the answer aloud'); },
    testMeOn() { S.askStyle = 'test'; S.chat.push({ text: window.EXTRA[S.lang].testQ, pid: 'p005' }); M.render(); }
  });

  // ---------- 8.2 My teacher ----------
  const STATUS = { answered: ['● Answered', 'ok'], sent: ['✓ Sent', 'info'], waiting: ['◷ Will be sent when you are online', 'warn'] };
  const teacher = () => top('Food from sunlight', { actions: more('askmenu'), solo: false }) + askSeg('teacher') + `<div class="scroll stack" data-key="teacher">
      <div class="eyebrow">My questions</div>
      ${S.threads.length ? `<div class="list">${S.threads.map(t => `<button class="item" data-go="thread:${t.id}"><span class="grow"><b ${lang}>${esc(t.q)}</b><small><span class="tag ${STATUS[t.status][1]}">${t.unread ? '● New reply' : STATUS[t.status][0]}</span> ${t.when}</small></span>${icon('chevron-right', 18)}</button>`).join('')}</div>`
      : `<div class="empty"><span class="art">${icon('user', 44)}</span><p>No questions yet. Ask your teacher when the chapter or the tutor is not enough.</p></div>`}
    </div><div class="foot">${mainBtn('+ Ask my teacher', 'data-go="newq"')}</div>` + tabs('ask');

  screens.thread = id => {
    const t = S.threads.find(x => x.id === id) || S.threads[0];
    if (!t) return teacher();
    t.unread = false;
    return top('My teacher') + `<div class="scroll stack" data-key="thread-${t.id}">
      <div class="bubble me" ${lang}>${t.prev ? `<div class="quote" style="color:var(--text);margin-bottom:6px">${esc(t.prev)}</div>` : ''}${esc(t.q)}</div>
      <div style="align-self:flex-end">${fromChapter(t.about, `About: paragraph ${+t.about.slice(1)}`)}</div>
      ${t.reply ? `<div class="small muted">Priya Menon</div><div class="bubble ai" ${lang}>${esc(t.reply)}</div>
        ${t.helped ? '<p class="tag ok" style="align-self:center">Thank you for telling us</p>' : ''}`
      : `<p class="tc muted small">${t.status === 'waiting' ? 'This will be sent when you are online.' : 'Sent to your teacher. You will see the reply here.'}</p>`}
    </div>${t.reply && !t.helped ? `<div class="foot"><p class="tc small">Did this help?</p><div class="pair2"><button class="btn good" data-act="helped" data-arg="${t.id}">Yes</button><button class="btn line" data-go="newq:${t.id}">I still have a doubt</button></div></div>` : ''}`;
  };
  screens.newq = from => {
    const t = from && S.threads.find(x => x.id === from);
    return top('Ask my teacher') + `<form class="col" data-form="teacher" style="flex:1;min-height:0"><div class="scroll stack">
      ${t ? `<div class="quote" ${lang}>${esc(t.q)}</div><input type="hidden" name="prev" value="${esc(t.q)}">` : ''}
      <label class="eyebrow" for="tq">Your question</label><textarea id="tq" name="q" class="input" maxlength="500" placeholder="Write what you did not understand">${t ? '' : ''}</textarea>
      <p class="small muted">Your teacher will see this question and the chapter. Your name and phone number are not sent.</p>
      ${S.offline ? '<p class="hintbox">You are offline. The question will be sent when you are online.</p>' : ''}
    </div><div class="foot"><button class="btn block" type="submit">Send to teacher</button></div></form>`;
  };
  sheets.consent = i => {
    const m = S.chat[+i] || {};
    return ['Send to your teacher?', `<div class="quote" ${lang}>${esc(m.q || 'I did not understand this part.')}</div><p class="small muted">Your teacher will see this question. Your name and phone number are not sent.</p>
      ${mainBtn('Send to teacher', `data-act="sendQ" data-arg="${i}"`)}${mainBtn('Cancel', 'data-back', 'line')}`];
  };
  M.addThread = (q, about, prev) => {
    const id = 't' + Date.now();
    S.threads.unshift({ id, q, about: about || 'p003', prev, status: S.offline ? 'waiting' : 'sent', when: 'now' });
    return id;
  };
  Object.assign(acts, {
    sendQ(i) { const m = S.chat[+i] || {}; M.addThread(m.q || 'I did not understand this part.', m.pid); M.back(); M.toast(S.offline ? 'Will be sent when you are online' : 'Sent to your teacher', ['See', 'seeQ']); },
    seeQ() { M.go('ask:teacher'); },
    helped(id) { S.threads.find(t => t.id === id).helped = true; M.render(); }
  });

  // ---------- 8.3 What the teacher sees ----------
  screens.teacherview = () => {
    const open = S.threads.filter(t => t.status === 'sent');
    const done = S.threads.filter(t => t.justReplied);
    return top('Teacher: Class insights') + `<div class="scroll stack" data-key="tv">
      <p class="hintbox">The teacher’s website at phone width. Reply here, then look at the student’s bell.</p>
      ${open.map(t => `<form class="card stack" data-form="reply" data-id="${t.id}"><div class="eyebrow">Question · no name</div><b ${lang}>${esc(t.q)}</b>
        <div class="quote" ${lang}>${paraText(t.about)}</div><textarea name="r" class="input" aria-label="Your reply" ${lang} placeholder="Write a reply"></textarea>
        <div class="row"><button type="button" class="btn line grow" data-act="draft">Draft with AI</button><button class="btn grow" type="submit">Send reply</button></div></form>`).join('')}
      ${done.map(t => `<div class="card stack"><b ${lang}>${esc(t.q)}</b><p class="tag ok">Replied</p>${mainBtn(t.shared ? 'Added to the chapter for everyone ✓' : 'Also add this to the chapter for everyone', `data-act="shareQ" data-arg="${t.id}" ${t.shared ? 'disabled' : ''}`, 'tonal')}</div>`).join('')}
      ${!open.length && !done.length ? '<div class="empty"><p>No questions waiting. Send one from Ask › My teacher.</p></div>' : ''}
    </div>`;
  };
  Object.assign(acts, {
    draft(_, el) { el.closest('form').querySelector('textarea').value = 'Read the paragraph again: photosynthesis happens mostly in the leaves, because leaves contain chlorophyll.'; },
    reply(text, id) { const t = S.threads.find(x => x.id === id); t.reply = text; t.status = 'answered'; t.unread = true; t.justReplied = true; M.render(); M.toast('Reply sent. The student’s bell now shows it.', ['Open student app', 'toHome']); },
    toHome() { M.go('home'); },
    shareQ(id) { S.threads.find(t => t.id === id).shared = true; M.render(); }
  });

  // ---------- 9 Progress ----------
  screens.progress = () => {
    const known = Object.values(S.cards.res).filter(r => r === 'know').length;
    const chips = M.STEPS.map(s => `<span class="tag ${S.step[s.id] ? 'ok' : s.id === 'cards' && known ? 'info' : ''}">${S.step[s.id] ? '✓' : s.id === 'cards' && known ? '●' : '○'} ${s.id === 'cards' ? `Cards ${known} of 8` : s.card}</span>`).join('');
    const days = [3, 0, 5, 8, 4, 0, 6];
    return `<div class="top solo"><h1 style="padding-left:12px">Progress</h1></div><div class="scroll stack" data-key="progress">
      <div class="card stack"><b>Food from sunlight</b><div class="row wrap" style="gap:6px">${chips}</div>
        <div><div class="small muted">To practise</div><b ${lang}>${['chlorophyll', 'oxygen'].map(id => M.term(id).localized).join(' · ')}</b></div>${mainBtn('Practise', 'data-act="practiseTopics"')}</div>
      <div class="eyebrow">This week</div>
      <div class="grid2">${[['32 min', 'learning'], ['11 min', 'listening'], ['24', 'questions practised'], [String(S.words.length + 4), 'words saved']].map(([n, l]) => `<div class="card"><div class="big">${n}</div><div class="small muted">${l}</div></div>`).join('')}</div>
      <div class="card"><b>Quiz results over time</b>
        <div class="row" style="align-items:flex-end;height:110px;gap:8px;margin-top:10px">${[33, 50, 67, 83].map((v, i) => `<div class="grow tc"><div style="height:${v * 0.85}px;background:var(--primary);border-radius:8px 8px 0 0"></div><div class="small muted">${[2, 3, 4, 5][i]}/6</div></div>`).join('')}</div></div>
      <div class="card stack" style="gap:8px"><b>Likely remembered today</b><div class="bar"><i style="width:${known / 8 * 100}%"></i></div><p class="small muted">${known ? `About ${known} of 8 cards. Practise to keep them.` : 'Practise some cards to see this.'}</p></div>
      <div class="card stack" style="gap:8px"><b>English words recognised</b><p class="small muted">3 of 4 key words, from your quiz answers.</p></div>
      <div class="card"><b>Days you studied</b><div class="row" style="justify-content:space-between;margin-top:10px">${days.map((d, i) => `<div class="tc"><div class="tag ${d ? 'ok' : ''}">${d ? '✓' : '·'}</div><div class="small muted">${'MTWTFSS'[i]}</div></div>`).join('')}</div></div>
      <p class="small muted tc">${S.share ? 'Shared with your teacher without your name. Change this in Settings.' : 'Only on this phone. Not shared with your teacher.'}</p>
    </div>` + homeNav('progress');
  };
  acts.practiseTopics = () => M.startCards(['term-chlorophyll', 'term-oxygen']);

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
