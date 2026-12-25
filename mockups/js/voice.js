// The voice bubble: tap it anywhere, swipe through subjects and chapters, listen, and talk to the tutor.
// One scene throughout: an object floats on a sea, and the sea moves with how loud the voice really is.
// Nothing here uses the microphone or the internet: what the student "says" is picked or typed.
(function () {
  const STUDENT = 'Kabir';
  const M = window.M, S = M.S, esc = M.esc, icon = M.icon;
  const { SUBJECTS, ART } = window.VOICE, LESSON = window.LESSON, WHO = LESSON.people;
  const LEVELS = window.VOICE_LEVELS || {};
  const device = document.querySelector('.device'), app = document.querySelector('.app');
  const q = (s, el = layer) => el.querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const calm = () => S.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- the pieces on the page ----------
  const layer = document.createElement('section');
  layer.className = 'voice';
  layer.setAttribute('role', 'dialog');
  layer.setAttribute('aria-label', 'Voice');
  layer.innerHTML = `<div class="v-sun"></div><canvas class="back"></canvas><div class="v-objs"></div><div class="v-duo" aria-hidden="true">${Object.entries(WHO).map(([k, w]) => `<div class="v-face" data-who="${k}" style="--who:${w.colour}">${w.art}</div>`).join('')}</div><canvas class="front"></canvas><div class="v-body"></div>
    <div class="v-ui"><div class="gap"></div><div class="v-top"></div><div class="v-sky"></div><div class="v-panel"></div><div class="v-dock"></div><div class="gap"></div></div>
    <div class="v-ear" aria-live="polite"></div>`;
  const bubble = document.createElement('button');
  bubble.className = 'vb';
  bubble.innerHTML = '<canvas width="480" height="480"></canvas>';
  const ring = Object.assign(document.createElement('i'), { className: 'vb-ring' });
  const label = Object.assign(document.createElement('div'), { className: 'vb-label' });
  const gate = document.createElement('section');   // the fingerprint, before anything else
  gate.className = 'v-gate'; gate.hidden = true;
  device.append(layer, bubble, ring, label, gate);
  const ui = q('.v-ui'), panel = q('.v-panel'), sky = q('.v-sky'), topBar = q('.v-top'), ear = q('.v-ear');
  const back = q('.back'), front = q('.front'), body = q('.v-body'), sun = q('.v-sun');
  let W = 452, H = 985, sb = 52, nb = 48;

  // ---------- state ----------
  const V = {
    open: false, mode: 'subjects', sub: 0, c: 0, last: {}, ear: false, state: 'idle',   // idle | listening | thinking | speaking
    got: {}, dl: null, home: null, resume: false, ask: null,
    plain: false                                // read the chapter sentence by sentence, as when there is no audio lesson yet
  };
  const T = { you: '', ans: '', on: 0, note: null, chips: [], pending: null };
  const sub = () => SUBJECTS[V.sub], chap = () => sub().chapters[V.c];
  const RANK = { home: 0, subjects: 1, chapters: 2, player: 3, tutor: 4 };
  const outer = () => RANK[V.mode] < 2;         // home and subjects share one row of drawings
  const items = () => (outer() ? SUBJECTS : sub().chapters);
  const at = () => (outer() ? V.sub : V.c);
  const away = ch => ch.away && !V.got[ch.id];
  let ticket = 0;                               // anything waiting is dropped when the student moves on
  const later = (fn, ms) => { const mine = ticket; setTimeout(() => { if (mine === ticket) fn(); }, ms); };

  // ---------- springs ----------
  const sp = (v, k = 190, d = 24) => ({ v, to: v, s: 0, k, d });
  const spring = { pos: sp(0, 150, 21), open: sp(0, 90, 19), water: sp(560, 120, 19), x: sp(226, 210, 23), y: sp(800, 210, 23), size: sp(68, 240, 21), tutor: sp(0, 130, 20),
    duo: sp(0, 120, 18), core: sp(226, 70, 17), priya: sp(0, 170, 17), ravi: sp(0, 170, 17) };
  const step = dt => {
    for (const a of Object.values(spring)) {
      if (calm()) { a.v = a.to; a.s = 0; continue; }
      for (let i = 0; i < 4; i++) { a.s += ((a.to - a.v) * a.k - a.s * a.d) * dt / 4; a.v += a.s * dt / 4; }
    }
  };

  // ---------- small sounds ----------
  let ac;
  const chime = (notes, { gap = .085, vol = .13, type = 'sine', len = .34 } = {}) => {
    try {
      ac = ac || new AudioContext();
      if (ac.state === 'suspended') ac.resume();
      notes.forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * gap;
        o.type = type; o.frequency.value = f;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len);
        o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len + .02);
      });
    } catch { /* no sound is fine */ }
  };
  const SOUND = {
    page: () => chime([523, 659, 784]), listen: () => chime([659, 988], { gap: .11 }), tick: () => chime([1180], { vol: .05, len: .07 }),
    shut: () => chime([659, 440]), sent: () => chime([784, 1047, 1319], { gap: .07 }), edge: () => chime([150], { vol: .2, len: .16, type: 'triangle' }), heard: () => chime([880], { vol: .08, len: .16 }),
    tune: () => chime([392, 523, 659, 784, 1047], { gap: .13, vol: .1, len: .7 }), think: () => chime([587, 740], { gap: .2, vol: .07, len: .6 })
  };

  // ---------- the app's own voice: an English voice on this computer, never an online one ----------
  const synth = window.speechSynthesis;
  let talk = null;
  const voice = () => {
    const local = (synth ? synth.getVoices() : []).filter(v => v.localService && /^en/i.test(v.lang));
    return local.find(v => /IN$/i.test(v.lang)) || local.find(v => /US$/i.test(v.lang)) || local[0];
  };
  const hush = () => { if (talk) { clearTimeout(talk.timer); talk = null; } if (synth) synth.cancel(); };
  const say = (text, { word, done, rate = 1, who } = {}) => {
    hush();
    const words = [...text.matchAll(/\S+/g)], me = talk = { pulse: 0, started: false };
    const finish = () => { if (talk !== me) return; talk = null; if (V.state === 'speaking') mood('idle'); if (word) word(words.length); if (done) done(); };
    const hit = i => { if (talk !== me) return; me.started = true; me.pulse = 1; if (word) word(i + 1); };
    // Without a voice on this computer the words still light up in time.
    const silent = (i = 0) => { if (talk !== me) return; if (i >= words.length) return finish(); hit(i); me.timer = setTimeout(() => silent(i + 1), (110 + words[i][0].length * 48) / rate); };
    mood('speaking');
    const v = (who && synth && synth.getVoices().find(x => x.localService && x.name.includes(who === 'ravi' ? 'Ravi' : 'Heera'))) || voice();
    if (!v) return silent();
    const u = me.u = new SpeechSynthesisUtterance(text);
    Object.assign(u, { voice: v, lang: v.lang, rate });
    u.onstart = () => { me.started = true; };
    u.onboundary = e => { if (e.name && e.name !== 'word') return; let i = 0; while (i + 1 < words.length && words[i + 1].index <= e.charIndex) i++; hit(i); };
    u.onend = u.onerror = finish;
    setTimeout(() => { if (talk === me) synth.speak(u); }, 45);
    me.timer = setTimeout(() => { if (talk === me && !me.started) { u.onend = u.onerror = null; synth.cancel(); silent(); } }, 2500);
  };
  const mood = s => { V.state = s; if (V.mode === 'tutor' && V.open) drawTop(); if (V.ear) { const p = q('.v-state', ear); if (p) p.lastChild.textContent = s === 'thinking' ? 'One moment' : 'Listening'; } };

  // ---------- the chapter player ----------
  const rec = new Audio();
  // A chapter with an audio lesson has parts (topics), and plays one part at a time. "side" is the simpler explanation, heard in between.
  const P = { id: null, lines: [], i: 0, playing: false, rate: 1, whole: [], began: 0, place: {}, parts: null, part: 0, side: null, wait: null };
  const guess = text => [...text.matchAll(/\S+/g)].flatMap(([w], k) => Array.from({ length: Math.round(3 + w.length * 1.15) }, (_, i, a) => { const n = Math.round(3 + w.length * 1.15); return i === n - 1 ? .1 : Math.sin((i + .6) / n * Math.PI) * (.62 + .38 * Math.abs(Math.sin(k * 2.3 + w.length))); }));
  const lessonOf = ch => (!V.plain && ch.real && ch.real === LESSON.chapter ? LESSON : null);
  const spokenLines = list => list.filter(l => !l.gone).map(l => ({ text: l.text, key: l.edited ? null : 'lesson/' + l.id, who: l.who, kind: l.kind, pause: l.pause || 0 }));
  const linesOf = ch => {
    if (lessonOf(ch)) return LESSON.parts.flatMap(p => timed(spokenLines(p.lines)));
    return timed(ch.real ? M.DATA[ch.real].content.paragraphs.flatMap(p => p.sentences).map(s => ({ text: M.plain(s.standard), key: M.DATA[ch.real].audioDir + s.id })) : (ch.lines || []).map(text => ({ text })));
  };
  const timed = list => list.map(l => {
      const lv = l.key && LEVELS[l.key];
      const env = lv ? [...lv].map(x => (x.charCodeAt(0) - 97) / 25) : guess(l.text);
      let end = env.length; while (end > 1 && env[end - 1] < .1) end--;
      const voiced = env.length / 20, pause = l.pause || 0;     // the silence for an answer is part of the lesson's length
      return { text: l.text, who: l.who, kind: l.kind, pause, src: lv ? `audio/${l.key}.en.opus` : null, env: pause ? [...env, ...new Array(pause * 20).fill(0)] : env, voiced, dur: voiced + pause, spoken: end / 20 };
    });
  const load = ch => {
    if (P.id === ch.id) return;
    P.id = ch.id; P.side = P.wait = null;
    P.parts = lessonOf(ch) ? LESSON.parts : null;
    if (P.parts) { const at_ = P.place[ch.id] || { part: 0, i: 0 }; return fillPart(at_.part, at_.i); }
    fill(linesOf(ch), P.place[ch.id] || 0);
  };
  const fill = (lines, i) => {
    P.lines = lines; P.i = Math.min(i, Math.max(0, lines.length - 1)); P.bars = null;
    P.whole = P.lines.flatMap(l => l.env);
    let t = 0; P.lines.forEach(l => { l.from = t; t += l.dur; }); P.total = t || 1;
  };
  const fillPart = (n, i = 0) => { P.part = n; P.side = P.wait = null; fill(timed(spokenLines(P.parts[n].lines)), i); };
  const inLine = () => { const l = P.lines[P.i]; if (!l) return 0; if (P.wait) return l.dur - Math.min(l.pause, P.wait.left); return l.src ? rec.currentTime : P.playing ? Math.min(l.dur, (performance.now() - P.began) / 1000 * P.rate) : 0; };
  const start = (i, from = 0) => {
    const l = P.lines[i];
    if (!l) return finished();
    const fresh = P.i !== i;
    P.i = i; P.playing = true; P.wait = null;
    if (!P.parts) P.place[P.id] = i; else if (!P.side) P.place[P.id] = P.part || i ? { part: P.part, i } : 0;
    P.began = performance.now();
    if (l.src) {
      hush(); mood('speaking');
      rec.src = l.src; rec.playbackRate = P.rate; if (from) rec.currentTime = from;
      rec.play().catch(() => { if (P.playing && P.i === i && V.open) { P.playing = false; drawPlay(); } });
    } else { rec.pause(); say(l.text, { rate: P.rate, who: l.who, done: () => { if (P.playing) after(); } }); }
    drawCap(fresh); drawPlay(); drawDock();
  };
  // After a question the lesson waits, so the listener can answer.
  const after = () => {
    const l = P.lines[P.i];
    if (!l.pause) return start(P.i + 1);
    P.wait = { left: l.pause, of: l.pause }; mood('idle'); SOUND.think(); drawCap(); drawPlay(); drawDock();
  };
  const answerNow = () => { if (P.wait) start(P.i + 1); };
  const moreTime = () => { if (!P.wait) return; P.wait.left = P.wait.of = P.wait.left + 8; SOUND.tick(); if (!P.playing) resume(); };
  // Moving between the topics of one chapter.
  const topic = n => {
    if (!P.parts) return;
    if (n < 0 || n >= P.parts.length) { SOUND.edge(); if (!P.playing) say(`That is the ${n < 0 ? 'first' : 'last'} topic.`); return; }
    ticket++; pause(); hush(); fillPart(n); SOUND.page(); drawTopic(true); drawCap(true); later(() => start(0), 260);
  };
  const sayAgain = () => { ticket++; hush(); SOUND.tick(); start(Math.max(0, P.i - 1)); };
  const explain = () => {
    const other = P.parts && P.parts[P.part].again;
    if (!other || !other.length) { SOUND.edge(); return say('There is nothing more to explain here.', { done: () => { if (P.playing) start(P.i); } }); }
    const from = P.side ? P.side.i : P.i;
    ticket++; pause(); hush(); P.wait = null; P.side = { i: from }; fill(timed(spokenLines(other)), 0); SOUND.page(); drawTopic(true); drawCap(true); later(() => start(0), 260);
  };
  rec.addEventListener('ended', () => { if (P.playing) after(); });
  const pause = () => { if (!P.playing) return; P.playing = false; rec.pause(); hush(); mood('idle'); drawPlay(); };
  const resume = () => { const l = P.lines[P.i]; if (!l) return; if (P.wait) { P.playing = true; drawPlay(); drawDock(); return; } if (l.src && rec.src.endsWith(l.src) && !rec.ended) { P.playing = true; hush(); mood('speaking'); rec.play().catch(() => {}); drawPlay(); } else start(P.i); };
  const toggle = () => { if (P.playing) { SOUND.shut(); pause(); } else resume(); };
  const restart = () => { SOUND.page(); if (P.parts) { pause(); fillPart(0); drawTopic(true); drawCap(true); } say('From the start.', { done: () => start(0) }); };
  const finished = () => {
    if (P.side) { const i = P.side.i; fillPart(P.part, i); SOUND.page(); drawTopic(true); drawCap(true); return later(() => start(i), 420); }
    if (P.parts && P.part < P.parts.length - 1) { fillPart(P.part + 1); drawTopic(true); drawCap(true); return later(() => { if (P.playing) start(0); }, 700); }
    P.playing = false; P.place[P.id] = 0; if (P.parts) { fillPart(0); drawTopic(true); } P.i = 0; drawCap(true); drawPlay();
    const next = sub().chapters[V.c + 1];
    SOUND.page();
    later(() => say(`That is the end of ${chap().title}. ${next ? `Swipe right for ${next.title}, or double tap to hear it again.` : 'Double tap to hear it again.'}`), 420);
  };
  const seek = f => {
    const t = clamp(f, 0, .999) * P.total;
    const i = P.lines.findIndex(l => t < l.from + l.dur);
    start(i, P.lines[i].src ? Math.min(t - P.lines[i].from, P.lines[i].voiced - .1) : 0);
  };

  // ---------- moving between places ----------
  const deck = () => (outer() ? 'S' : 'C' + V.sub);
  const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
  const show = (mode, { s = V.sub, c, quiet, said } = {}) => {
    ticket++; pause(); hush();
    V.ear = false; V.dl = null; V.ask = null; drawEar();
    const was = V.open ? deck() : null, deeper = RANK[mode] > RANK[V.mode];
    V.sub = s; V.c = c ?? (V.last[s] || 0); V.mode = mode;
    if (mode === 'player' || mode === 'tutor') V.last[s] = V.c;
    if (deck() !== was) { spring.pos.v = spring.pos.to = at(); spring.pos.s = 0; drawObjects(was, deeper); } else spring.pos.to = at();
    spring.tutor.to = mode === 'tutor' || mode === 'home' ? 1 : 0;
    if (!V.open) opened();
    mood('idle'); paint(true);
    if (quiet) return;
    SOUND.page();
    later(() => announce(true, said), 380);
  };
  const START = 'Tap anywhere to start.';
  const announce = (arrived, said = '') => {
    if (V.mode === 'home') {
      const news = S.threads.some(x => x.unread) ? 'You have a new reply from your teacher. ' : '';
      return say(`${said || 'Home. '}${news}${START}`, { done: () => later(() => say(START), 9000) });   // one reminder, then quiet
    }
    if (V.mode === 'subjects') say(`${arrived ? 'Subjects. ' : ''}${sub().name}, ${V.sub + 1} of ${SUBJECTS.length}.`);
    else if (V.mode === 'chapters') say(`${arrived ? `${sub().name}. ` : ''}Chapter ${chap().n}. ${chap().title}${arrived ? `, ${V.c + 1} of ${sub().chapters.length}` : ''}.${away(chap()) ? ' Not downloaded.' : ''}`);
    else if (V.mode === 'player') {
      if (away(chap())) return say(`${chap().title} is not downloaded. Tap to download it.`);
      if (P.parts && !P.place[P.id] && !said) { SOUND.tune(); return later(() => start(0), 900); }     // the lesson says its own title
      const where = P.parts && P.part ? ` ${P.parts[P.part].title}.` : '';
      say(said || `${P.place[P.id] ? 'Carrying on with' : 'Playing'} ${chap().title}.${where}`, { done: () => start(P.i) });
    }
  };
  const move = d => {
    const n = at() + d;
    ticket++;
    if (n < 0 || n >= items().length) {
      SOUND.edge(); spring.pos.to = at(); spring.pos.s += d * 1.6;
      if (V.mode === 'player' && P.playing) return;
      return say(`That is the ${d > 0 ? 'last' : 'first'} ${V.mode === 'subjects' ? 'subject' : 'chapter'}.`);
    }
    if (V.mode === 'player') { pause(); V.c = n; V.last[V.sub] = n; V.dl = null; spring.pos.to = n; SOUND.page(); paint(); later(() => announce(true), 420); return; }
    if (V.mode === 'subjects') V.sub = n; else V.c = n;
    spring.pos.to = n; SOUND.tick(); hush(); paint(); later(() => announce(), 140);
  };
  const enter = () => { if (V.mode === 'subjects') show('chapters'); else if (V.mode === 'chapters') show('player', { c: V.c }); else if (away(chap())) download(); else toggle(); };
  const download = () => {
    if (V.dl) return;
    if (S.offline) return say('You need the internet to download this chapter.');
    const id = chap().id, t0 = performance.now(), ms = 2600;
    SOUND.page(); say('Downloading.');
    V.dl = { p: 0 }; paint();
    const tickDl = () => {
      if (!V.dl || chap().id !== id || !V.open) return;
      V.dl.p = Math.min(1, (performance.now() - t0) / ms);
      const el = q('.v-title p', panel); if (el) el.textContent = `Downloading, ${Math.round(V.dl.p * 100)}%`;
      if (V.dl.p < 1) return setTimeout(tickDl, 60);
      V.got[id] = true; V.dl = null; paint(true); SOUND.sent(); later(() => announce(true), 500);
    };
    tickDl();
  };
  const goBack = () => {
    if (V.ear) return cancelEar();
    if (V.mode === 'home') return SOUND.edge();
    if (V.mode === 'tutor') return leaveTutor();
    if (V.mode === 'player') return show('chapters', { c: V.c });
    if (V.mode === 'chapters') return show('subjects');
    leave();
  };
  // For a student with Voice home, leaving goes to the big bubble; for everyone else, back to the app.
  const leave = () => (S.voiceHome ? show('home') : close());
  const opened = () => {
    V.open = true; layer.classList.add('on'); device.classList.add('v-on'); app.inert = true;
    M.audio.stop(); tip(false); spring.open.to = 1;
  };
  const close = (now, talking) => {
    if (now) unlocked();
    if (!V.open) return;
    ticket++; pause(); if (!talking) hush(); V.open = false; V.ear = false; drawEar(); app.inert = false; device.classList.remove('v-on');
    spring.open.to = 0; if (!talking) mood('idle'); bubbleName();
    if (now) { spring.open.v = 0; layer.classList.remove('on'); } else SOUND.shut();
  };

  // ---------- what is on the screen ----------
  const ico = (name, act, name2, cls = 'v-ico', more = '') => `<button class="${cls}" data-v="${act}" aria-label="${name2}" ${more}>${icon(name, 26)}</button>`;
  const PLAY = ["M8 4.5 L14 8.4 L14 15.6 L8 19.500 Z M13.900 8.300 L19.500 12 L19.500 12 L13.900 15.700 Z", "M7 5 L10.500 5 L10.500 19 L7 19 Z M13.500 5 L17 5 L17 19 L13.500 19 Z"];
  const stateWord = { idle: 'Ready', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking' };
  const skip = (act, name, d) => `<button class="v-side quiet" data-v="${act}" aria-label="${name}"><svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></button>`;
  const drawTop = () => {
    if (V.mode === 'home') { topBar.innerHTML = `<p>${window.BRAND ? `<span class="v-brand">${window.BRAND} eLearn</span>` : 'eLearn'}</p>`; return; }
    const inside = V.mode !== 'subjects';
    const [a, b] = V.mode === 'subjects' ? ['Class 6 – A', 'Choose a subject'] : V.mode === 'chapters' ? [sub().name, 'Choose a chapter'] : V.mode === 'player' ? [chap().title, `${sub().name} · Chapter ${chap().n}`] : [`Tutor: ${stateWord[V.state]}`, chap().title];
    topBar.innerHTML = `${inside ? ico('back', 'back', 'Back') : '<span style="width:52px"></span>'}<p>${esc(a)}<small>${esc(b)}</small></p>${S.voiceHome ? ico('home', 'close', 'Home') : ico('close', 'close', 'Close voice')}`;
  };
  const titles = i => {
    const x = items()[i];
    if (V.mode === 'subjects') return [`Subject ${i + 1} of ${SUBJECTS.length}`, x.name, `${count(x.chapters.length, 'chapter')} · ${x.book}`, `Open ${x.name}`];
    const mins = x.real ? Math.round(linesOf(x).reduce((n, l) => n + l.dur, 0) / 60) + ' minutes' + (lessonOf(x) ? ' with Priya and Ravi' : '') : 'Short sample';
    return [`Chapter ${x.n} of ${items().length}`, x.title, away(x) ? 'Not downloaded' : P.place[x.id] ? `Carry on, ${mins}` : mins, away(x) ? 'Download' : 'Listen'];
  };
  let shown = -1;
  const drawTitle = i => {
    shown = i;
    const [a, b, c2, go] = titles(i), el = q('.v-title', panel);
    if (!el) return;
    el.innerHTML = `<small>${a}</small><h2 class="${b.length > 16 ? 'long' : ''}">${esc(b)}</h2><p>${c2}</p>`;
    const btn = q('.v-go', panel); if (btn) btn.textContent = go;
    q('[data-v="prev"]', panel)?.setAttribute('aria-disabled', i === 0);
    q('[data-v="next"]', panel)?.setAttribute('aria-disabled', i === items().length - 1);
  };
  const paint = arrive => {
    drawTop();
    layer.classList.toggle('is-home', V.mode === 'home');
    const lesson = V.mode === 'player' && !away(chap()) && lessonOf(chap());
    layer.classList.toggle('has-lesson', !!lesson);
    q('.v-dock').style.height = V.mode === 'tutor' ? '22px' : V.mode === 'home' ? '34px' : '';
    const pair = (mid) => `<div class="v-row">${ico('chevron-left', 'prev', 'Previous', 'v-side')}${mid}${ico('chevron-right', 'next', 'Next', 'v-side')}</div>`;
    if (V.mode === 'home') panel.innerHTML = `<div class="v-hello"><h2>Tap anywhere to start</h2><p>Good afternoon, ${STUDENT}</p></div>`;
    else if (V.mode === 'tutor') { panel.innerHTML = '<div class="v-talk" aria-live="polite"></div><div class="v-row"><button class="v-go" data-v="mic"></button></div>'; drawTalk(); }
    else if (V.mode === 'player' && !away(chap())) {
      load(chap());
      const p = PLAY[P.playing ? 1 : 0];
      panel.innerHTML = `${lesson ? '<div class="v-topic"></div>' : ''}<div class="v-cap"></div>
        <div class="v-scrub" role="slider" tabindex="0" aria-label="Place in the chapter" aria-valuemin="0" aria-valuemax="100"><canvas></canvas></div><div class="v-time"><span></span><span></span></div>
        <div class="v-ctrl"><button class="v-side quiet" data-v="restart" aria-label="Start this chapter again"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5v5h5 M4.600 10a8 8 0 1 1-.4 4.500"/></svg></button>
        ${lesson ? skip('prev', 'Previous chapter', 'M17 6l-7 6 7 6zM7 6v12') : ico('chevron-left', 'prev', 'Previous chapter', 'v-side')}<button class="v-play" data-v="play"><svg class="v-count" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/><circle class="left" cx="50" cy="50" r="47" pathLength="100"/></svg><svg width="40" height="40" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.200" stroke-linejoin="round"><path d="${p}"/></svg></button>${lesson ? skip('next', 'Next chapter', 'M7 6l7 6-7 6zM17 6v12') : ico('chevron-right', 'next', 'Next chapter', 'v-side')}
        <button class="v-side quiet" data-v="speed" aria-label="Speed">${P.rate}×</button></div>`;
      if (lesson) drawTopic();
      drawCap(true); drawPlay();
    } else {
      const i = at();
      panel.innerHTML = `<div class="v-title"></div>${pair('<button class="v-go" data-v="open"></button>')}<p class="v-hint">Swipe right for next, left for previous</p>`;
      drawTitle(clamp(Math.round(spring.pos.v), 0, items().length - 1)); if (arrive) drawTitle(i);
      if (V.dl) { q('.v-go', panel).textContent = 'Downloading'; q('.v-title p', panel).textContent = `Downloading, ${Math.round(V.dl.p * 100)}%`; }
    }
    if (arrive && !calm()) [...panel.children].forEach((el, i) => el.animate([{ opacity: 0, translate: '0 34px' }, { opacity: 1, translate: '0 0' }], { duration: 520, delay: 70 + i * 60, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' }));
    drawDock(); measure(); bubbleName();
  };
  const spans = text => text.split(/\s+/).map(w => `<i>${esc(w)}</i>`).join(' ');
  const drawCap = fresh => {
    const box = q('.v-cap', panel), l = P.lines[P.i];
    if (box && l && (fresh || !box.firstChild)) box.innerHTML = `${l.who ? '<b class="v-who"></b>' : ''}<p class="${l.text.length > (l.who ? 130 : 105) ? 'longer' : l.text.length > (l.who ? 85 : 105) ? 'long' : ''}" ${l.who ? `data-who="${l.who}"` : ''}>${spans(l.text)}</p>`;
    const who = box && l && box.querySelector('.v-who');
    if (!who) return;
    who.style.setProperty('--who', P.wait ? '#fff' : WHO[l.who].colour);
    who.textContent = P.wait ? 'Your turn to think' : WHO[l.who].name;
    box.classList.toggle('is-wait', !!P.wait);
  };
  // Which topic this is, with one mark for each part of the lesson.
  const drawTopic = turn => {
    const box = q('.v-topic', panel); if (!box || !P.parts) return;
    const n = P.parts.length, one = P.parts[P.part], number = P.part === 0 ? 'The start' : P.part === n - 1 ? 'Last part' : `Topic ${P.part} of ${n - 2}`;
    box.innerHTML = `${ico('chevron-left', 'topicBack', 'Previous topic', 'v-ico', `aria-disabled="${P.part === 0}"`)}<p><small>${P.side ? 'Explaining it another way' : number}</small>${esc(one.title)}</p>${ico('chevron-right', 'topicNext', 'Next topic', 'v-ico', `aria-disabled="${P.part === n - 1}"`)}
      <div class="v-parts" aria-hidden="true">${P.parts.map((p, i) => `<i class="${i < P.part ? 'done' : i === P.part ? 'now' : ''}"></i>`).join('')}</div>`;
    if (turn && !calm()) box.querySelector('p').animate([{ opacity: 0, translate: '0 14px' }, { opacity: 1, translate: '0 0' }], { duration: 420, easing: 'cubic-bezier(.2,.9,.25,1)' });
  };
  // The two buttons beside the bubble. While the lesson waits for an answer they change.
  const drawDock = () => {
    const dock = q('.v-dock'), on = V.mode === 'player' && P.parts && !away(chap()) && V.open;
    const key = !on ? '' : P.wait ? 'wait' : P.parts[P.part].again?.length ? 'both' : 'one';
    if (dock.dataset.key === key) return;
    dock.dataset.key = key;
    const b = (act, text, off) => `<button class="v-help" data-v="${act}" ${off ? 'aria-disabled="true"' : ''}>${text}</button>`;
    dock.innerHTML = !on ? '' : P.wait ? b('more', 'More time') + b('ready', 'Hear the answer') : b('sayAgain', 'Repeat') + b('explain', 'Explain again', key === 'one');
  };
  const drawPlay = () => {
    const b = q('.v-play', panel); if (!b) return;
    b.classList.toggle('is-on', P.playing); b.setAttribute('aria-label', P.playing ? 'Pause' : 'Play');
    b.querySelector('path').style.d = `path("${PLAY[P.playing ? 1 : 0]}")`;
    bubbleName();
  };
  const drawObjects = (was, deeper) => {
    const box = q('.v-objs'), old = [...box.children], fresh = document.createElement('div');
    fresh.innerHTML = items().map(x => `<div class="v-obj">${ART[x.art]}</div>`).join('');
    fresh.style.cssText = 'position:absolute;inset:0;transform-origin:50% 40%';
    box.append(fresh); V.objs = [...fresh.children];
    if (!was || calm()) return old.forEach(o => o.remove());
    // Going in: the subject opens towards you and its chapters rise out of it. Going back: the reverse.
    old.forEach(o => { o.animate([{ scale: 1, opacity: 1 }, { scale: deeper ? 1.9 : .3, opacity: 0 }], { duration: 340, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }).onfinish = () => o.remove(); });
    fresh.animate([{ scale: deeper ? .2 : 1.7, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 620, delay: 90, easing: 'cubic-bezier(.2,1.2,.3,1)', fill: 'backwards' });
  };
  const bubbleName = () => {
    const names = { idle: 'Tap to speak', listening: 'Stop listening', thinking: 'Thinking', speaking: 'Stop and speak' };
    bubble.setAttribute('aria-label', V.open && V.mode === 'home' ? 'Start. Choose a subject' : V.open ? names[V.state] : 'Listen: open subjects by voice');
    label.textContent = V.open && !V.ear && V.mode !== 'tutor' && V.mode !== 'home' ? 'Tap to speak' : '';
  };
  const measure = () => {
    W = device.clientWidth; H = device.clientHeight;
    sb = document.querySelector('.statusbar').offsetHeight; nb = document.querySelector('.sysnav').offsetHeight;
    const gaps = ui.querySelectorAll('.gap'); gaps[0].style.height = sb + 'px'; gaps[1].style.height = nb + 'px';
    V.big = Math.min(W * .8, (panel.offsetTop - sb - 60) * .8, 360);
    if (V.open) spring.water.to = V.mode === 'home' ? panel.offsetTop - V.big * .2 : panel.offsetTop + (layer.classList.contains('has-lesson') ? -24 : 2);
    label.style.top = H - nb - 25 + 'px';
  };

  // ---------- listening for a command ----------
  const chips = list => `<div class="v-chips">${list.map((t, i) => `<button class="v-chip ${/^(Yes|Send it)/.test(t) ? 'main' : ''}" style="animation-delay:${i * 45}ms" data-hear="${esc(t)}">${esc(t)}</button>`).join('')}</div>`;
  const typeBox = id => `<form class="v-type" data-type><input id="${id}" aria-label="Type what you would say" placeholder="Or type what you would say" autocomplete="off"></form>`;
  const could = () => (V.ask ? ['Yes', 'No'] : V.mode === 'subjects' ? ['Open Mathematics', 'Open Exploring Magnets', 'Open tutor', S.voiceHome ? 'Open the full app' : 'Help'] : V.mode === 'chapters' ? ['Open chapter 4', 'Open subjects', 'Open tutor', 'Help'] : P.parts ? (P.wait ? ['More time', 'Hear the answer', 'I did not understand', 'Open tutor'] : ['Continue', 'Next topic', 'Repeat', 'I did not understand', 'Open topic 4', 'Open tutor']) : ['Continue', 'Open subjects', 'Open chapters', 'Next chapter', 'Start again', 'Open tutor']);
  const drawEar = () => {
    ear.classList.toggle('on', V.ear); ear.inert = !V.ear; ui.inert = V.ear;
    if (!V.ear) return;
    ear.innerHTML = `<div><span class="v-state">${icon('voice', 18)}<span>Listening</span></span><p class="v-heard"><span class="ask">${V.ask ? esc(V.ask.text) : 'Say where to go'}</span></p></div>
      <div class="v-say"><p>Mockup: pick what the student says</p>${chips(could())}${typeBox('v-say')}</div>`;
    ear.style.paddingTop = sb + 28 + 'px'; q('.v-say', ear).style.paddingBottom = nb + 18 + 'px';
    // The bubble comes forward into the space between the words and the choices.
    const from = ear.firstChild.offsetTop + ear.firstChild.offsetHeight, to = q('.v-say', ear).offsetTop;
    V.gap = { y: (from + to) / 2, size: clamp((to - from) * .78, 72, 184) };
  };
  const openEar = () => { V.resume = V.resume || P.playing; pause(); hush(); ticket++; V.ear = true; mood('listening'); drawEar(); SOUND.listen(); bubbleName(); };
  const shutEar = () => { V.ear = false; drawEar(); bubbleName(); };
  const cancelEar = () => { shutEar(); V.ask = null; SOUND.shut(); mood('idle'); if (V.resume) later(resume, 200); V.resume = false; };
  // The words arrive one at a time, as speech does.
  let hearing = 0;
  const hear = text => {
    if (V.state === 'thinking' || !text.trim()) return;
    ticket++; hush(); mood('listening');
    const words = text.trim().split(/\s+/), tutor = V.mode === 'tutor';
    if (tutor) { T.you = ''; T.ans = ''; T.note = T.pending ? T.note : null; T.chips = []; drawTalk(); }
    const box = tutor ? null : q('.v-heard', ear); if (box) box.innerHTML = '';
    words.forEach((w, i) => later(() => {
      hearing = 1;
      if (box) box.insertAdjacentHTML('beforeend', `<span>${esc(w)}</span> `); else { T.you += (i ? ' ' : '') + w; drawTalk(); }
    }, 90 + i * 165));
    later(() => { SOUND.heard(); mood('thinking'); }, 260 + words.length * 165);
    later(() => { if (tutor) answer(text); else { shutEar(); mood('idle'); command(text); } }, (tutor ? (S.offline ? 650 : 1350) : 780) + words.length * 165);
  };

  const norm = t => t.toLowerCase().replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
  const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, first: 1, second: 2, third: 3 };
  const find = said => {
    const n = said.match(/chapter (\w+)/), num = n && (+n[1] || NUM[n[1]]);
    if (num) { const c = sub().chapters.findIndex(x => x.n === num); return c >= 0 ? { s: V.sub, c, score: 1 } : null; }
    const want = said.replace(/\b(open|play|go|to|the|read|chapter|subject|start|please|i|want|listen)\b/g, ' ').split(' ').filter(w => w.length > 1);
    const near = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.slice(0, 4)) || b.startsWith(a.slice(0, 4))));
    let best = null;
    const rate = (name, hit) => { const have = norm(name).split(' ').filter(w => !/^(the|of|and|in|on|to|a)$/.test(w)); const same = want.filter(w => have.some(h => near(h, w))).length; const score = want.length ? same / want.length * .75 + same / have.length * .25 : 0; if (score && (!best || score > best.score)) best = { ...hit, score, name }; };
    SUBJECTS.forEach((x, s) => { rate(x.name, { s }); if (s === 1) rate('Maths', { s }); x.chapters.forEach((y, c) => rate(y.title, { s, c })); });
    return best;
  };
  const goTo = hit => (hit.c == null ? show('chapters', { s: hit.s }) : show('player', { s: hit.s, c: hit.c }));
  const command = text => {
    const t = norm(text), on = V.resume; V.resume = false;
    if (V.ask) { const hit = V.ask.hit; V.ask = null; if (/^(yes|yeah|ok)/.test(t)) return goTo(hit); return say('All right. Tap the bubble and say it again.'); }
    const playing = V.mode === 'player' && !away(chap()), lesson = playing && P.parts;
    if (lesson) {
      const word = t.match(/^(?:open |go to |play )?topic (\w+)$/), num = word && (+word[1] || NUM[word[1]]);
      if (/did ?n.?t understand|did not (understand|get)|do ?n.?t understand|do not understand|explain|another way|simpler/.test(t)) return explain();
      if (/more time|wait|not ready/.test(t) && P.wait) { moreTime(); return resume(); }
      if (/answer|ready|i know/.test(t) && P.wait) return answerNow();
      if (/next (topic|part)/.test(t)) return topic(P.part + 1);
      if (/(previous|last) (topic|part)/.test(t)) return topic(P.part - 1);
      if (num) return num < P.parts.length - 1 ? topic(num) : say(`This chapter has ${P.parts.length - 2} topics.`, { done: on ? resume : null });
      if (/(which|what) topic|where am i/.test(t)) return say(`This is ${P.part && P.part < P.parts.length - 1 ? `topic ${P.part} of ${P.parts.length - 2}, ` : ''}${P.parts[P.part].title}.`, { done: resume });
      if (/repeat|say (that|it) again|hear (that|it) again|what did/.test(t)) return sayAgain();
    }
    if (/tutor/.test(t)) return enterTutor();
    if (/teacher|repl(y|ies)|message/.test(t)) return say('For your teacher, say open tutor first.');
    if (/\bsubjects?\b/.test(t) && !/\bscience\b/.test(t)) return show('subjects');
    if (/\bchapters\b|chapter list/.test(t)) return show('chapters', { c: V.c });
    if (/help|what can i/.test(t) && lesson) return say('You can say: next topic, previous topic, repeat, explain again, start again, open subjects, or open tutor.', { done: on ? resume : null });
    if (/help|what can i/.test(t)) return say('You can say: open subjects, open chapters, open a chapter by its name, continue, or open tutor.');
    if (/full app|standard/.test(t)) { say('Opening the full app. Tap the bubble to come back.'); return close(false, true); }
    if (/^(close|exit|stop listening|home|go home|open home)/.test(t)) return leave();
    if (/\bnext\b/.test(t)) return move(1);
    if (/previous|\blast chapter/.test(t)) return move(-1);
    if (/^(back|go back)/.test(t)) return goBack();
    if (playing) {
      if (/again|start over|restart|repeat|beginning/.test(t)) return restart();
      if (/faster/.test(t)) return speed(1); if (/slower/.test(t)) return speed(-1);
      if (/pause|^stop|wait/.test(t)) return say('Paused.');
      if (/continue|resume|carry on|^play$/.test(t)) return resume();
    }
    const hit = find(t);
    if (hit && hit.score >= .6) return goTo(hit);
    if (hit && hit.score >= .3) { V.ask = { text: `Did you mean ${hit.name}?`, hit }; return say(V.ask.text, { done: openEar }); }
    say('Sorry, I did not catch that. Say open subjects, open chapters, or open tutor.', { done: on ? resume : null });
  };
  const speed = d => {
    const o = [.75, 1, 1.25, 1.5]; P.rate = o[d === 'cycle' ? (o.indexOf(P.rate) + 1) % 4 : clamp(o.indexOf(P.rate) + d, 0, 3)];
    rec.playbackRate = P.rate; const b = q('[data-v="speed"]', panel); if (b) b.textContent = P.rate + '×';
    if (d !== 'cycle') say(`Speed ${P.rate}.`, { done: resume }); else if (P.playing && !P.lines[P.i].src) start(P.i);
  };

  // ---------- the tutor: the only place that would use Gemini ----------
  const TEACHER = 'Priya Menon';
  const ideas = () => (chap().real ? ['Why do two North poles push apart?', 'How does a compass work?'] : [chap().qa[0]]);
  const usual = () => [ideas()[0], 'Tell my teacher I did not understand this part', 'Did my teacher reply?'];
  const enterTutor = () => {
    Object.assign(T, { you: '', ans: '', note: null, pending: null, chips: [] });
    show('tutor', { c: V.c, quiet: true });
    SOUND.page();
    later(() => reply(S.offline ? 'There is no internet. I can read saved answers from this chapter, and keep a message for your teacher.' : `Tutor is open for ${chap().title}. Ask me anything, or message your teacher.`, { chips: usual() }), 420);
  };
  const leaveTutor = () => show('player', { c: V.c, said: `Back to ${chap().title}.` });
  const drawTalk = () => {
    const box = q('.v-talk', panel); if (!box) return;
    const quiet = V.state === 'listening' || V.state === 'thinking';
    const busy = V.state === 'speaking' || quiet;
    box.innerHTML = `${T.you ? `<p class="you">${esc(T.you)}</p>` : ''}${T.ans ? `<p class="ans ${T.ans.length > 110 ? 'long' : ''}">${spans(T.ans)}</p>` : ''}
      ${T.note ? `<div class="v-note"><small>${esc(T.note.top)}</small><b>${esc(T.note.text)}</b></div>` : ''}
      ${T.chips.length ? chips(T.chips) + typeBox('v-ask') : V.state === 'listening' && !T.you ? chips(T.saved || usual()) + typeBox('v-ask') : ''}`;
    lit(T.on);
    const b = q('.v-go', panel); if (b) b.textContent = busy ? 'Stop' : 'Tap to speak';
    measure();
  };
  const lit = n => { T.on = n; panel.querySelectorAll('.ans i').forEach((el, i) => el.classList.toggle('on', i < n)); };
  const reply = (text, { chips: c = [], note = T.note, done } = {}) => {
    Object.assign(T, { ans: text, on: 0, note, chips: c, saved: c.length ? c : null });
    say(text, { word: lit, done: () => { drawTalk(); if (done) done(); } });
    drawTalk();
  };
  const tidy = m => { const t = m.trim().replace(/^[,: ]+/, ''); return t.charAt(0).toUpperCase() + t.slice(1).replace(/\bi\b/g, 'I') + (/[.?!]$/.test(t) ? '' : '.'); };
  const draft = m => { T.pending = { kind: 'send', text: tidy(m) }; reply(`Your message says: ${T.pending.text} Shall I send it?`, { note: { top: `To ${TEACHER}`, text: T.pending.text }, chips: ['Yes, send it', 'Change it', 'No'] }); };
  const send = text => {
    const id = M.addThread(text), th = S.threads.find(x => x.id === id);
    if (chap().real) th.ch = chap().real;
    T.pending = null; SOUND.sent();
    q('.v-note', panel)?.classList.add('gone');
    later(() => reply(S.offline ? 'Saved. It will go to your teacher when you are online.' : 'Sent to your teacher.', { note: null, chips: usual() }), calm() ? 50 : 640);
  };
  const answer = text => {
    const t = norm(text), wait = T.pending;
    if (/^(close|leave|exit)\b|go back|back to|^open (chapters|subjects)/.test(t)) return /subjects/.test(t) ? show('subjects') : /open chapters/.test(t) ? show('chapters', { c: V.c }) : leaveTutor();
    if (wait && wait.kind === 'record') { T.pending = null; return draft(text); }
    if (wait) {
      if (/^(yes|yeah|ok|send)/.test(t)) return wait.kind === 'send' ? send(wait.text) : draft(wait.text);
      if (/change|again|wrong/.test(t)) { T.pending = { kind: 'record' }; return reply('All right. Say the message again.', { note: null, chips: ['Please explain magnetic poles once more in class'] }); }
      T.pending = null;
      if (/^no/.test(t)) return reply('All right, I did not send it.', { note: null, chips: usual() });
    }
    const m = text.match(/^\s*(?:please\s+)?(?:tell|ask|message|send(?: a)?(?: message)?(?: to)?)\s+(?:to\s+)?(?:my\s+|the\s+)?teacher\b(?:\s+that\b)?(.*)$/i);
    if (m || /message/.test(t)) { if (m && m[1].trim()) return draft(m[1]); T.pending = { kind: 'record' }; return reply('What should I tell your teacher?', { note: null, chips: ['I did not understand magnetic poles'] }); }
    if (/repl(y|ies|ied)|did .*teacher|teacher .*(answer|say|said)/.test(t)) return replies();
    const d = chap().real ? M.DATA[chap().real] : null, low = text.toLowerCase();
    const hit = d ? d.match.find(([keys]) => keys.some(k => low.includes(k))) : chap().qa[1].some(k => low.includes(k));
    const says = hit && (d ? M.plain(d.qa.items.find(i => i.id === hit[1]).answer || d.qa.items.find(i => i.id === hit[1]).a || '') : chap().qa[2]);
    if (says) return reply((S.offline ? 'From your saved answers. ' : '') + says, { note: null, chips: [ideas()[1] || ideas()[0], 'Tell my teacher I did not understand this part', 'Did my teacher reply?'] });
    T.pending = { kind: 'offer', text };
    reply(`${S.offline ? 'I cannot find that without the internet.' : 'I could not find that in this chapter.'} Shall I ask your teacher?`, { note: null, chips: ['Yes', 'No'] });
  };
  const replies = () => {
    const got = S.threads.filter(x => x.reply).sort((a, b) => b.rseq - a.rseq)[0];
    if (!got) return reply('There are no replies yet.', { note: null, chips: usual() });
    const fresh = got.unread; got.unread = false;
    reply(`${fresh ? 'Yes, one new reply.' : 'Here is the last reply.'} You asked: ${got.q} Your teacher says: ${got.reply}`, { note: null, chips: [ideas()[0], 'Tell my teacher thank you', 'Go back to the chapter'] });
  };
  const mic = () => {
    if (V.state === 'speaking' || V.state === 'listening' || V.state === 'thinking') {
      const stop = V.state !== 'speaking'; ticket++; hush(); mood('idle');
      if (stop) { SOUND.shut(); T.chips = T.saved || usual(); return drawTalk(); }
    }
    T.you = ''; if (!T.pending) { T.ans = ''; T.note = null; } T.chips = [];
    mood('listening'); SOUND.listen(); drawTalk(); bubbleName();
  };

  // ---------- touch ----------
  const tapBubble = () => { if (!V.open) show(S.voiceHome ? 'home' : 'subjects'); else if (V.mode === 'home') show('subjects'); else if (V.mode === 'tutor') mic(); else if (V.ear) cancelEar(); else openEar(); };
  const zoom = () => device.getBoundingClientRect().width / device.offsetWidth || 1;
  let grab = null;
  bubble.addEventListener('pointerdown', e => { grab = { x: e.clientX, y: e.clientY, bx: spring.x.v, by: spring.y.v, moved: false }; bubble.setPointerCapture(e.pointerId); spring.size.to *= .88; });
  bubble.addEventListener('pointermove', e => {
    if (!grab || V.open) return;
    const dx = (e.clientX - grab.x) / zoom(), dy = (e.clientY - grab.y) / zoom();
    if (!grab.moved && Math.hypot(dx, dy) < 9) return;
    grab.moved = true; tip(false);
    V.home = { x: clamp(grab.bx + dx, 40, W - 40), y: clamp(grab.by + dy, sb + 50, H - nb - 40) };
  });
  const drop = () => { if (!grab) return; if (grab.moved) { const d = dockAt(), near = Math.hypot(V.home.x - d.x, V.home.y - d.y) < 90; V.home.x = V.home.x < W / 3 ? 44 : V.home.x > W * 2 / 3 ? W - 44 : W / 2; if (near) V.home = null; } else tapBubble(); grab = null; };
  bubble.addEventListener('pointerup', drop);
  bubble.addEventListener('pointercancel', () => { grab = null; });
  bubble.addEventListener('click', e => { if (e.detail === 0) tapBubble(); });

  let drag = null, taps = 0, tapTimer;
  ui.addEventListener('pointerdown', e => {
    if (e.target.closest('button,input,.v-scrub') || V.mode === 'tutor') return;
    drag = { x: e.clientX, t: e.timeStamp, from: spring.pos.v, moved: false, px: e.clientX, v: 0 };
    ui.setPointerCapture(e.pointerId);
  });
  ui.addEventListener('pointermove', e => {
    if (!drag || V.mode === 'home') return;
    const dx = (e.clientX - drag.x) / zoom();
    if (!drag.moved && Math.abs(dx) < 9) return;
    drag.moved = true;
    const dt = Math.max(1, e.timeStamp - drag.t); drag.v = drag.v * .5 + (e.clientX - drag.px) / zoom() / dt * .5; drag.px = e.clientX; drag.t = e.timeStamp;
    let p = drag.from + dx / W; const n = items().length - 1;
    if (p < 0) p *= .3; if (p > n) p = n + (p - n) * .3;
    spring.pos.v = spring.pos.to = p; spring.pos.s = 0;
  });
  ui.addEventListener('pointerup', () => {
    if (!drag) return; const g = drag; drag = null;
    if (V.mode === 'home') return show('subjects');
    if (!g.moved) {
      if (V.mode !== 'player' || away(chap())) return enter();
      taps++; clearTimeout(tapTimer);
      if (taps === 2) { taps = 0; return restart(); }
      tapTimer = setTimeout(() => { taps = 0; if (V.mode === 'player' && V.open) toggle(); }, 270);
      return;
    }
    const off = spring.pos.v - at(), d = Math.abs(g.v) > .45 ? Math.sign(g.v) : Math.abs(off) > .32 ? Math.sign(off) : 0;
    spring.pos.s = clamp(g.v * 1000 / W, -7, 7);
    if (d) move(d); else spring.pos.to = at();
  });
  ui.addEventListener('pointercancel', () => { if (drag) spring.pos.to = at(); drag = null; });

  let scrubbing = false;
  const scrubTo = e => { const r = q('.v-scrub', panel).getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, .999); };
  layer.addEventListener('pointerdown', e => { const s = e.target.closest('.v-scrub'); if (s) { scrubbing = true; P.peek = scrubTo(e); s.setPointerCapture(e.pointerId); } });
  layer.addEventListener('pointermove', e => { if (scrubbing) P.peek = scrubTo(e); });
  layer.addEventListener('pointerup', () => { if (scrubbing) { scrubbing = false; const f = P.peek; P.peek = null; ticket++; hush(); seek(f); } });

  const DO = { prev: () => move(-1), next: () => move(1), open: enter, play: () => { ticket++; toggle(); }, restart, more: moreTime, ready: answerNow, sayAgain, explain, topicBack: () => topic(P.part - 1), topicNext: () => topic(P.part + 1), speed: () => speed('cycle'), back: goBack, close: () => leave(), mic };
  layer.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'), h = e.target.closest('[data-hear]');
    if (b) DO[b.dataset.v](); else if (h) hear(h.dataset.hear);
  });
  layer.addEventListener('submit', e => { e.preventDefault(); const v = e.target.querySelector('input').value; hear(v); });
  // The phone's own Back and Home buttons.
  device.addEventListener('click', e => { const b = V.open && e.target.closest('[data-sys]'); if (!b) return; e.stopPropagation(); if (b.dataset.sys === 'back') goBack(); else { if (V.mode !== 'home') leave(); if (!S.voiceHome) M.go('home'); } }, true);
  document.addEventListener('keydown', e => {
    if (!V.open || e.target.matches('input')) return;
    const s = e.target.closest?.('.v-scrub');
    if (s && /^Arrow(Left|Right|Up|Down)$/.test(e.key)) { e.preventDefault(); return start(clamp(P.i + (/Right|Up/.test(e.key) ? 1 : -1), 0, P.lines.length - 1)); }
    if (e.key === 'Escape') goBack(); else if (V.ear || V.mode === 'tutor' || V.mode === 'home') return; else if (e.key === 'ArrowRight') move(1); else if (e.key === 'ArrowLeft') move(-1); else return;
    e.preventDefault();
  });

  let tipEl;
  const tip = on => { if (tipEl) { tipEl.remove(); tipEl = null; } if (on) { tipEl = Object.assign(document.createElement('div'), { className: 'vb-tip', textContent: 'Tap to listen' }); device.append(tipEl); } };

  // ---------- drawing ----------
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
  const css = (c, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`;
  const NIGHT = { sky: rgb('#0b1636'), sea: rgb('#050b1e'), light: rgb('#8fc4ff'), accent: rgb('#ffd257') };
  const shades = i => {
    if (V.mode === 'home' && !S.contrast) return NIGHT;
    const list = items(), s = outer() ? list[i] : sub();
    const day = outer() ? rgb(s.sky) : mix(rgb(s.sky), rgb(s.alt), i / Math.max(1, list.length - 1));
    const col = { sky: day, sea: rgb(s.sea), light: rgb(s.light), accent: rgb(s.accent) };
    if (V.mode === 'tutor') col.sky = mix(col.sea, [6, 8, 16], .45);
    if (S.contrast) { col.sky = [0, 0, 0]; col.sea = [0, 0, 0]; }
    return col;
  };
  const wanted = () => { const n = items().length - 1, p = clamp(spring.pos.v, 0, n), a = Math.floor(p), A = shades(a), B = shades(Math.min(n, a + 1)); return Object.fromEntries(Object.keys(A).map(k => [k, mix(A[k], B[k], p - a)])); };
  let col = null, time = 0, level = 0, wet = '';
  const trail = new Array(110).fill(0), still = new Array(100).fill(0);
  let owed = 0;

  const loudness = now => {
    if (V.state === 'listening') { hearing *= .9; return .1 + hearing * .85 + .05 * Math.sin(now / 170); }
    if (P.playing && P.lines[P.i]?.src) { const e = P.lines[P.i].env, k = rec.currentTime * 20; return rec.paused ? 0 : e[Math.floor(k)] || 0; }
    if (talk && talk.started) { talk.pulse *= .925; return .16 + talk.pulse * .7 + .1 * Math.sin(now / 55); }
    return 0;
  };
  // Loud moments start at the middle and travel outwards, so the sea shows the last second and a half of the voice.
  const height = (x, w) => {
    const d = Math.abs(x - spring.core.v) / W, at_ = Math.min(98, d * 110), i = Math.floor(at_), l = still[i] + (still[i + 1] - still[i]) * (at_ - i);
    return Math.sin(x * .013 * w.f + time * w.s) * 6 + Math.sin(x * .026 * w.f - time * w.s * .7) * 3.5 + Math.cos(d * w.k - time * w.w) * l * w.g * Math.min(1, H / 900) * (1 - d * .7);
  };
  const BACK = [{ o: -30, g: 74, k: 13, w: 5.2, f: .8, s: .8, m: .2 }, { o: -16, g: 54, k: 17, w: 6.4, f: 1.15, s: -1, m: .46 }];
  const FRONT = [{ o: 0, g: 30, k: 14, w: 5, f: 1, s: 1.05, m: .74 }, { o: 17, g: 14, k: 11, w: 4.4, f: .75, s: -.8, m: 1 }];
  const SEA = 300, SURF = 170;
  const sea = (cv, layers, ribbons) => {
    if (cv.width !== W * 2) { cv.width = W * 2; cv.height = SEA * 2; cv.style.width = W + 'px'; cv.style.height = SEA + 'px'; }
    const g = cv.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, W, SEA);
    cv.style.transform = `translateY(${spring.water.v - SURF}px)`;
    const edge = (w, x) => SURF + w.o - height(x, w);
    layers.forEach(w => {
      g.beginPath(); g.moveTo(0, SEA); for (let x = 0; x <= W + 6; x += 6) g.lineTo(x, edge(w, x)); g.lineTo(W, SEA); g.closePath();
      g.fillStyle = css(mix(col.sky, col.sea, w.m)); g.fill();
      g.beginPath(); for (let x = 0; x <= W + 6; x += 6) g.lineTo(x, edge(w, x)); g.lineWidth = 2; g.strokeStyle = css(col.light, w.m === 1 ? .16 : .5); g.stroke();
    });
    if (ribbons) for (let r = 0; r < 4; r++) {
      const w = { o: -40 + r * 8, g: 104 - r * 14, k: 12 + r * 1.7, w: 5 + r * .7, f: 1 + r * .22, s: (r % 2 ? -1 : 1) * (1 + r * .2) };
      g.beginPath(); for (let x = 0; x <= W + 5; x += 5) g.lineTo(x, edge(w, x)); g.lineWidth = r === 1 ? 3 : 1.6; g.strokeStyle = css(r === 1 ? col.accent : col.light, (r === 1 ? .35 : .16) + Math.min(.6, level * .8)); g.stroke();
    }
  };

  const b2 = bubble.firstChild.getContext('2d');
  let busy = 0, lift = 0;
  const duoBox = q('.v-duo'), duo = [...duoBox.children];
  const drawBubble = dt => {
    const g = b2, R = 88, C = 120, fine = spring.size.v > 230 ? 4 : 2;     // sharper when it is big
    if (g.canvas.width !== 240 * fine) g.canvas.width = g.canvas.height = 240 * fine;
    busy += ((V.state === 'thinking' ? 1 : 0) - busy) * Math.min(1, dt * 7);
    lift += ((V.state === 'listening' ? 1 : 0) - lift) * Math.min(1, dt * 7);
    g.setTransform(fine, 0, 0, fine, 0, 0); g.clearRect(0, 0, 240, 240);
    const wob = (.01 + level * .026 + busy * .014) * (fine === 4 ? .5 : 1);
    const shape = (r, k = 1) => { g.beginPath(); for (let i = 0; i <= 72; i++) { const a = i / 72 * Math.PI * 2, rr = r * (1 + k * wob * (Math.sin(a * 3 + time * 2.1) + .6 * Math.sin(a * 5 - time * 2.9))); g.lineTo(C + Math.cos(a) * rr, C + Math.sin(a) * rr); } g.closePath(); };
    for (let i = 3; i > 0; i--) { const s = lift * (.4 + level) + (V.state === 'speaking' ? level * .8 : 0); if (s > .02) { shape(R + 3 + i * 8 * Math.min(1, s * 1.1), 1 + i * .5); g.fillStyle = `rgba(255,255,255,${.13 * Math.min(1, s * 1.5)})`; g.fill(); } }
    shape(R + 5); g.fillStyle = '#fff'; g.fill();
    shape(R);
    const f = g.createRadialGradient(88, 78, 8, C, C, R * 1.15); f.addColorStop(0, '#6db4ff'); f.addColorStop(.5, '#0b57d0'); f.addColorStop(1, '#052a78'); g.fillStyle = f; g.fill();
    g.save(); g.clip();
    if (busy > .02) { g.translate(C, C); g.rotate(time * 1.6 * busy); g.translate(-C, -C); }
    const fill = C + 34 - level * 26 - lift * 14;
    [['rgba(92,208,255,.42)', -13, 1.5, .03], ['rgba(255,210,87,.95)', -2, -1.9, .037], ['rgba(20,120,235,1)', 4, -1.9, .037], ['rgba(9,58,160,1)', 24, 1.2, .026]].forEach(([c2, o, s, k], i) => {
      g.beginPath(); g.moveTo(0, 240); for (let x = 0; x <= 240; x += 6) g.lineTo(x, fill + o + Math.sin(x * k + time * s * 1.7) * (6 + level * 20 + busy * 8) * (i === 3 ? .6 : 1)); g.lineTo(240, 240); g.fillStyle = c2; g.fill();
    });
    g.restore();
    // Five bars that follow the voice; while thinking they gather into dots going round.
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 10; g.lineCap = 'round';
    [.34, .66, 1, .66, .34].forEach((h, i) => {
      const beat = V.state === 'idle' ? .5 + .07 * Math.sin(time * 2 + i) : .3 + level * (.8 + .35 * Math.sin(time * 11 + i * 1.9)), len = h * 58 * beat * (1 - busy), a = i / 5 * Math.PI * 2 + time * 3.4;
      const x = (C - 36 + i * 18) * (1 - busy) + (C + Math.cos(a) * 34) * busy, y = C * (1 - busy) + (C + Math.sin(a) * 34) * busy;
      g.beginPath(); g.moveTo(x, y - len); g.lineTo(x, y + len + .01); g.stroke();
    });
    g.beginPath(); g.arc(C, C, R - 13, Math.PI * 1.1, Math.PI * 1.42); g.lineWidth = 7; g.strokeStyle = 'rgba(255,255,255,.55)'; g.stroke();
  };

  const drawScrub = () => {
    const cv = q('.v-scrub canvas', panel); if (!cv) return;
    const w = cv.clientWidth, h = cv.clientHeight; if (!w) return;
    if (cv.width !== w * 2) { cv.width = w * 2; cv.height = h * 2; }
    const g = cv.getContext('2d'), n = Math.floor(w / 7), l = P.lines[P.i], now = P.peek ?? clamp(((l ? l.from : 0) + inLine()) / P.total, 0, 1);
    g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
    if (!P.bars || P.bars.n !== n || P.bars.id !== P.id) { const s = P.whole.length / n; P.bars = Array.from({ length: n }, (_, i) => { let m = 0, k = 0; for (let j = Math.floor(i * s); j < Math.max((i + 1) * s, i * s + 1) && j < P.whole.length; j++) { m += P.whole[j]; k++; } return k ? m / k : 0; }); const top = Math.max(...P.bars), low = Math.min(...P.bars); P.bars = P.bars.map(v => (v - low) / (top - low || 1)); P.bars.n = n; P.bars.id = P.id; }
    if (P.parts && !P.tint) P.tint = Object.fromEntries(Object.entries(WHO).map(([k, w]) => [k, rgb(w.colour)]));
    P.bars.forEach((v, i) => {
      const by = P.parts && P.lines.find(x => i / n * P.total < x.from + x.dur), tint = by ? P.tint[by.who] : [255, 255, 255];
      const f = i / n, near = Math.max(0, 1 - Math.abs(f - now) * 14), on = f <= now;
      const bar = 7 + v * 27 + near * (6 + level * 26), y = h / 2 + Math.sin(i * .34 - time * 3.2) * (P.playing ? 5 : 2.5);
      g.beginPath(); g.roundRect(i * 7 + 1.5, y - bar / 2, 4.2, bar, 2.1); g.fillStyle = on ? css(near > .5 && !by ? col.accent : tint) : css(by ? mix(tint, [255, 255, 255], .35) : tint, by ? .42 : .34); g.fill();
    });
    const s = q('.v-scrub', panel), clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, times = panel.querySelectorAll('.v-time span');
    s.setAttribute('aria-valuenow', Math.round(now * 100)); s.setAttribute('aria-valuetext', `Sentence ${P.i + 1} of ${P.lines.length}`);
    times[0].textContent = clock(now * P.total); times[1].textContent = clock(P.total);
    const left = q('.v-count .left', panel); if (left) { left.parentNode.style.opacity = P.wait ? 1 : 0; if (P.wait) left.style.strokeDasharray = `${clamp(P.wait.left / P.wait.of, 0, 1) * 100} 100`; }
    if (l) { const words = q('.v-cap', panel).querySelectorAll('i'), total = l.text.length || 1, f = l.src ? rec.currentTime / l.spoken : inLine() / l.dur; let seen = 0; words.forEach(el => { el.classList.toggle('on', seen / total <= f || (!P.playing && !f)); seen += el.textContent.length + 1; }); }
  };

  // The bubble's own place: the middle of the bottom bar, or the top corner on screens for one task. Each screen marks it with [data-dock].
  let dock = {};
  const dockAt = () => {
    const el = app.querySelector('[data-dock]');
    if (el && (el !== dock.el || dock.w !== W + H + app.offsetTop + el.offsetTop)) {
      let x = el.offsetWidth / 2, y = el.offsetHeight / 2;
      for (let n = el; n && n !== device; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
      const small = el.classList.contains('small'), bar = el.closest('.tabs');
      // In the footer the bubble sits inside the bar's curve, a little below its straight edge.
      if (bar) { y = 15; for (let n = bar; n && n !== device; n = n.offsetParent) y += n.offsetTop; }
      dock = { el, w: W + H + app.offsetTop + el.offsetTop, x, y, size: small ? 46 : 66 };
    }
    return el ? dock : { x: W / 2, y: H - nb - 60, size: 64 };
  };

  const place = () => {
    const s = spring, line = V.mode === 'player' && P.parts && V.open && !away(chap()) && P.lines[P.i];
    s.duo.to = line ? 1 : 0;
    for (const k of ['priya', 'ravi']) s[k].to = !line ? 0 : P.wait ? .55 : P.playing && line.who === k ? 1 : 0;
    s.core.to = !line || P.wait ? W / 2 : line.who === 'ravi' ? W * .8 : W * .2;
    if (V.open) {
      const orb = Math.min(216, (s.water.to - sb - 64) * .84);
      s.x.to = W / 2; s.y.to = V.ear ? V.gap.y : V.mode === 'home' ? s.water.to - V.big * .34 : V.mode === 'tutor' ? s.water.to - orb * .46 - 8 : H - nb - 68; s.size.to = V.ear ? V.gap.size : V.mode === 'home' ? V.big * (calm() ? 1 : 1 + .018 * Math.sin(time * 1.7)) : V.mode === 'tutor' ? orb : 78;
    } else {
      const d = dockAt();
      device.toggleAttribute('data-away', !!V.home);
      s.x.to = V.home ? V.home.x : d.x; s.y.to = V.home ? Math.min(V.home.y, H - nb - 118) : d.y; s.size.to = M.route().sheet || M.route().name === 'login' ? 0 : V.home ? 64 : d.size;
    }
    if (grab) s.size.to *= .9;
  };

  let before = performance.now();
  const frame = now => {
    requestAnimationFrame(frame);
    const dt = Math.min(.05, (now - before) / 1000); before = now;
    if (document.hidden || device.classList.contains('desk')) return;
    if (P.wait && P.playing && V.open && !grab) { P.wait.left -= dt * P.rate; if (P.wait.left <= 0) start(P.i + 1); }
    place(); step(dt); if (!calm()) time += dt;
    const target = loudness(now); level += (target - level) * (target > level ? .42 : .15);
    // A steady 60 steps a second however fast the screen draws, then rounded off so the water has no sharp points.
    for (owed += dt * 60; owed >= 1; owed--) { trail.unshift(calm() ? level * .4 : level); trail.length = 110; }
    for (let i = 0; i < 100; i++) { let m = 0, n = 0; for (let j = Math.max(0, i - 7); j <= i + 7 && j < 110; j++) { const w = 8 - Math.abs(j - i); m += trail[j] * w; n += w; } still[i] = m / n; }
    const s = spring;
    const bob = V.open && (V.mode === 'tutor' || V.mode === 'home') && col ? -height(W / 2, FRONT[0]) * .5 : 0;
    bubble.style.transform = `translate(${s.x.v}px,${s.y.v + bob}px) scale(${Math.max(0, s.size.v) / 186})`;
    ring.style.transform = `translate(${s.x.v}px,${s.y.v + bob}px) scale(${Math.max(0, s.size.v) / 84})`;
    if (tipEl) tipEl.style.transform = `translate(calc(${s.x.v}px - 50%),${s.y.v - 92}px)`, tipEl.style.translate = '0 0', tipEl.style.visibility = s.size.to && M.route().name === 'home' ? '' : 'hidden';
    drawBubble(dt);
    if (!V.open && s.open.v < .004) { if (layer.classList.contains('on')) layer.classList.remove('on'); s.open.v = Math.max(0, s.open.v); return; }
    const reach = Math.hypot(W, H) * 1.02;
    layer.style.clipPath = s.open.v > .985 && V.open ? 'none' : `circle(${Math.max(0, s.open.v) * reach}px at ${s.x.v}px ${s.y.v}px)`;
    const want = wanted();
    if (!col) col = want; else for (const k in want) col[k] = mix(col[k], want[k], calm() ? 1 : Math.min(1, dt * 9));
    const paintKey = css(col.sky) + css(col.sea);
    if (paintKey !== wet) { wet = paintKey; layer.style.background = css(col.sky); body.style.background = css(col.sea); layer.style.setProperty('--v-sea', css(col.sea)); layer.style.setProperty('--v-accent', css(col.accent)); }
    if (V.dl) s.water.v += (panel.offsetTop + 2 - V.dl.p * 150 - s.water.v) * .2;
    body.style.transform = `translateY(${s.water.v + SEA - SURF - 2}px)`;
    sun.style.transform = `translateY(${s.water.v - 110}px) scale(${1 + level * .22})`; sun.style.opacity = 1 - s.tutor.v * .72;
    sea(back, BACK, true); sea(front, FRONT);
    const room = s.water.v - sb - 64, big = clamp(room / 232, .4, 1.22) * (1 - s.duo.v * .2), rise = height(W / 2, BACK[1]), tilt = (height(W / 2 + 60, FRONT[0]) - height(W / 2 - 60, FRONT[0])) * -.16;
    V.objs.forEach((o, i) => {
      const off = s.pos.v - i, far = Math.abs(off);
      o.style.visibility = far > 1.15 || s.tutor.v > .97 ? 'hidden' : '';
      if (far <= 1.15) o.style.transform = `translate(${off * W * .94}px,${s.water.v + 24 - 106 * big - rise * .55 - Math.sin(Math.min(1, far) * Math.PI) * 26 - s.tutor.v * 60}px) rotate(${tilt + off * 24}deg) scale(${big * (1 - far * .3) * (1 - s.tutor.v)})`;
    });
    const title = q('.v-title', panel);
    if (title) { const i = clamp(Math.round(s.pos.v), 0, items().length - 1), off = s.pos.v - i; if (i !== shown && !V.dl) { drawTitle(i); if (drag) SOUND.tick(); } title.style.transform = `translateX(${off * W * .8}px)`; title.style.opacity = 1 - Math.min(1, Math.abs(off) * 2.1); }
    // Priya and Ravi float on either side; the one who speaks comes up, and the waves start there.
    if (s.duo.v > .01 || s.duo.to) duo.forEach(el => {
      const k = el.dataset.who, a = s[k].v, side = k === 'priya' ? 0 : 1, wide = clamp(W * .24, 76, 104), x = side ? W - wide * .68 : wide * .68;
      const y = s.water.v - wide * .3 - a * 26 - height(x, FRONT[0]) * .5 + (1 - s.duo.v) * 150;
      el.style.width = el.style.height = wide + 'px'; el.style.margin = -wide / 2 + 'px';
      el.style.transform = `translate(${x + (s.pos.v - V.c) * W}px,${y}px) scale(${(.84 + a * .24) * (1 + a * level * .05)})`;
      el.style.opacity = clamp(s.duo.v * 1.4, 0, 1);
      el.style.filter = `brightness(${(.88 + clamp(a, 0, 1) * .12).toFixed(2)}) saturate(${(.7 + clamp(a, 0, 1) * .3).toFixed(2)})`;
      el.style.setProperty('--ring', `${3 + a * (2 + level * 6)}px`);
    });
    duoBox.style.visibility = s.duo.v > .01 ? '' : 'hidden';
    if (V.mode === 'player') drawScrub();
  };

  // ---------- opened from the list beside the phone ----------
  const scienceAt = c => ({ s: 0, c });
  const SPOT = { lesson: [0, 0], topic: [2, 0], think: [2, 3], again: [2, 5, 'again'], lessonear: [2, 6, 'ear'], quiz: [7, 7] };   // part, line
  const jump = name => {
    close(true); Object.assign(V, { sub: 0, c: 3, last: {}, resume: false, ask: null }); P.place = {}; delete V.got.s0c4;
    P.id = null; V.plain = name === 'player' || name === 'ear';
    if (name === 'bubble') return tip(true);
    if (name === 'subjects' || name === 'home') return show(name);
    if (name === 'chapters') return show('chapters', scienceAt(3));
    if (name === 'player') return show('player', scienceAt(3));
    if (name === 'download') return show('player', scienceAt(4));
    if (name === 'ear') { show('player', { ...scienceAt(3), quiet: true }); return openEar(); }
    if (name in SPOT) {
      const [part, i, then] = SPOT[name];
      if (part || i) P.place.magnets = { part, i };
      show('player', { ...scienceAt(3), quiet: true });
      if (then === 'ear') return openEar();
      return later(() => { if (then === 'again') return explain(); if (!part) SOUND.tune(); start(i); }, part ? 700 : 900);
    }
    show('player', { ...scienceAt(3), quiet: true }); enterTutor();
    const line = { question: 'Why do two North poles push apart?', message: 'Tell my teacher I did not understand magnetic poles', replies: 'Did my teacher reply?' }[name];
    if (line) later(() => hear(line), 900);
  };

  // ---------- the fingerprint ----------
  const unlocked = () => { gate.hidden = true; gate.className = 'v-gate'; device.classList.remove('v-locked'); };
  const lock = () => {
    close(true); hush(); ticket++;
    device.classList.add('v-locked'); gate.hidden = false;
    gate.innerHTML = `<div class="v-gate-who">${window.BRAND || ''}<h2>Welcome back, ${STUDENT}</h2><p>Touch the fingerprint sensor</p></div>
      <button class="v-print" aria-label="Fingerprint sensor"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="55"/><circle class="go" cx="60" cy="60" r="55" pathLength="100"/></svg>${icon('fingerprint', 96)}</button><small>Mockup: tap the sensor</small>`;
    if (S.voiceHome) later(() => say('Touch the fingerprint sensor to open eLearn.'), 500);
  };
  gate.addEventListener('click', e => {
    const b = e.target.closest('.v-print'); if (!b || gate.classList.contains('ok')) return;
    ticket++; hush(); gate.classList.add('ok'); SOUND.heard();
    later(() => {
      SOUND.sent();
      if (S.voiceHome) {
        // The sensor's circle becomes the bubble.
        const z = zoom(), d = device.getBoundingClientRect(), r = b.getBoundingClientRect();
        show('home', { quiet: true });
        spring.open.v = 1; spring.water.v = spring.water.to; spring.tutor.v = 1; col = null;
        Object.assign(spring.x, { v: W / 2, s: 0 }); Object.assign(spring.y, { v: (r.top + r.height / 2 - d.top) / z - device.clientTop, s: 0 }); Object.assign(spring.size, { v: r.width / z, s: 0 });
        later(() => announce(true, `Welcome back, ${STUDENT}. `), 700);
      }
      gate.classList.add('gone'); device.classList.remove('v-locked');
      setTimeout(() => { if (gate.classList.contains('gone')) unlocked(); }, calm() ? 0 : 380);
    }, calm() ? 60 : 620);
  });
  document.querySelector('.index').addEventListener('click', e => { if (e.target.closest('[data-tool="reset"]')) { close(true); lessonIs(JSON.parse(LESSON.written)); } }, true);

  // What the teacher changed in the lesson is what the student hears.
  const lessonIs = parts => { LESSON.parts = parts; P.id = null; P.place = {}; };
  M.voice = { lessonIs, jump, close, lock, V, P, T, tip };
  if (synth) synth.getVoices();
  window.addEventListener('resize', measure);
  measure(); bubbleName(); place(); Object.assign(spring.x, { v: spring.x.to }); Object.assign(spring.y, { v: spring.y.to });
  if (M.route().name === 'home') { tip(true); setTimeout(() => { if (!V.open) tip(false); }, 9000); }
  requestAnimationFrame(frame);
})();
