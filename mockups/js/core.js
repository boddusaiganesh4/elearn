// State, router, audio and small building blocks. Screens are in screens-*.js; wiring is in main.js.
(function () {
  const CH = window.CH;

  const fresh = () => ({
    chapter: 'food', recent: 'food', saved: {},   // the open chapter, the last one studied, and the rest
    pub: 'new', noClasses: false, notify: false,  // chapter 4: none (not published) | new | seen
    voiceHome: false,        // set by the teacher in the student's profile: the app opens on one big bubble
    tc: { modes: {}, screen: null, preset: null, notify: true },   // the teacher's website (teacher.html)
    lang: 'en', langs: ['en'],         // chapter language, and the ones saved on the phone
    ch2: 'started',          // the chapter card on Home: none | loading | ready | started
    ch2Pct: 0, audio2: true, update: false, loading: false,
    offline: false, four: false, share: true, contrast: false, calm: false, textSize: 1, spacing: 1,
    level: 'standard', compare: false, focus: false, focusAt: 1, ladder: 0, sel: null, returnTo: null, flashPara: null,
    step: { read: false, map: false, cards: false, quiz: false }, classId: 'c6',
    prefs: { newCards: 10, haptics: true, short: false, wifi: true, tutorWords: true, speed: 1, finger: true, measure: 1, comfort: false },
    tipsSeen: true, tip: 0, soonOpen: false,
    cards: { queue: null, at: 0, flipped: false, res: {}, again: {}, hist: [] },
    quiz: { queue: null, at: 0, pick: null, tries: 0, state: 'answer', hint: false, first: {} },
    review: { at: 0, pick: null, state: 'answer', flipped: false },
    words: ['chlorophyll'], wordFilter: 'all', wordSearch: '',
    map: { view: 'list', branch: null, open: ['root'], filter: 'all', test: false, shown: [], meanings: false, x: 26, y: 40, z: 1 },
    chat: [], askStyle: 'simple', asking: false, quoted: null,
    last: null,               // the practice used most recently
    part: 0,                  // the paragraph being read
    seq: 10, notes: [], draft: '', replyTo: null, attach: null, newFrom: null,   // chat with the teacher
    threads: [
      { id: 't1', ch: 'food', q: 'What does a leaf do at night?', status: 'answered', day: 'Yesterday', at: '17:40', seq: 1, replyDay: 'Today', replyAt: '09:12', rseq: 3, unread: true, about: 'p005',
        reply: 'There is no sunlight at night, so the leaf does not make food. In the next class we will see this with an experiment.' },
      { id: 't2', ch: 'food', q: 'How far is the leaf from the root?', status: 'sent', day: 'Yesterday', at: '18:05', seq: 2 }
    ],
    player: { i: -1, playing: false, speed: 1, repeat: false, follow: true, sleep: 'Off' },
    example: 1, listenQuiz: null
  });

  const S = fresh();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const icon = (name, size = 22) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${window.ICONS[name] || window.ICONS.study}"/></svg>`;

  // Chapter text: [[term-id|word]] becomes a tappable word.
  const rich = text => esc(text).replace(/\[\[([a-z0-9-]+)\|([^\]]*)\]\]/g, (_, id, w) => `<button class="word" data-sheet="word:${id}">${w}</button>`);
  const plain = text => text.replace(/\[\[[a-z0-9-]+\|([^\]]*)\]\]/g, '$1');
  // AI-written quiz text mentions internal ids such as "p002"; students never see them (plan B18).
  const clean = t => t.replace(/अनुच्छेद p\d{3}( और p\d{3})?/g, 'पाठ के इस हिस्से');

  const paras = () => CH.content.paragraphs;
  // A card or question may point at a part the teacher has shortened away, so look through all of them.
  const para = id => (CH.content.all || paras()).find(p => p.id === id);
  const sentences = () => paras().flatMap(p => p.sentences.map(s => ({ ...s, pid: p.id })));
  const paraText = (id, level = 'standard') => para(id).sentences.map(s => plain(s[level])).join(' ');
  const term = id => CH.glossary.terms.find(t => t.id === id);

  // ---------- router: #screen:arg~sheet:arg ----------
  let depth = (history.state && history.state.d) || 0;
  const route = () => {
    const [screen, sheet] = decodeURIComponent(location.hash.slice(1)).split('~');
    const [name, arg] = (screen || 'home').split(':');
    const [sn, sa] = (sheet || '').split(':');
    return { name, arg, screen: screen || 'home', sheet: sn || null, sheetArg: sa };
  };
  const render = () => window.APP && window.APP.render();
  const trail = [];   // the screen at each history depth
  const go = (to, replace) => {
    if (replace) history.replaceState({ d: depth, c: S.chapter }, '', '#' + to);
    else history.pushState({ d: ++depth, c: S.chapter }, '', '#' + to);
    trail[depth] = to;
    trail.length = depth + 1;
    render();
  };
  // Where Back leads, everywhere in the app:
  //  - Home is underneath everything. Subjects, Progress and You sit straight on it.
  //  - Inside a chapter, "Chapter" is underneath. Read and Ask sit on it, one at a time.
  let pending = null;
  const rewind = then => { if (depth > 0) { pending = then; history.go(-depth); } else then(); };
  // Rebuilds the screens under a page: Home (or sign-in) first, then the page, then its sheet.
  const startAt = (to, after) => rewind(() => {
    const root = to.startsWith('login') ? 'login' : 'home', [screen, sheet] = to.split('~');
    const chain = [root, screen !== root && screen, sheet && to].filter(Boolean);
    const last = chain.pop();
    trail.length = 0;
    chain.forEach((h, i) => { history[i ? 'pushState' : 'replaceState']({ d: i, c: S.chapter }, '', '#' + h); trail[i] = h; });
    depth = Math.max(0, chain.length - 1);
    go(last, !chain.length);
    if (after) after();
  });
  const tabGo = to => {
    window.M.tabbed = true;
    if (['home', 'subjects', 'progress', 'settings'].includes(to)) return startAt(to);
    const behind = trail.lastIndexOf(to, depth - 1);
    if (depth > 0 && behind >= 0) history.go(behind - depth);
    else go(to, !(route().screen === 'learn' && to !== 'learn'));
  };
  // The screen Back would lead to.
  const previous = () => (trail[depth - 1] || '').split('~')[0].split(':')[0];
  const back = () => {
    // A picked sentence is let go first.
    if (S.sel && route().name === 'read' && !route().sheet) { S.sel = null; return render(); }
    if (depth > 0) return history.back();
    const r = route();
    if (r.sheet) go(r.screen, true);
    else if (r.name === 'login') { if (r.arg) go('login', true); }
    else go('home', true);
  };
  // Only one sheet at a time: a second one replaces the first.
  const openSheet = s => go(route().screen + '~' + s, !!route().sheet);
  // Back also returns to the chapter that screen belonged to.
  window.addEventListener('popstate', () => {
    const st = history.state || {};
    depth = st.d || 0;
    if (pending) { const then = pending; pending = null; return then(); }
    if (st.c && window.M.useChapter) window.M.useChapter(st.c);
    render();
  });

  // ---------- audio: the recorded sentences from the chapter ----------
  const player = new Audio();
  const track = i => sentences()[i];
  const play = i => {
    const s = track(i);
    if (!s) { S.player.playing = false; render(); return; }
    S.player.i = i;
    S.player.playing = true;
    player.src = `audio/${CH.audioDir}${s.id}.${S.lang === 'en' ? 'en' : 'standard'}.opus`;
    player.playbackRate = S.player.speed;
    player.play().catch(() => { S.player.playing = false; render(); });
    render();
  };
  player.addEventListener('ended', () => {
    if (S.player.repeat) play(S.player.i);
    else if (S.player.i + 1 < sentences().length) play(S.player.i + 1);
    else { S.player.playing = false; render(); }
  });
  const audio = {
    play,
    toggle() {
      if (S.player.playing) { player.pause(); S.player.playing = false; render(); }
      else if (S.player.i >= 0 && player.src && !player.ended) { player.play().catch(() => {}); S.player.playing = true; render(); }
      else play(Math.max(0, S.player.i));
    },
    next() { play(Math.min(sentences().length - 1, S.player.i + 1)); },
    prev() { play(Math.max(0, S.player.i - 1)); },
    stop() { player.pause(); player.removeAttribute('src'); S.player.i = -1; S.player.playing = false; },
    speed() { const o = [0.75, 1, 1.25, 1.5]; S.player.speed = o[(o.indexOf(S.player.speed) + 1) % o.length]; player.playbackRate = S.player.speed; render(); }
  };

  // ---------- chapter language ----------
  const setLang = code => {
    audio.stop();
    S.lang = code;
    if (!S.langs.includes(code)) S.langs.push(code);
    if (code === 'en') S.ladder = 0;
    S.sel = null;
    window.setChapterLanguage(code);
  };
  // Marks text with the chapter language, for fonts, line height and screen readers.
  const lang = { toString: () => `lang="${S.lang}"` };
  const langName = () => CH.langs.find(l => l.code === S.lang).native;
  // The English name of a key word, when the chapter itself is not in English.
  const enName = t => t.localized.toLowerCase() === t.en ? '' : t.en;

  // ---------- layout pieces ----------
  const btnIcon = (ic, label, attrs, extra = '') => `<button class="iconbtn" ${attrs} aria-label="${label}">${ic === 'Aa' ? '<span class="aa">Aa</span>' : icon(ic)}${extra}</button>`;
  const more = sheetName => `<button class="iconbtn dots" data-sheet="${sheetName}" aria-label="More">${icon('more', 24)}</button>`;
  const top = (title, { actions = '', solo = true } = {}) =>
    `<div class="top ${solo ? 'solo' : ''}">${btnIcon('back', 'Back', 'data-back')}<h1>${title}</h1>${actions}</div>`;
  const unread = () => S.threads.filter(t => t.unread).length;
  // Two bottom bars with the voice bubble docked in the middle. Home is always the first button.
  const nav = (label, list, active) => {
    const b = ([r, ic, l]) => `<button data-tab="${r}" ${active === r ? 'aria-current="page"' : ''}><span class="ic">${icon(ic, 24)}</span>${l}${r === 'ask' && unread() ? `<span class="dotn">${unread()}</span>` : ''}</button>`;
    return `<nav class="tabs" aria-label="${label}">${list.slice(0, 2).map(b).join('')}<span class="dock" data-dock></span>${list.slice(2).map(b).join('')}</nav>`;
  };
  const tabs = active => nav('This chapter', [['home', 'home', 'Home'], ['learn', 'study', 'Chapter'], ['read', 'chapter', 'Read'], ['ask', 'ask', 'Ask']], active);
  const homeNav = active => nav('Main', [['home', 'home', 'Home'], ['subjects', 'subjects', 'Subjects'], ['progress', 'progress', 'Progress'], ['settings', 'user', 'You']], active);
  const practiceTop = (at, total, label = '') => `<div class="practice-top">${btnIcon('close', 'Close', 'data-back')}<div class="bar blue" role="progressbar" aria-valuenow="${at}" aria-valuemax="${total}" aria-label="Progress"><i style="width:${Math.round(at / total * 100)}%"></i></div><span>${label || `${Math.min(at + 1, total)} of ${total}`}</span></div>`;

  // ---------- the scene: a subject's sky and sea, with its drawing floating on the water ----------
  const wave = (cls, d) => `<svg class="wave ${cls}" viewBox="0 0 1200 60" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
  const BACK = 'M0 30Q150 2 300 30T600 30T900 30T1200 30V60H0z', FRONT = 'M0 30Q150 56 300 30T600 30T900 30T1200 30V60H0z';
  const picture = (art, share) => `<div class="sc-art" ${share ? `data-share="${share}"` : ''}>${window.LOOKS.draw(art)}</div>`;
  // sky: the words beside the drawing. sea: what to do next. Without a sea the page itself is the water.
  const scene = ({ look, art, share, sky, sea = '', cls = '' }) => `<section class="scene ${sea ? 'has-sea' : ''} ${cls}" style="${window.LOOKS.look(look)}">
      <div class="sc-sky"><i class="sc-sun"></i>${wave('back', BACK)}<div class="sc-words">${sky}</div>${picture(art, share)}${wave('front', FRONT)}</div>
      ${sea ? `<div class="sc-sea">${sea}</div>` : ''}</section>`;
  // Bar over a scene: see-through at first, solid once the scene has scrolled away.
  const over = (title, { actions = '', back = true, always = false } = {}) => `<div class="top over ${always ? 'always' : ''}">${back ? btnIcon('back', 'Back', 'data-back') : ''}<h2 class="bar-title">${title}</h2>${actions}</div>`;
  const ring = (part, { size = 56, w = 6, text = '', label = '' } = {}) => {
    const r = (size - w) / 2, len = 2 * Math.PI * r;
    return `<span class="ring" style="width:${size}px;height:${size}px" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><svg viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${w}"/>${part > 0 ? `<circle class="v" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${w}" stroke-dasharray="${len}" style="--len:${len};stroke-dashoffset:${len * (1 - Math.min(1, part))}"/>` : ''}</svg><b>${text}</b></span>`;
  };
  const chev = icon('chevron-right', 18);
  const item = (ic, title, sub, attrs, tone = 1, end = chev) =>
    `<button class="item" ${attrs}>${ic ? `<span class="tile-ic" style="--t:var(--a${tone})">${icon(ic)}</span>` : ''}<span class="grow"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span>${end}</button>`;
  const toggle = (title, sub, on, act) =>
    `<button class="item" role="switch" aria-checked="${on}" data-act="${act}"><span class="grow"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><span class="switch"></span></button>`;
  const seg = (options, value, act) => `<div class="seg">${options.map(([v, l]) => `<button aria-pressed="${String(v) === String(value)}" data-act="${act}" data-arg="${v}">${l}</button>`).join('')}</div>`;
  const sheet = (title, body) => `<div class="scrim" data-scrim><div class="sheet" role="dialog" aria-label="${esc(title)}"><div class="grab"></div><header><h2>${title}</h2>${btnIcon('close', 'Close', 'data-back')}</header><div class="in">${body}</div></div></div>`;
  const fromChapter = (pid, label = 'From the chapter') => `<button class="link" data-sheet="source:${pid}">${icon('chapter', 18)} ${label}</button>`;
  const prevBtn = (act, label) => `<button class="btn line prev" data-act="${act}" aria-label="${label}">${icon('back', 20)}<small>Previous</small></button>`;
  const mainBtn = (label, attrs, cls = '') => `<button class="btn block ${cls}" ${attrs}>${label}</button>`;

  let toastTimer;
  const toast = (msg, action) => {
    const app = document.querySelector('.app');
    app.querySelectorAll('.toast').forEach(t => t.remove());
    const el = document.createElement('div');
    el.className = 'toast';
    el.setAttribute('role', 'status');
    el.innerHTML = `<span>${msg}</span>${action ? `<button data-act="${action[1]}">${action[0]}</button>` : ''}`;
    app.appendChild(el);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.remove(), 3200);
  };

  window.M = {
    CH, S, fresh, setLang, lang, langName, enName, esc, icon, scene, over, ring, picture, rich, plain, clean, paras, para, paraText, sentences, term, audio,
    route, go, tabGo, startAt, back, previous, openSheet, render, top, tabs, homeNav, practiceTop, item, toggle, seg, sheet, btnIcon, more, fromChapter, mainBtn, prevBtn, toast, unread,
    screens: {}, sheets: {}, acts: {}
  };
})();
