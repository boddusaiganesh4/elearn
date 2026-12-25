// Progress, "You" (every settings page in one place) and sign-in.
(function () {
  const M = window.M;
  const { CH, S, icon, esc, item, toggle, seg, top, homeNav, mainBtn, btnIcon, scene, over, ring, screens, sheets, acts } = M;
  const { draw, look } = window.LOOKS;
  const chev = icon('chevron-right', 20);
  const head = (title, note = '') => `<div class="head"><h2>${title}</h2>${note ? `<span>${note}</span>` : ''}</div>`;

  // ---------- Progress ----------
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], MINUTES = [9, 0, 11, 12, 0, 0, 0], TODAY = 4;
  const weekChart = () => {
    const most = Math.max(...MINUTES), at = S.day === undefined ? 3 : S.day;
    return `<div class="chart" role="group" aria-label="Minutes studied each day this week">${MINUTES.map((m, i) => `<button data-act="day" data-arg="${i}" aria-pressed="${at === i}" aria-label="${DAYS[i]}: ${m} minutes" ${i > TODAY ? 'disabled' : ''}><b>${at === i ? `${m} min` : ''}</b><i style="height:${m ? Math.max(8, m / most * 92) : 4}px"></i><span>${DAYS[i]}</span></button>`).join('')}</div>`;
  };
  const chapterRow = id => {
    const st = M.peek(id), l = M.chapterLook(id), done = Object.values(st.step).filter(Boolean).length;
    const data = M.DATA[id], known = Object.values(st.cards.res).filter(r => r === 'know').length;
    const hard = data.toPractise.map(t => data.glossary.terms.find(x => x.id === t).localized).join(', ');
    return `<div class="card pcard"><button class="row" data-act="chapter" data-arg="${id}" style="${look(l.look)}"><span class="thumb" data-share="ch-${id}">${draw(l.art)}</span><span class="grow"><b>${M.titleOf(id)}</b><small>${l.at.sub.name}, ${known} of ${data.study.flashcards.length} cards known</small></span>${ring(done / 4, { text: `${done}/4`, label: `${done} of 4 steps done` })}</button>
      <div class="row foot-row"><span class="grow"><small>Needs practice</small>${hard}</span><button class="btn tonal small-btn" data-act="practiseTopics" data-arg="${id}">Practise</button></div></div>`;
  };
  screens.progress = () => {
    M.useChapter(S.recent);
    const known = Object.values(S.cards.res).filter(r => r === 'know').length, total = CH.study.flashcards.length;
    const ids = Object.keys(M.DATA).filter(id => id === 'food' || S.pub !== 'none' && M.peek(id).ch2 !== 'none').sort(id => id === S.recent ? -1 : 1);
    const stat = (n, l) => `<div><b>${n}</b><small>${l}</small></div>`;
    const results = [2, 3, 4, 5];
    return over('Progress', { back: false }) + `<div class="scroll" data-key="progress">
      ${scene({ look: 'app', art: 'peaks', cls: 'hero progress', sky: '<h1>32 minutes</h1><p>this week, on 3 days</p>', sea: weekChart() })}
      <div class="page stack">
        <div class="stats">${stat(24, 'questions practised')}${stat(S.words.length + 4, 'words saved')}${stat('11 min', 'listening')}</div>
        ${head('Chapters', `${ids.length} open`)}${ids.map(chapterRow).join('')}
        ${head('Quiz scores', 'right first time, of 6')}
        <div class="card"><div class="scores">${results.map((v, i) => `<div><b>${v}</b><i style="height:${v / 6 * 96}px"></i><span>${i === results.length - 1 ? 'Latest' : `Try ${i + 1}`}</span></div>`).join('')}</div></div>
        ${head('Memory')}
        <div class="list"><div class="item">${ring(known / total, { text: String(known), label: `${known} of ${total} cards` })}<span class="grow"><b>Likely remembered today</b><small>${known ? `About ${known} of ${total} cards. Practise to keep them.` : 'Practise some cards to see this.'}</small></span></div>
          <div class="item">${ring(3 / 4, { text: '3', label: '3 of 4 words' })}<span class="grow"><b>English words recognised</b><small>3 of 4 key words, from your quiz answers</small></span></div></div>
        <p class="small muted">${S.share ? 'Shared with your teacher without your name. Change this in You, Privacy and data.' : 'Only on this phone. Not shared with your teacher.'}</p>
      </div></div>` + homeNav('progress');
  };
  acts.day = i => { S.day = +i; M.render(); };
  acts.practiseTopics = id => { M.openChapter(id); M.startCards(CH.toPractise.map(t => 'term-' + t)); };

  // ---------- You ----------
  const LOOKS = [['system', 'Phone'], ['light', 'Light'], ['dark', 'Dark']];
  const themeNow = () => S.theme || document.documentElement.dataset.theme;
  const row = (ic, title, sub, to, tone) => item(ic, title, sub, `data-go="set:${to}"`, tone, chev);
  // The chapters really saved on this phone, for Storage and for the line under it on You.
  const onPhone = () => {
    const list = [['magnets', 5.8, '5.8 MB', 'sci'], ['food', .161, '161 KB', 'bio']].filter(([id]) => ['ready', 'started'].includes(M.peek(id).ch2));
    const mb = list.reduce((n, c) => n + c[1], 0);
    return { list, used: mb >= 1 ? `${Math.round(mb)} MB` : `${Math.round(mb * 1000)} KB`, count: `${list.length} chapter${list.length === 1 ? '' : 's'}` };
  };
  screens.settings = () => `<div class="top big"><h1>You</h1></div><div class="scroll stack" data-key="settings">
      <button class="profile" data-go="set:account" data-grow style="${look('app')}"><span class="avatar xl">KS</span><span class="grow"><b>Kabir Singh</b><small>Class 6 – A and Science Club</small></span>${icon('chevron-right', 24)}</button>
      ${head('Reading and study')}
      <div class="list">${row(themeNow() === 'light' ? 'sun' : 'moon', 'Appearance', { light: 'Light', dark: 'Dark', system: 'Same as the phone' }[themeNow()], 'look', 1)}
        ${row('text', 'Reading', `${['Small', 'Normal', 'Large', 'Largest'][S.textSize]} text`, 'reading', 5)}
        ${row('flashcards', 'Study and practice', `${S.prefs.newCards} new cards a day`, 'study', 3)}
        ${row('listen', 'Language and audio', `${M.langName()}, ${S.prefs.speed}× speed`, 'audio', 4)}</div>
      ${head('This phone')}
      <div class="list">${row('phone', 'Storage', `${onPhone().count}, ${onPhone().used}`, 'storage', 2)}
        ${row('privacy', 'Privacy and data', S.share ? 'Progress shared without your name' : 'Nothing shared', 'privacy', 1)}
        ${row('help', 'Help', 'How things work', 'help', 5)}</div>
    </div>` + homeNav('settings');

  const pick = (title, sub, attrs, value) => item('', title, sub, attrs, 1, `<b class="value">${value}</b>`);
  const flip = (title, sub, key) => toggle(title, sub, S.prefs[key], `pref" data-arg="${key}`);
  const group = (title, body) => `${head(title)}<div class="list">${body}</div>`;
  const segRow = (title, options, value, act) => `<div class="item col-item"><b>${title}</b>${seg(options, value, act)}</div>`;
  const PAGES = {
    look: ['Appearance', () => `<div class="themes" role="group" aria-label="Appearance">${LOOKS.map(([v, l]) => `<button data-act="theme" data-arg="${v}" aria-pressed="${themeNow() === v}"><span class="mini-phone ${v}"><i></i><em></em><em></em></span>${l}</button>`).join('')}</div>
      ${group('Comfort', toggle('High contrast', 'Plain black and white, stronger lines', S.contrast, 'contrast') + toggle('Calm mode', 'Nothing moves', S.calm, 'calm'))}`],
    reading: ['Reading', () => `<div class="card preview" style="line-height:${[1.55, 1.8, 2.2][S.spacing]}"><small>Preview</small><p ${M.lang}>${CH.extra[S.lang].sample}</p></div>
      ${group('Text', segRow('Text size', [[0, 'A−'], [1, 'A'], [2, 'A+'], [3, 'A++']], S.textSize, 'size') + segRow('Line spacing', [[0, 'Tight'], [1, 'Normal'], [2, 'Wide']], S.spacing, 'spacing') + segRow('Reading level', [['standard', 'Standard'], ['simple', 'Simple']], S.level, 'level'))}
      ${group('Help while reading', toggle('Focus reading', 'One paragraph bright, the rest dimmed', S.focus, 'focus') + flip('Dyslexia comfort', 'Wider letters and words', 'comfort') + (S.lang === 'en' ? '' : item('', 'English help', S.ladder ? `Level ${S.ladder}` : 'Off', 'data-sheet="english"')))}`],
    study: ['Study and practice', () => group('Daily practice', segRow('New cards a day', [[5, '5'], [10, '10'], [20, '20']], S.prefs.newCards, 'newCards') + flip('Short sessions', 'At most 10 cards at a time', 'short') + toggle('Four choices on flashcards', 'Again, Hard, Good, Easy instead of two', S.four, 'four') + flip('Small vibration', 'When you answer', 'haptics'))],
    audio: ['Language and audio', () => group('Language', item('', 'Chapter language', '', 'data-sheet="language"', 1, `<b class="value">${M.langName()}</b>`) + pick('App language', '', 'data-act="soonNote"', 'English')) + group('Audio', pick('Speed', '', 'data-act="prefSpeed"', `${S.prefs.speed}×`) + flip('Download on Wi-Fi only', 'Saves mobile data', 'wifi'))],
    storage: ['Storage', () => {
      const { list: on, used, count } = onPhone();
      return `<div class="card"><div class="row"><b class="grow">${used} used by eLearn</b><small class="muted">${count}</small></div><div class="split" aria-hidden="true">${on.map(c => `<i style="flex:${Math.max(.6, c[1])};${look(c[3])}"></i>`).join('')}</div></div>
      ${on.length ? group('Chapters on this phone', on.map(([id, , size]) => { const l = M.chapterLook(id); return `<div class="item"><span class="thumb" style="${look(l.look)}">${draw(l.art)}</span><span class="grow"><b>${M.titleOf(id)}</b><small>${size}, works without internet</small></span>${btnIcon('trash', `Delete ${M.titleOf(id)}`, `data-act="askDelete" data-arg="${id}"`)}</div>`; }).join('')) : '<p class="muted">No chapters are saved on this phone.</p>'}`;
    }],
    privacy: ['Privacy and data', () => group('Sharing', toggle('Share progress with my teacher', 'Your name is not sent', S.share, 'shareToggle')) + `<p class="small muted">Questions go to your teacher only after you agree each time.</p>` + group('Your progress', item('download', 'Save a copy', 'Keep it safe before changing phones', 'data-act="soonNote"', 2) + item('upload', 'Load a copy', 'From another phone', 'data-act="soonNote"', 1)) + group('Start again', item('trash', 'Erase my progress', 'Chapters stay. This cannot be undone.', 'data-sheet="erase"', 6))],
    account: ['Account', () => `<div class="who-card"><span class="avatar xl">KS</span><b class="big">Kabir Singh</b><span class="muted">Class 6 – A and Science Club</span></div>
      ${group('Sign in', pick('Email', '', 'data-act="soonNote"', 'kabir@school.example') + item('key', 'Change password', '', 'data-act="soonNote"', 1) + flip('Open with fingerprint', 'On this phone', 'finger'))}
      ${group('Classes', item('classes', 'Class 6 – A', '5 subjects, Priya Menon', 'data-go="subjects:c6"', 1) + item('dna', 'Science Club', '1 subject, Priya Menon', 'data-go="subjects:club"', 4) + item('plus', 'Join a class', 'With your teacher’s code', 'data-sheet="join"', 2))}
      <button class="btn line block" data-act="signOut">${icon('logout')} Sign out</button>`],
    help: ['Help', () => group('How things work', [['How do I study a chapter?', 'Follow the path: read, look at the mind map, practise cards, take the quiz. You can open any step at any time.'], ['What is the round bubble?', 'It opens your subjects by voice and plays audio lessons. Tap it anywhere. Drag it if you want it somewhere else.'], ['Does it work without internet?', 'Yes. A chapter you downloaded keeps working, with its audio and saved answers.'], ['Who sees my questions?', 'Only your teacher, and only after you agree. Your name is not sent.']].map(([q, a], i) => `<button class="item" data-act="helpOpen" data-arg="${i}" aria-expanded="${S.help === i}"><span class="grow"><b>${q}</b>${S.help === i ? `<p>${a}</p>` : ''}</span><span class="turn ${S.help === i ? 'on' : ''}">${icon('down')}</span></button>`).join(''))]
  };
  screens.set = id => {
    const [title, body] = PAGES[id] || PAGES.look;
    return top(title, { solo: false }) + `<div class="scroll stack" data-key="set-${id}">${body()}</div>` + homeNav('settings');
  };
  sheets.erase = () => ['Erase your progress?', `<p>Your cards, quiz scores and saved words are removed from this phone. Chapters stay.</p>${mainBtn('Erase', 'data-act="eraseAll"', 'danger')}${mainBtn('Keep it', 'data-back', 'line')}`];
  Object.assign(acts, {
    theme(v) { S.theme = v; M.setTheme(v === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : v); M.render(); },
    pref(k) { S.prefs[k] = !S.prefs[k]; M.render(); },
    newCards(n) { S.prefs.newCards = +n; M.render(); },
    prefSpeed() { const o = [0.75, 1, 1.25, 1.5]; S.prefs.speed = o[(o.indexOf(S.prefs.speed) + 1) % o.length]; M.render(); },
    four() { S.four = !S.four; M.render(); },
    shareToggle() { S.share = !S.share; M.render(); },
    helpOpen(i) { S.help = S.help === +i ? null : +i; M.render(); },
    askDelete(id) { M.useChapter(id); M.openSheet('delete'); },
    soonNote() { M.toast('This mockup only shows the page.'); },
    eraseAll() { S.step = { read: false, map: false, cards: false, quiz: false }; S.cards = M.fresh().cards; S.quiz = M.fresh().quiz; M.back(); M.toast('Your progress was erased'); }
  });

  // ---------- sign in ----------
  const G = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.500 12.200c0-.800-.100-1.500-.200-2.200H12v4.300h5.900a5 5 0 0 1-2.200 3.300v2.700h3.600c2.100-1.900 3.200-4.700 3.200-8.100z"/><path fill="#34A853" d="M12 23c3 0 5.500-1 7.300-2.700l-3.600-2.700c-1 .700-2.300 1.100-3.700 1.100-2.900 0-5.300-1.900-6.200-4.500H2.100v2.800A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.800 14.200a6.600 6.600 0 0 1 0-4.300V7.100H2.100a11 11 0 0 0 0 9.900z"/><path fill="#EA4335" d="M12 5.400c1.600 0 3.100.600 4.200 1.600l3.200-3.200A11 11 0 0 0 2.100 7.100l3.700 2.800C6.700 7.300 9.100 5.400 12 5.400z"/></svg>';
  const MS = '<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path fill="#f25022" d="M0 0h9.500v9.500H0z"/><path fill="#7fba00" d="M10.500 0H20v9.500h-9.500z"/><path fill="#00a4ef" d="M0 10.500h9.500V20H0z"/><path fill="#ffb900" d="M10.500 10.500H20V20h-9.500z"/></svg>';
  screens.login = arg => {
    const forgot = arg === 'forgot';
    return `<div class="scroll" data-key="login">${scene({ look: 'app', art: 'book', cls: 'hero login', sky: `<span class="brand">${window.BRAND} eLearn</span>` })}
      <div class="page stack login"><h1>${forgot ? 'Forgot your password?' : 'Welcome back'}</h1><p class="muted">${forgot ? 'We will email you a link to choose a new one.' : 'Sign in with the account your school gave you.'}</p>
        <label>Email<input class="input" type="email" placeholder="name@school.example" autocomplete="off"></label>
        ${forgot ? mainBtn('Send the link', 'data-act="soonNote"') + '<button class="link" data-back>Back to sign in</button>'
          : `<label>Password<input class="input" type="password" placeholder="Your password" autocomplete="off"></label><button class="link end" data-go="login:forgot">Forgot password?</button>
        ${mainBtn('Sign in', 'data-act="signIn"')}<div class="or"><span>or</span></div>
        <div class="pair2"><button class="btn line" data-act="signIn">${G} Google</button><button class="btn line" data-act="signIn">${MS} Microsoft</button></div>
        <p class="small muted tc">No account? Ask your teacher.</p>`}
      </div></div>`;
  };
  acts.signIn = () => M.startAt('home');
  acts.signOut = () => M.startAt('login');
})();
