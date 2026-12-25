// The teacher's website is teacher.html (the studio's own look, plus what the plan adds), shown in a desktop
// frame beside the phone. This file passes what happens on one side to the other.
(function () {
  const M = window.M;
  const { S, screens, acts } = M;
  const device = document.querySelector('.device');

  screens.studio = () => ''; // the frame below is drawn over the empty phone screen

  let frame = null, ready = false, seenTc = null, markNew = true;
  const study = () => window.MAGNETS.study;
  // Cards, questions and words as written, to put back after "Start over".
  const originals = [...study().flashcards, ...study().quiz, ...window.MAGNETS.glossary.terms].map(o => [o, JSON.stringify(o)]);

  const send = msg => { if (ready) frame.contentWindow.postMessage(msg, '*'); };
  const questions = () => S.threads.filter(t => t.status !== 'waiting').map(t => {
    const part = t.ch === 'magnets' && t.about && window.MAGNETS.content.all.find(p => p.id === t.about);
    return { id: t.id, ch: t.ch, page: part ? part.page - 60 : 0, q: t.q, at: t.at, reply: t.reply || '', shared: !!t.shared };
  });
  const show = () => {
    const fresh = seenTc !== S.tc; // a screen picked from the list, or "Start over"
    if (fresh) originals.forEach(([o, copy]) => Object.assign(o, JSON.parse(copy)));
    const screen = M.route().arg || S.tc.screen || 'dashboard';
    send({ type: 'show', screen, preset: fresh ? S.tc.preset || 'dashboard' : null, shared: { pub: S.pub, threads: questions(), modes: S.tc.modes, voiceHome: S.voiceHome } });
    if (ready) { seenTc = S.tc; send({ type: 'mark', on: markNew }); }
  };

  // Called after every render of the mockup.
  M.desk = on => {
    if (!on) return;
    if (!frame) {
      frame = document.createElement('iframe');
      frame.className = 'deskframe';
      frame.title = 'Teacher’s website';
      frame.src = 'teacher.html';
      device.appendChild(frame);
    } else show();
  };

  const apply = edits => {
    edits.parts.forEach(([id, sentences]) => { const p = window.MAGNETS.content.all.find(x => x.id === id); if (p) p.sentences = sentences; });
    edits.items.forEach(item => { const own = originals.find(([o]) => o.id === item.id); if (own) Object.assign(own[0], item); });
  };

  window.addEventListener('message', e => {
    if (!frame || e.source !== frame.contentWindow) return;
    const m = e.data || {};
    if (m.type === 'ready') { ready = true; if (M.route().name === 'studio') show(); }
    else if (m.type === 'route') {
      // Moving around inside the website does not add to the phone's history.
      S.tc.screen = m.screen;
      if (M.route().name === 'studio') history.replaceState(history.state, '', '#studio:' + m.screen);
    } else if (m.type === 'modes') S.tc.modes = Object.assign({}, m.modes);
    else if (m.type === 'publish') {
      S.pub = 'new';
      S.tc.notify = m.notify;
      apply(m.edits);
      M.patch('magnets', M.chapterFresh('magnets'));
    } else if (m.type === 'reply') {
      const t = S.threads.find(x => x.id === m.id);
      if (t) Object.assign(t, { reply: m.text, status: 'answered', unread: true, replyDay: 'Today', replyAt: '12:30', rseq: ++S.seq });
    } else if (m.type === 'addQa') {
      const t = S.threads.find(x => x.id === m.id);
      if (t) t.shared = true;
    } else if (m.type === 'voiceHome') S.voiceHome = m.on;
    else if (m.type === 'lesson') { M.go('home'); M.voice.lessonIs(m.parts); M.voice.jump('lesson'); }
    else if (m.type === 'phone') { M.go('home'); M.voice.lock(); }
    else if (m.type === 'student') {
      M.useChapter(S.recent);
      S.notify = S.pub === 'new' && S.tc.notify !== false;
      M.go('home');
    }
  });

  const mark = document.querySelector('[data-mark]');
  mark.addEventListener('change', () => { markNew = mark.checked; send({ type: 'mark', on: markNew }); });

  acts.openNotice = () => { S.notify = false; acts.chapter('magnets'); };
})();
