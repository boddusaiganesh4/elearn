// Plan sections 8.2 and 8.3: the chat between a student and the teacher, shown as a normal messaging app.
(function () {
  const M = window.M;
  const { S, icon, esc, paraText, item, btnIcon, more, mainBtn, screens, sheets, acts } = M;
  const TEACHER = 'Priya Menon';
  const NOW = '12:30'; // the time in the mockup's status bar
  const thread = id => S.threads.find(t => t.id === id);
  // A message is "<thread id>.q" (the student's) or "<thread id>.r" (the teacher's reply).
  const message = ref => {
    const [id, part] = (ref || '').split('.');
    const t = thread(id);
    return t && { t, part, text: part === 'r' ? t.reply : t.q };
  };
  const who = (part, me) => (part === me ? 'You' : me === 'q' ? TEACHER : 'Student');
  const refBlock = (ref, me) => {
    const m = message(ref);
    return m ? `<button class="ref" data-act="jump" data-arg="${ref}"><b>${who(m.part, me)}</b><br>${esc(m.text)}</button>` : '';
  };
  const paraChip = (pid, ch) => (pid ? `<button class="ref" data-sheet="source:${pid}@${ch}"><b>${icon('chapter', 16)} ${M.titleOf(ch)} · part ${+pid.slice(1)}</b><br><span class="one">${esc(M.paraTextOf(ch, pid))}</span></button>` : '');
  const avatar = text => `<span class="avatar" aria-hidden="true">${text}</span>`;

  M.addThread = (q, about, ref) => {
    const id = 't' + (++S.seq);
    S.threads.push({ id, q, about, ref, ch: S.chapter, status: S.offline ? 'waiting' : 'sent', day: 'Today', at: NOW, seq: S.seq });
    return id;
  };
  M.addNote = (text, about) => { S.notes.push({ seq: ++S.seq, day: 'Today', at: NOW, text, about }); };

  // ---------- the student's chat ----------
  const events = () => [
    ...S.threads.map(t => ({ seq: t.seq, day: t.day, t, part: 'q' })),
    ...S.threads.filter(t => t.reply).map(t => ({ seq: t.rseq, day: t.replyDay, t, part: 'r' })),
    ...S.notes.map(n => ({ seq: n.seq, day: n.day, note: n }))
  ].sort((a, b) => a.seq - b.seq);

  const studentBubble = t => `<div class="msg out" id="m-${t.id}.q" role="button" tabindex="0" data-sheet="msg:${t.id}.q" data-msg="${t.id}.q">
      ${refBlock(t.ref, 'q')}${paraChip(t.about, t.ch)}<span>${esc(t.q)}</span>
      <span class="meta">${t.at} ${t.status === 'waiting' ? '◷' : '✓'}</span></div>
    ${t.status === 'waiting' ? '<div class="under">Will be sent when you are online</div>' : ''}`;
  const teacherBubble = (t, latest) => `<div class="msg in ${t.helped ? 'reacted' : ''}" id="m-${t.id}.r" role="button" tabindex="0" data-sheet="msg:${t.id}.r" data-msg="${t.id}.r">
      ${refBlock(t.id + '.q', 'q')}<span>${esc(t.reply)}</span><span class="meta">${t.replyAt}</span>
      ${t.helped ? '<span class="react" aria-label="You said this helped">👍</span>' : ''}</div>
    ${latest && !t.helped ? `<div class="quick"><button class="chip" data-act="helped" data-arg="${t.id}">👍 That helped</button><button class="chip" data-act="replyTo" data-arg="${t.id}.r">I still have a doubt</button></div>` : ''}`;

  screens.teacher = () => {
    const unreadNow = S.threads.find(t => t.unread);
    if (unreadNow) S.newFrom = unreadNow.id;
    S.threads.forEach(t => { t.unread = false; });
    const list = events();
    const last = list[list.length - 1];
    let day = '';
    const messages = list.map(e => {
      let html = '';
      if (e.day !== day) { day = e.day; html += `<div class="pill">${day}</div>`; }
      if (e.note) return html + `<div class="pill">${esc(e.note.text)}</div>`;
      if (e.part === 'q') return html + studentBubble(e.t);
      if (e.t.id === S.newFrom) html += '<div class="pill new">New reply</div>';
      return html + teacherBubble(e.t, e === last);
    }).join('');

    const reply = message(S.replyTo);
    const starters = !S.threads.length && !S.draft ? `<div class="quick">${['I did not understand this part', 'Can you give an example?', 'Is this important for the exam?'].map(x => `<button class="chip" data-act="starter" data-arg="${x}">${x}</button>`).join('')}</div>` : '';

    return `<div class="top solo">${btnIcon('back', 'Back', 'data-back')}${avatar('PM')}<div class="grow who"><b>${TEACHER}</b><small>Your teacher · Science</small></div>${more('chatinfo')}</div>
      <div class="scroll chat" data-key="teacher" data-bottom="always">
        <div class="pill">🔒 Your teacher sees your messages and the chapter. Your name and phone number are not sent.</div>
        ${messages}
        ${S.threads.length ? '' : '<div class="empty" style="padding:28px 12px"><p class="big">Say hello to your question</p><p class="muted">Write what you did not understand. Your teacher will reply here.</p></div>'}
      </div>
      <div class="composer">
        ${starters}
        ${reply ? `<div class="replybar"><div class="grow"><b>${who(reply.part, 'q')}</b><div class="one">${esc(reply.text)}</div></div>${btnIcon('close', 'Cancel reply', 'data-act="noReply"')}</div>` : ''}
        ${S.attach ? `<div class="replybar"><div class="grow"><b>Part ${+S.attach.slice(1)}</b><div class="one">${esc(paraText(S.attach))}</div></div>${btnIcon('close', 'Remove paragraph', 'data-act="noAttach"')}</div>` : ''}
        <form class="line" data-form="chat">
          ${btnIcon('plus', 'Add a part of the chapter', 'type="button" data-sheet="attach"')}
          <input name="q" data-input="draft" aria-label="Message your teacher" placeholder="Message" autocomplete="off" maxlength="500" value="${esc(S.draft)}">
          <button type="button" class="playbtn" data-mic data-sheet="voicemsg" aria-label="Speak your message" ${S.draft ? 'hidden' : ''}>${icon('voice')}</button>
          <button type="submit" class="playbtn" data-send aria-label="Send" ${S.draft ? '' : 'hidden'}>${icon('arrow')}</button>
        </form>
      </div>`;
  };

  sheets.chatinfo = () => ['About this chat', `<p>Only you and your teacher see these messages.</p><p class="small muted">Your teacher sees each message and the chapter you were reading, not your name. Replies are not instant.</p>`];
  sheets.attach = () => ['Add a part of the chapter', `<div class="list">${M.paras().filter(p => p.kind === 'text').map(p => item('', `Part ${+p.id.slice(1)}`, esc(paraText(p.id)), `data-act="attach" data-arg="${p.id}"`)).join('')}</div>`];
  sheets.msg = ref => ['Message', `<div class="quote">${esc((message(ref) || {}).text || '')}</div><div class="list">
    ${item('ask', 'Reply', '', `data-act="replyTo" data-arg="${ref}"`, 1)}${item('copy', 'Copy text', '', 'data-act="copyMsg"', 4)}</div>`];
  sheets.voicemsg = () => ['Speak your message', `<div class="tc stack"><span class="art" style="margin:0 auto">${icon('voice', 44)}</span><p class="big">“Can you explain this again?”</p>
    <p class="small muted">Your voice is turned into text by your phone’s speech service. You can change it before sending.</p>${mainBtn('Use this text', 'data-act="useVoice"')}</div>`];

  const focusInput = () => setTimeout(() => { const i = document.querySelector('.app [data-input="draft"]'); if (i) i.focus({ preventScroll: true }); }, 60);
  Object.assign(acts, {
    replyTo(ref) { S.replyTo = ref; if (M.route().sheet) M.back(); else M.render(); focusInput(); },
    noReply() { S.replyTo = null; M.render(); },
    attach(pid) { S.attach = pid; M.back(); focusInput(); },
    noAttach() { S.attach = null; M.render(); },
    starter(text) { S.draft = text; M.render(); focusInput(); },
    useVoice() { S.draft = 'Can you explain this again?'; M.back(); focusInput(); },
    copyMsg() { M.back(); M.toast('Text copied'); },
    jump(ref) {
      const el = document.getElementById('m-' + ref);
      if (!el) return;
      el.scrollIntoView({ block: 'center' });
      el.classList.add('flash');
      setTimeout(() => el.classList.remove('flash'), 1200);
    },
    sendChat(text) {
      M.addThread(text, S.attach, S.replyTo);
      S.draft = ''; S.attach = null; S.replyTo = null;
      M.render();
      focusInput();
    },
    // From the tutor: the consent sheet in screens-ask.js sends here.
    sendQ(i) { const m = S.chat[+i] || {}; M.addThread(m.q || 'I did not understand this part.', m.pid); M.back(); M.toast(S.offline ? 'Will be sent when you are online' : 'Sent to your teacher', ['Open chat', 'seeQ']); },
    seeQ() { M.go('teacher'); },
    helped(id) { thread(id).helped = true; M.render(); }
  });

})();
