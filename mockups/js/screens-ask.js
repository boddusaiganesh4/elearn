// The tutor. The teacher chat is in screens-chat.js; Progress and You are in screens-you.js.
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
      <button class="btn tonal block" data-act="later">${m.saved ? 'Will ask when you are online' : 'Ask when I am online'}</button></div>`;
    if (m.none) return `<div class="bubble ai">I could not find that in this chapter. Your teacher can help.<button class="btn tonal block" style="margin-top:8px" data-sheet="consent:${i}">Ask my teacher</button></div>`;
    return `<div class="answer"><div ${lang}>${rich(m.text)}</div><button class="srcline" data-sheet="source:${m.pid}">${icon('chapter', 20)}<span class="grow"><small>From your chapter</small><span class="one" ${lang}>${esc(paraText(m.pid))}</span></span>${icon('chevron-right', 18)}</button>
      <div class="row wrap tools-row"><button class="chip" data-act="listenAnswer">${icon('listen', 18)} Listen</button><button class="chip" data-act="testMeOn">${icon('quiz', 18)} Test me</button><button class="chip" data-sheet="consent:${i}">${icon('user', 18)} Ask my teacher</button></div></div>
      ${last && m.follow ? m.follow.map(f => `<button class="sugg" ${lang} data-act="ask" data-arg="${f}">${f}</button>`).join('') : ''}`;
  }).join('');

  const classQ = () => CH.extra[S.lang].classQ || 'Do plants make food at night too?';
  const classA = () => CH.extra[S.lang].classA || 'No. Making food needs sunlight, so it happens during the day.';

  screens.ask = arg => {
    if (arg === 'teacher') return screens.teacher();
    const empty = !S.chat.length;
    const classAnswers = `<div class="head"><h2>Asked in your class</h2></div><div class="list"><button class="item" data-sheet="classqa"><span class="avatar">PM</span><span class="grow">${classQ()}<small>Answered by your teacher</small></span>${icon('chevron-right', 20)}</button></div>`;
    return top(CH.content.title.target, { actions: more('askmenu'), solo: false }) + askSeg() + `<div class="scroll stack" data-key="ask" data-bottom>
      ${empty ? `<div class="ask-hello"><span class="thumb big" style="${window.LOOKS.look(M.chapterLook(S.chapter).look)}">${window.LOOKS.draw(M.chapterLook(S.chapter).art)}</span><p class="big">Ask anything about this chapter</p><p class="muted">Answers come only from your chapter.</p></div>
        ${S.quoted ? '' : `<div class="list">${suggestions().map(q => `<button class="item" ${lang} data-act="ask" data-arg="${q}"><span class="grow">${q}</span>${icon('arrow', 20)}</button>`).join('')}</div>` + classAnswers}` : bubbles()}
      ${S.asking ? `<div class="bubble ai"><span class="typing"><i></i><i></i><i></i></span>Looking in your chapter… <button class="link" data-act="stopAsk">Stop</button></div>` : ''}
    </div><div class="composer">
      ${S.quoted ? `<div class="row"><div class="quote grow" ${lang}>${esc(S.quoted)}</div>${btnIcon('close', 'Remove quote', 'data-act="unquote"')}</div>
        <div class="row"><button class="chip" data-act="ask" data-arg="Explain this">Explain this</button><button class="chip" data-act="ask" data-arg="Give an example">Give an example</button></div>` : ''}
      <button class="stylebtn" data-sheet="styles">${STYLES[S.askStyle][0]} ${icon('down', 18)}</button>
      <form class="line" data-form="ask"><input name="q" aria-label="Your question" placeholder="Type your question…" autocomplete="off">${btnIcon('voice', 'Speak your question', 'type="button" data-sheet="voiceask"')}<button class="playbtn" type="submit" aria-label="Send">${icon('arrow')}</button></form>
    </div>` + tabs('ask');
  };
  sheets.styles = () => ['How should I help?', `<div class="list">${Object.entries(STYLES).map(([k, [t, d]]) => item('', t, d, `data-act="style" data-arg="${k}"`, 1, S.askStyle === k ? icon('check') : '<span></span>')).join('')}</div>`];
  sheets.askmenu = () => ['Ask', `<div class="list">${item('trash', 'Clear chat', 'Your teacher questions are kept', 'data-act="clearChat"', 6)}</div>`];
  sheets.classqa = () => ['Asked in your class', `<p><b>${classQ()}</b></p><div class="quote">${classA()}</div><p class="small muted">Priya Menon added this to the chapter. No student names are shown.</p>`];

  let askTimer;
  Object.assign(acts, {
    ask(q) {
      if (!q.trim()) { M.toast('Write your question first'); return; }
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
})();
