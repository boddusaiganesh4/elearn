// The teacher's Messages screen: one chat per student, the whole-class messages, and writing to many at once.
// The names are sample names. The chapter lines quoted are the real ones. Nothing is sent anywhere.
(function () {
  const M = window.M;
  if (!M) return;
  const { D, ACT, app, esc, icon, I, T, toast, sheet, drawer } = M;

  Object.assign(I, {
    search: '<circle cx="11" cy="11" r="7"/><path d="m16.500 16.500 4 4"/>', clip: '<path d="M20 11l-8 8a5 5 0 0 1-7-7l9-9a3.500 3.500 0 0 1 5 5l-9 9a2 2 0 0 1-3-3l8-8"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.500h.010"/>', ticks: '<path d="m2 13 4 4 9-10M11 16l1 1 9-10"/>', edit: '<path d="m4 20 4-1L20 7l-3-3L5 16z"/>'
  });

  const CLASSES = { a: 'Class 6 – A', b: 'Class 6 – B' };
  const ROSTER = {
    a: ['Sai', 'Ganesh', 'Aarav Reddy', 'Diya Sharma', 'Meera Nair', 'Kabir Khan', 'Ananya Rao', 'Farhan Ali', 'Ishita Das', 'Rohan Patil', 'Nisha Verma', 'Arjun Singh',
      'Pooja Iyer', 'Vikram Joshi', 'Sana Sheikh', 'Nikhil Gupta', 'Kavya Menon', 'Aditya Kulkarni', 'Riya Bose', 'Imran Pasha', 'Sneha Pillai', 'Harsh Yadav', 'Tanvi Hegde', 'Manoj Kumar'],
    b: ['Lakshmi Devi', 'Joseph Mathew', 'Priyanka Sahu', 'Karthik Raja', 'Asha George', 'Sameer Mirza', 'Divya Shetty', 'Ravi Teja', 'Neha Agarwal', 'Suresh Naik',
      'Fatima Begum', 'Gaurav Jain', 'Keerthi Reddy', 'Mohan Lal', 'Swati Mishra', 'Yusuf Khan', 'Bhavya Rao', 'Deepak Sinha']
  };
  const HUES = ['#0b57d0', '#146c2e', '#9c4100', '#7a2fb3', '#00677d', '#b3261e'];
  const PEOPLE = {};
  Object.entries(ROSTER).forEach(([cls, names]) => names.forEach(name => {
    const id = name.split(' ')[0].toLowerCase() + (cls === 'b' ? '-b' : '');
    PEOPLE[id] = { id, name, cls, hue: HUES[Object.keys(PEOPLE).length % HUES.length], msgs: [], unread: 0, online: true, marked: [] };
  }));

  // d = days ago, at = the time on the clock. "s" is the student, "t" is the teacher.
  const s = (text, d, at, extra) => ({ from: 's', text, d, at, ...extra });
  const t = (text, d, at, extra) => ({ from: 't', text, d, at, state: 'got', ...extra });
  const give = (id, msgs, extra) => Object.assign(PEOPLE[id], { msgs }, extra);
  give('sai', [
    s('मैम, क्या लकड़ी के पार भी चुंबक असर करता है?', 2, '17:05', { para: 'p038' }),
    t('हाँ, करता है। लकड़ी बीच में रखकर दिक्सूचक की सुई देखो।', 2, '18:20'),
    s('देख लिया, सुई घूम गई!', 2, '19:02'),
    t('बहुत बढ़िया।', 2, '19:10'),
    s('मैम, दो चुंबक एक-दूसरे को दूर क्यों धकेलते हैं?', 0, '09:12', { para: 'p030', topic: 'repel' })
  ], { marked: ['p030'] });
  give('diya', [s('उत्तर ध्रुव और उत्तर ध्रुव पास लाएँ तो क्या होगा?', 0, '08:47', { para: 'p030', topic: 'repel' })], { unread: 1, marked: ['p030'] });
  give('aarav', [s('I did not understand why two magnets push away.', 1, '20:31', { para: 'p030', topic: 'repel' })], { unread: 1 });
  give('kabir', [s('दिक्सूचक की सुई हमेशा उत्तर की तरफ़ क्यों रुकती है?', 0, '07:58', { para: 'p020' })], { unread: 1 });
  give('ganesh', [
    s('मैम, क्या एल्युमिनियम चुंबक से चिपकता है?', 1, '16:40', { para: 'p010' }),
    t('नहीं। एल्युमिनियम अचुंबकीय है। यह भाग एक बार फिर पढ़ो।', 1, '17:02', { para: 'p010' })
  ]);
  give('meera', [
    s('क्या मेरे घर का फ्रिज भी चुंबक है?', 1, '15:11'),
    t('अच्छा सवाल! फ्रिज के दरवाज़े की रबर के अंदर चुंबक लगा होता है, इसलिए दरवाज़ा बंद रहता है।', 1, '15:40'),
    s('धन्यवाद मैम, समझ आ गया।', 1, '15:52')
  ], { done: true });
  give('ananya', [
    s('Can we make a magnet at home?', 3, '18:03', { para: 'p004' }),
    t('Yes. Stroke an iron needle with a magnet, always in the same direction. We will try it in class on Friday.', 3, '18:30', { state: 'sent' })
  ], { online: false });
  give('farhan', [s('मैम, अपना दिक्सूचक बनाने के लिए कौन सी सुई लें?', 1, '19:44', { para: 'p022' })], { unread: 1 });
  give('lakshmi-b', [s('मैम, लोडस्टोन क्या होता है?', 0, '10:05', { para: 'p004' })], { unread: 1, marked: ['p004'] });
  give('joseph-b', [
    s('Is a pencil box lid a magnet?', 2, '14:20'),
    t('The lid has a small magnet inside it. Test it with an iron pin.', 2, '14:55')
  ]);

  const NOTICES = {
    a: [t('कल एक छड़ चुंबक और एक लोहे की कील लेकर आना।', 1, '14:00', { got: 21 })],
    b: [t('शुक्रवार को चुंबक वाला प्रयोग करेंगे।', 3, '14:05', { got: 18 })]
  };

  const state = { sel: 'sai', filter: 'all', find: '', drafts: {}, side: 'about', aside: false, open: false, compose: null, everyone: false, fromAi: {} };
  const person = id => PEOPLE[id];
  const isClass = id => id.startsWith('all-');
  const waiting = p => !p.done && p.msgs.length && p.msgs[p.msgs.length - 1].from === 's';
  const talking = () => Object.values(PEOPLE).filter(p => p.msgs.length);
  const waitingCount = () => talking().filter(waiting).length;
  const stamp = m => -m.d * 1440 + Number(m.at.slice(0, 2)) * 60 + Number(m.at.slice(3));
  const last = p => p.msgs[p.msgs.length - 1];
  const DAYS = ['Today', 'Yesterday', 'Sunday', 'Saturday'];
  const day = d => DAYS[d] || `${d} days ago`;
  const short = d => (d === 0 ? '' : d === 1 ? 'Yesterday' : day(d).slice(0, 3));
  const initials = name => name.split(' ').map(w => w[0]).join('').slice(0, 2);
  const avatar = (p, cls = '') => `<span class="m-av ${cls}" style="--h:${p.hue}" aria-hidden="true">${initials(p.name)}</span>`;
  const classAvatar = cls => `<span class="m-av group" aria-hidden="true">6${cls.toUpperCase()}</span>`;
  const lineOf = pid => {
    const p = D.paragraphs.find(x => x.id === pid);
    return p ? p.sentences.map(id => T(`sentences/${id}/standard`, 'hi')).join(' ') : '';
  };
  const partOf = pid => {
    const p = D.paragraphs.find(x => x.id === pid);
    const page = D.pages.find(x => x.n === p?.page);
    return `Exploring Magnets · page ${page ? page.label : ''}`;
  };
  const clock = () => new Date().toTimeString().slice(0, 5);
  const draft = () => state.drafts[state.sel] || '';

  // ---------------------------------------------------------------- the list of chats
  function shown() {
    const want = state.find.trim().toLocaleLowerCase();
    return talking().filter(p => (state.filter === 'all' || (state.filter === 'waiting' && waiting(p)) || (state.filter === 'unread' && p.unread) || state.filter === p.cls)
      && (!want || p.name.toLocaleLowerCase().includes(want) || p.msgs.some(m => m.text.toLocaleLowerCase().includes(want))))
      .sort((a, b) => Number(!!waiting(b)) - Number(!!waiting(a)) || stamp(last(b)) - stamp(last(a)));
  }
  function row(p) {
    const m = last(p);
    return `<li><button data-act="mOpen" data-arg="${p.id}" aria-current="${state.sel === p.id}" class="m-row${p.unread ? ' unread' : ''}">
      ${avatar(p)}<span class="m-row-text"><span class="m-row-top"><b>${p.name}</b><time>${short(m.d) || m.at}</time></span>
      <span class="m-row-bottom"><span class="m-snip">${m.from === 't' ? 'You: ' : ''}${esc(m.text)}</span>${p.unread ? `<em>${p.unread}</em>` : waiting(p) ? '<i title="Waiting for your reply"></i>' : ''}</span>
      <small>${CLASSES[p.cls]}</small></span></button></li>`;
  }
  function classRow(cls) {
    const m = NOTICES[cls][NOTICES[cls].length - 1];
    return `<li><button data-act="mOpen" data-arg="all-${cls}" aria-current="${state.sel === 'all-' + cls}" class="m-row">
      ${classAvatar(cls)}<span class="m-row-text"><span class="m-row-top"><b>${CLASSES[cls]} · whole class</b><time>${short(m.d) || m.at}</time></span>
      <span class="m-row-bottom"><span class="m-snip">You: ${esc(m.text)}</span></span><small>${ROSTER[cls].length} students</small></span></button></li>`;
  }
  /** The same doubt from several students can be answered in one go. */
  function sameDoubt() {
    const who = talking().filter(p => waiting(p) && last(p).topic === 'repel');
    if (who.length < 2) return '';
    return `<button class="m-same" data-act="mSame">${icon('users')}<span><b>${who.length} students ask the same thing</b><small>Why do magnets push apart? Answer them together.</small></span>${icon('arrow')}</button>`;
  }
  function listInside() {
    const rows = shown();
    const classes = state.find ? [] : ['a', 'b'].filter(c => state.filter === 'all' || state.filter === c);
    return `${state.filter === 'all' && !state.find || state.filter === 'waiting' ? sameDoubt() : ''}
      <ul>${classes.map(classRow).join('')}${rows.map(row).join('')}</ul>
      ${rows.length || classes.length ? '' : `<p class="m-none">${state.filter === 'waiting' ? 'Nobody is waiting for a reply.' : 'Nothing found.'}</p>`}`;
  }
  function list() {
    const n = waitingCount();
    const unread = talking().filter(p => p.unread).length;
    const chip = (id, words) => `<button data-act="mFilter" data-arg="${id}" aria-pressed="${state.filter === id}">${words}</button>`;
    return `<section class="m-list" aria-label="Chats">
      <div class="m-list-head"><div class="m-title"><h1>Messages</h1><button class="primary" data-act="mCompose">${icon('edit')}New message</button></div>
        <label class="m-search">${icon('search')}<input id="m-find" type="search" placeholder="Search a student or a word" value="${esc(state.find)}" autocomplete="off"></label>
        <div class="m-filters">${chip('all', 'All')}${chip('waiting', `Waiting <em>${n}</em>`)}${chip('unread', `Unread <em>${unread}</em>`)}${chip('a', '6 A')}${chip('b', '6 B')}</div></div>
      <div class="m-scroll" id="m-rows">${listInside()}</div>
    </section>`;
  }

  // ---------------------------------------------------------------- one chat
  const quote = pid => `<button class="m-quote" data-act="mPara" data-arg="${pid}"><b>${icon('book')}${partOf(pid)}</b><span lang="hi">${esc(lineOf(pid))}</span></button>`;
  function bubbles(msgs, group) {
    let before = null;
    return msgs.map(m => {
      const sep = m.d !== before ? `<p class="m-day"><span>${day(m.d)}</span></p>` : '';
      before = m.d;
      const mark = m.from !== 't' ? '' : group
        ? `<span class="m-state">${icon('ticks')}On ${m.got} of ${ROSTER[group].length} phones</span>`
        : m.state === 'sent' ? `<span class="m-state wait">${icon('clock')}Sent · waits for their phone to be online</span>` : `<span class="m-state">${icon('ticks')}On their phone</span>`;
      return `${sep}<div class="m-msg ${m.from === 't' ? 'mine' : 'theirs'}">${m.para ? quote(m.para) : ''}<p lang="und">${esc(m.text)}</p>
        <small><time>${m.at}</time>${mark}${m.saved ? `<span class="m-state">${icon('tick')}Saved for everyone</span>` : ''}</small></div>`;
    }).join('');
  }
  function composer(p) {
    const group = !p;
    const asked = p && waiting(p);
    const quick = group ? ['कल की कक्षा के लिए पाठ पढ़कर आना।', 'आज का प्रश्नोत्तरी पूरा करो।'] : ['अच्छा सवाल!', 'यह भाग एक बार फिर पढ़ो।', 'कक्षा में मिलकर देखेंगे।'];
    return `<div class="m-compose">
      <div class="m-quick">${asked ? `<button class="soft" data-act="mSuggest">${icon('sparkle')}Suggest a reply from the chapter</button>` : ''}${quick.map(q => `<button data-act="mQuick" data-arg="${esc(q)}" lang="hi">${q}</button>`).join('')}</div>
      ${state.fromAi[state.sel] && draft() ? `<p class="m-ai">${icon('sparkle')}Written by AI from the chapter. Read it before you send.</p>` : ''}
      <div class="m-line">
        <button class="m-icon" data-act="mAttach" title="Point to a part of the chapter" aria-label="Point to a part of the chapter">${icon('clip')}</button>
        <textarea id="m-text" rows="1" placeholder="${group ? `Message to all of ${CLASSES[state.sel.slice(4)]}` : `Message ${p.name.split(' ')[0]}`}" aria-label="Message">${esc(draft())}</textarea>
        <button class="primary m-send" data-act="mSend" aria-label="Send" ${draft().trim() ? '' : 'disabled'}>${icon('send')}</button>
      </div>
      ${asked ? `<label class="m-also"><input type="checkbox" id="m-also" ${state.everyone ? 'checked' : ''}>Also save this answer in the chapter, so every student can find it in Ask without internet</label>` : ''}
    </div>`;
  }
  function thread() {
    if (isClass(state.sel)) {
      const cls = state.sel.slice(4);
      return `<section class="m-thread" aria-label="${CLASSES[cls]}">
        <header><button class="m-icon m-back" data-act="mList" aria-label="Back to the chats">${icon('back')}</button>${classAvatar(cls)}
          <div><h2>${CLASSES[cls]} · whole class</h2><p>${ROSTER[cls].length} students · they can reply to you privately, not to each other</p></div></header>
        <div class="m-msgs" id="m-msgs">${bubbles(NOTICES[cls], cls)}</div>${composer(null)}</section>`;
    }
    const p = person(state.sel);
    return `<section class="m-thread" aria-label="Chat with ${p.name}">
      <header><button class="m-icon m-back" data-act="mList" aria-label="Back to the chats">${icon('back')}</button>${avatar(p)}
        <div><h2>${p.name}</h2><p>${CLASSES[p.cls]} · Science${p.online ? '' : ' · phone is offline'}</p></div>
        ${waiting(p) ? `<button class="soft" data-act="mDone">${icon('tick')}No reply needed</button>` : ''}
        <button class="m-icon m-info" data-act="mAside" aria-pressed="${state.aside}" aria-label="About ${p.name}">${icon('info')}</button></header>
      <div class="m-msgs" id="m-msgs">${bubbles(p.msgs)}</div>${composer(p)}</section>`;
  }

  // ---------------------------------------------------------------- beside the chat
  function about() {
    if (isClass(state.sel)) {
      const cls = state.sel.slice(4);
      return `<h3>Students</h3><ul class="m-names">${ROSTER[cls].map((name, i) => `<li>${avatar({ name, hue: HUES[i % HUES.length] }, 'small')}${name}</li>`).join('')}</ul>`;
    }
    const p = person(state.sel);
    const others = talking().filter(x => x !== p && waiting(x) && last(x).topic && p.msgs.some(m => m.topic === last(x).topic));
    return `<div class="m-who">${avatar(p, 'big')}<b>${p.name}</b><small>${CLASSES[p.cls]}</small></div>
      <h3>Sentences they marked as confusing</h3>
      ${p.marked.length ? p.marked.map(quote).join('') : '<p class="m-note">None.</p>'}
      ${others.length ? `<h3>Asking the same thing</h3><ul class="m-names">${others.map(x => `<li>${avatar(x, 'small')}<button class="m-link" data-act="mOpen" data-arg="${x.id}">${x.name}</button></li>`).join('')}</ul>` : ''}
      <p class="m-note">${icon('lock')}You see only what the student sends. Study progress stays on their phone.</p>`;
  }
  function theirPhone() {
    const cls = isClass(state.sel) ? state.sel.slice(4) : person(state.sel).cls;
    const own = isClass(state.sel) ? [] : person(state.sel).msgs;
    const all = [...own, ...NOTICES[cls].map(m => ({ ...m, notice: true }))].sort((a, b) => stamp(a) - stamp(b));
    return `<div class="m-phone" lang="hi"><div class="m-phone-top"><b>Priya Menon</b><small>आपके शिक्षक</small></div>
      <div class="m-phone-msgs" id="m-phone-msgs"><p class="m-phone-pill" lang="en">Priya Menon sees your name and your messages. Your study progress stays on this phone.</p>
      ${all.map(m => `<p class="${m.from === 's' ? 'me' : ''}">${m.notice ? '<em lang="en">To the whole class</em>' : ''}${esc(m.text)}<small>${m.at}</small></p>`).join('')}</div>
      <div class="m-phone-line"><span>संदेश</span><i>${icon('send')}</i></div></div>`;
  }
  function aside() {
    const seg = (id, words) => `<button data-act="mSide" data-arg="${id}" aria-pressed="${state.side === id}">${words}</button>`;
    return `<aside class="m-aside" aria-label="About this chat">
      <div class="m-aside-top"><span class="seg">${seg('about', isClass(state.sel) ? 'Students' : 'About')}${seg('phone', 'Their phone')}</span>
        <button class="m-icon m-close" data-act="mAside" aria-label="Close">${icon('x')}</button></div>
      ${state.side === 'phone' ? theirPhone() : about()}</aside>`;
  }

  // ---------------------------------------------------------------- writing to many
  const chosen = () => Object.values(PEOPLE).filter(p => state.compose.picked[p.id]);
  /** A class whose every student is picked. */
  const wholeClass = cls => ROSTER[cls].length === chosen().filter(p => p.cls === cls).length;
  function sendWords() {
    const n = chosen().length;
    return n === 0 ? 'Choose who gets it' : n === 1 ? `Send to ${chosen()[0].name}` : `Send to ${n} students`;
  }
  function pickList() {
    const want = state.compose.find.trim().toLocaleLowerCase();
    return ['a', 'b'].map(cls => {
      const rows = Object.values(PEOPLE).filter(p => p.cls === cls && p.name.toLocaleLowerCase().includes(want));
      return rows.length ? `<h4>${CLASSES[cls]}</h4>${rows.map(p => `<label>${avatar(p, 'small')}<span>${p.name}</span><input type="checkbox" data-pick="${p.id}" ${state.compose.picked[p.id] ? 'checked' : ''}></label>`).join('')}` : '';
    }).join('') || '<p class="m-note">No student has that name.</p>';
  }
  function compose() {
    if (!state.compose) return '';
    const c = state.compose;
    return `<div class="modal"><div class="m-dialog" role="dialog" aria-modal="true" aria-labelledby="m-new">
      <div class="m-dialog-head"><h2 id="m-new">${c.same ? 'Answer them together' : 'New message'}</h2><button class="m-icon" data-act="mShut" aria-label="Close">${icon('x')}</button></div>
      <div class="m-dialog-body">
        <div class="m-pick">
          <div class="m-filters">${['a', 'b'].map(cls => `<button data-act="mAll" data-arg="${cls}" aria-pressed="${wholeClass(cls)}">All of ${CLASSES[cls].slice(6)} (${ROSTER[cls].length})</button>`).join('')}</div>
          <label class="m-search">${icon('search')}<input id="m-pick-find" type="search" placeholder="Find a student" value="${esc(c.find)}" autocomplete="off"></label>
          <div class="m-scroll" id="m-picks">${pickList()}</div>
        </div>
        <div class="m-write">
          <textarea id="m-new-text" rows="6" placeholder="Write your message" aria-label="Message">${esc(c.text)}</textarea>
          ${c.same ? `<p class="m-ai">${icon('sparkle')}Written by AI from the chapter. Read it before you send.</p>` : ''}
          <p class="m-note">${icon('lock')}Each student gets it in their own chat with you. They cannot see who else got it.</p>
          <button class="primary big" data-act="mSendNew" id="m-go" ${chosen().length && c.text.trim() ? '' : 'disabled'}>${icon('send')}<span>${sendWords()}</span></button>
        </div>
      </div></div></div>`;
  }

  // ---------------------------------------------------------------- drawing
  const inside = () => `${list()}${thread()}${aside()}${compose()}`;
  const rootClass = () => `msg-root${state.open ? ' in-chat' : ''}${state.aside ? ' with-aside' : ''}`;
  /** Draws the screen again, keeping the places the teacher had scrolled to and the box they were typing in. */
  function paint(toEnd) {
    const root = document.getElementById('msg-root');
    if (!root) return;
    const keep = ['m-rows', 'm-msgs', 'm-picks'].map(id => [id, document.getElementById(id)?.scrollTop]);
    const focus = document.activeElement?.id;
    root.className = rootClass();
    root.innerHTML = inside();
    keep.forEach(([id, y]) => { const x = document.getElementById(id); if (x && y !== undefined) x.scrollTop = y; });
    if (toEnd) toBottom();
    if (focus) document.getElementById(focus)?.focus();
    grow();
    const badge = document.getElementById('side-messages') || document.getElementById('side-waiting');
    if (badge) { badge.textContent = waitingCount(); badge.hidden = !waitingCount(); }
  }
  function toBottom() {
    ['m-msgs', 'm-phone-msgs'].forEach(id => { const x = document.getElementById(id); if (x) x.scrollTop = x.scrollHeight; });
  }
  function grow() {
    const x = document.getElementById('m-text');
    if (!x) return;
    x.style.height = 'auto';
    x.style.height = Math.min(140, x.scrollHeight + 2) + 'px';
  }
  const page = () => { setTimeout(() => { toBottom(); grow(); }, 0); return `<div id="msg-root" class="${rootClass()}">${inside()}</div>`; };

  const setDraft = text => { state.drafts[state.sel] = text; paint(); const x = document.getElementById('m-text'); if (x) { x.focus(); x.setSelectionRange(text.length, text.length); } };
  const REPEL = 'समान ध्रुव, यानी उत्तर और उत्तर या दक्षिण और दक्षिण, एक-दूसरे को दूर धकेलते हैं। इसे प्रतिकर्षण कहते हैं।';
  const SUGGEST = { repel: REPEL, p020: 'सुई खुद एक छोटा चुंबक है। वह खुलकर घूमती है और उसका लाल सिरा उत्तर दिखाता है।', p004: 'लोडस्टोन ऐसा पत्थर है जो लोहे को खींचता है। यह प्राकृतिक चुंबक है।', p022: 'लोहे की एक पतली सुई लो। यह भाग देखो, फिर कक्षा में साथ बनाएँगे।' };

  Object.assign(ACT, {
    mOpen(id) { state.sel = id; state.open = true; state.everyone = false; if (!isClass(id)) person(id).unread = 0; paint(true); },
    mList() { state.open = false; paint(); },
    mFilter(id) { state.filter = id; paint(); },
    mAside() { state.aside = !state.aside; paint(true); },
    mSide(id) { state.side = id; paint(true); },
    mDone() { person(state.sel).done = true; paint(); toast('Taken off the waiting list.'); },
    mQuick(text) { state.fromAi[state.sel] = false; setDraft(draft() ? `${draft()} ${text}` : text); },
    mSuggest() {
      const m = last(person(state.sel));
      state.fromAi[state.sel] = true;
      setDraft(SUGGEST[m.topic] || SUGGEST[m.para] || 'अच्छा सवाल! यह भाग एक बार फिर पढ़ो, फिर कक्षा में साथ देखेंगे।');
    },
    mPara(pid) {
      const p = D.paragraphs.find(x => x.id === pid);
      const pg = D.pages.find(x => x.n === p.page);
      sheet(partOf(pid), `<p lang="hi" style="font-size:1.05rem">${esc(lineOf(pid))}</p>${pg ? `<img src="book/${pg.image}" alt="Page ${pg.label} of the book">` : ''}`);
    },
    mAttach() {
      sheet('Point to a part of the chapter', `<div class="m-parts">${D.paragraphs.filter(p => p.kind === 'text').map(p => `<button data-act="mPin" data-arg="${p.id}"><small>${partOf(p.id)}</small><span lang="hi">${esc(lineOf(p.id))}</span></button>`).join('')}</div>`);
    },
    mPin(pid) { state.pin = pid; drawer.hidden = true; setDraft(draft() || 'यह भाग पढ़ो।'); toast(`${partOf(pid)} will go with your message.`); },
    mSend() {
      const text = draft().trim();
      if (!text) return;
      const at = clock();
      if (isClass(state.sel)) {
        NOTICES[state.sel.slice(4)].push({ from: 't', text, d: 0, at, got: 0, para: state.pin });
      } else {
        const p = person(state.sel);
        const saved = state.everyone && waiting(p);
        p.msgs.push({ from: 't', text, d: 0, at, state: p.online ? 'got' : 'sent', para: state.pin, saved });
        p.done = false;
        p.unread = 0;
      }
      state.pin = null;
      state.everyone = false;
      state.drafts[state.sel] = '';
      paint(true);
    },
    mCompose() { state.compose = { picked: {}, text: '', find: '' }; paint(); document.getElementById('m-pick-find').focus(); },
    mSame() {
      const picked = {};
      talking().filter(p => waiting(p) && last(p).topic === 'repel').forEach(p => { picked[p.id] = true; });
      state.compose = { picked, text: REPEL, find: '', same: true };
      paint();
    },
    mAll(cls) {
      const on = !wholeClass(cls);
      Object.values(PEOPLE).filter(p => p.cls === cls).forEach(p => { state.compose.picked[p.id] = on; });
      paint();
    },
    mShut() { state.compose = null; paint(); },
    mSendNew() {
      const to = chosen();
      const text = state.compose.text.trim();
      if (!to.length || !text) return;
      const at = clock();
      // A whole class goes into the class chat; anyone else gets it in their own.
      const whole = ['a', 'b'].filter(wholeClass);
      whole.forEach(cls => NOTICES[cls].push({ from: 't', text, d: 0, at, got: 0 }));
      const single = to.filter(p => !whole.includes(p.cls));
      single.forEach(p => { p.msgs.push({ from: 't', text, d: 0, at, state: p.online ? 'got' : 'sent' }); p.unread = 0; });
      state.sel = whole.length ? `all-${whole[0]}` : single[0].id;
      state.compose = null;
      state.open = true;
      paint(true);
      toast(to.length === 1 ? 'Sent.' : `Sent to ${to.length} students.`);
    }
  });

  document.addEventListener('input', e => {
    const x = e.target;
    if (x.id === 'm-text') { state.drafts[state.sel] = x.value; grow(); document.querySelector('.m-send').disabled = !x.value.trim(); }
    if (x.id === 'm-find') { state.find = x.value; document.getElementById('m-rows').innerHTML = listInside(); }
    if (x.id === 'm-pick-find') { state.compose.find = x.value; document.getElementById('m-picks').innerHTML = pickList(); }
    if (x.id === 'm-new-text') { state.compose.text = x.value; document.getElementById('m-go').disabled = !(chosen().length && x.value.trim()); }
  });
  document.addEventListener('change', e => {
    const x = e.target;
    if (x.id === 'm-also') state.everyone = x.checked;
    if (x.dataset?.pick) { state.compose.picked[x.dataset.pick] = x.checked; paint(); }
  });
  document.addEventListener('keydown', e => {
    if (e.target.id === 'm-text' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ACT.mSend(); }
    if (e.key === 'Escape' && state.compose) ACT.mShut();
  });

  M.messages = { page, waitingCount };
})();
