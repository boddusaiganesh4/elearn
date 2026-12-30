// Insights, word bank, print studio and settings.
(function () {
  const V = window.V;
  const { B, icon, esc, art, colours, cover, ST, ACT, ON, seg, pick, finder, empty, qr } = V;
  const { CLASSES, SUBJECTS, SENTENCES } = B;

  // ---------------------------------------------------------------- insights
  const I = ST.ins = { cls: 'all', days: 14, chart: 'chart', at: 2, startDays: 14, start: '' };
  const SHARE = { all: 1, '6a': .6, '6b': .25, club: .15, '7a': .1, '8b': 0 };
  const day = k => { const d = new Date(2026, 11, 30 - k); return `${d.getDate()} ${d.toLocaleDateString('en-IN', { month: 'short' })}`; };
  const series = () => {
    const n = I.days === 90 ? 13 : I.days;
    return Array.from({ length: n }, (_, k) => [day((n - 1 - k) * (I.days === 90 ? 7 : 1)), Math.round(((k * k * 7 + k * 3) % 6 + (k > n - 4 ? 2 : 0)) * SHARE[I.cls] * (I.days === 90 ? 3 : 1))]);
  };
  function chart() {
    const data = series();
    if (I.chart === 'table') return `<div class="table short"><table><thead><tr><th>${I.days === 90 ? 'Week ending' : 'Day'}</th><th>Questions</th></tr></thead><tbody>${data.map(([d, n]) => `<tr><th>${d}</th><td>${n}</td></tr>`).join('')}</tbody></table></div>`;
    const max = Math.ceil(Math.max(4, ...data.map(d => d[1])) / 2) * 2;
    const every = Math.ceil(data.length / 10);
    return `<div class="chart" role="img" aria-label="Questions from students over ${I.days} days">
      <div class="grid-lines">${[1, .5, 0].map(f => `<span><em>${Math.round(max * f)}</em></span>`).join('')}</div>
      <div class="cols-bars">${data.map(([d, n], k) => `<button class="col-bar" style="--v:${n / max};--i:${k}" data-tip="${d}: ${n} ${n === 1 ? 'question' : 'questions'}"><i></i><small>${k % every ? '' : d.split(' ')[0]}</small></button>`).join('')}</div></div>`;
  }
  const scale = v => Math.round(v * SHARE[I.cls]);
  const stats = () => {
    const c = CLASSES[I.cls];
    const have = c ? c.have : Object.values(CLASSES).reduce((n, x) => n + x.have, 0);
    const all = c ? c.students : Object.values(CLASSES).reduce((n, x) => n + x.students, 0);
    return `<ul class="stats">${[[scale(7), 'Questions waiting', 'Oldest from yesterday'], [scale(19), `Answered in ${I.days} days`, 'Most within a day'], [scale(17), 'Marks on sentences', 'On 6 sentences'], [have, 'Phones up to date', `of ${all} students`]].map(([v, t, s], k) => `<li class="enter" style="--i:${k}"><b data-count="${v}">0</b><p>${t}<small>${s}</small></p></li>`).join('')}</ul>`;
  };
  const sentence = () => {
    const s = SENTENCES[I.at];
    return `<aside class="pinned enter"><small>Sentence ${I.at + 1}</small><p lang="hi">${s.hi}</p><p class="muted">${s.en}</p>
      <div class="big-num"><b>${s.marks}</b><span>${s.marks === 1 ? 'student marked it' : 'students marked it'}</span></div>
      <a class="btn main" href="review2.html#hi/read">${icon('pen')}Fix this sentence</a></aside>`;
  };
  const VIEWS = {
    overview: () => `${stats()}
      <section class="box enter" style="--i:4"><header><div><h2>Questions from students</h2><p>Last ${I.days} days</p></div>${seg('ichart', [['chart', 'Chart'], ['table', 'Table']], I.chart, 'Chart or table')}</header>${chart()}</section>`,
    heat: () => `<section class="heat"><div class="page-sheet enter"><h2>Exploring Magnets</h2><p class="muted">The darker a sentence, the more students marked it as confusing. Press one.</p>
        ${SENTENCES.map((s, k) => `<button class="line enter" style="--i:${k};--m:${s.marks / 6}" data-act="iline" data-arg="${k}" aria-current="${I.at === k}" lang="hi">${s.hi}${s.marks ? `<em>${s.marks}</em>` : ''}</button>`).join('')}</div>
      <div id="pinned">${sentence()}</div></section>`,
    questions: () => `<ul class="q-rows">${B.THREADS.filter(t => I.cls === 'all' || SUBJECTS[t.sub].cls === I.cls).map((t, k) => `<li class="enter" style="--i:${k}">${V.anon(t.s ?? 4)}<div><p lang="hi">${t.ask[0]}</p><small>${CLASSES[SUBJECTS[t.sub].cls].name} · ${t.ask.length} ${t.ask.length === 1 ? 'student' : 'students'}</small></div><span class="chip ${t.waiting ? 'warn' : 'ok'}">${t.waiting ? 'Waiting' : 'Answered'}</span><a class="btn" href="#/messages/${t.id}">Open</a></li>`).join('') || `<li>${empty('lotus', 'No questions', 'Nothing was asked in this class yet.')}</li>`}</ul>`,
    reach: () => `<ul class="rings">${Object.entries(CLASSES).filter(([k]) => I.cls === 'all' || k === I.cls).map(([, c], k) => `<li class="enter" style="--i:${k};--h:${c.hue}"><span class="ring" style="--p:${Math.round(c.have / (c.students || 1) * 100)}"><b><span data-count="${Math.round(c.have / (c.students || 1) * 100)}">0</span>%</b></span><p>${c.name}<small>${c.have} of ${c.students} phones have the latest chapter</small></p></li>`).join('')}</ul>`
  };
  const INAMES = { overview: ['pulse', 'Overview'], heat: ['flag', 'Chapter heat'], questions: ['chat', 'Questions'], reach: ['phone', 'Reach'] };
  V.pages.insights = {
    nav: () => 'insights', hue: () => CLASSES[I.cls]?.hue || 200,
    crumbs: a => [['#/insights', 'Insights'], ['', (INAMES[a] || INAMES.overview)[1]]],
    panel: a => `<h2>Insights</h2><ul class="p-list">${Object.entries(INAMES).map(([k, [ic, w]]) => `<li><a href="#/insights/${k}" aria-current="${(a || I.start || 'overview') === k}">${icon(ic === 'pulse' ? 'list' : ic)}<span>${w}</span></a></li>`).join('')}</ul>
      <h3>Class</h3><ul class="p-list small">${[['all', 'All classes'], ...Object.entries(CLASSES).map(([k, c]) => [k, c.name])].map(([k, w]) => `<li><button data-act="icls" data-arg="${k}" aria-current="${I.cls === k}"><i class="swatch" style="--h:${CLASSES[k]?.hue || 260}"></i><span>${w}</span></button></li>`).join('')}</ul>
      <p class="p-note">${icon('shield')}Built from questions, marked sentences and downloads only. Quiz marks and study time stay on students’ phones. Very small groups are never shown.</p>`,
    view: a => `<header class="pg enter"><div><h1>${(INAMES[a || I.start] || INAMES.overview)[1]}</h1><p>${I.cls === 'all' ? 'All classes' : CLASSES[I.cls].name} · what to teach again</p></div>
        ${pick('idays', [[7, 'Last 7 days'], [14, 'Last 14 days'], [30, 'Last 30 days'], [90, 'Last 90 days']], I.days, 'Period')}
        <button class="btn" data-act="report">${icon('down')}Report</button><button class="ib" data-act="iset" aria-label="Insights settings">${icon('gear')}</button></header>
      ${CLASSES[I.cls] && !CLASSES[I.cls].have ? empty('telescope', 'Nothing to show yet', 'Publish a chapter and give students the class card. Their questions appear here when they send them.', `<a class="btn main" href="#/class/${I.cls}">Open ${CLASSES[I.cls].name}</a>`) : (VIEWS[a || I.start] || VIEWS.overview)()}`
  };
  ON.idays = v => { I.days = Number(v); V.draw(true); };
  Object.assign(ACT, {
    icls(k) { I.cls = k; V.draw(true); },
    ichart(v) { I.chart = v; V.draw(); },
    iline(k) { I.at = Number(k); document.querySelectorAll('.line').forEach((el, n) => el.setAttribute('aria-current', n === I.at)); document.getElementById('pinned').innerHTML = sentence(); },
    report() { V.csv('insights-report.csv', [['day', 'questions'], ...series()]); },
    iset() {
      V.modal({ title: 'Insights settings', sub: 'What opens when you come to this page.', size: 'small',
        body: `<label class="field">Period<span class="pick wide"><select id="is-days">${[7, 14, 30, 90].map(d => `<option value="${d}" ${d === I.days ? 'selected' : ''}>Last ${d} days</option>`).join('')}</select>${icon('chev')}</span></label>
          <label class="field">First view<span class="pick wide"><select id="is-view">${Object.entries(INAMES).map(([k, [, w]]) => `<option value="${k}" ${k === (I.start || 'overview') ? 'selected' : ''}>${w}</option>`).join('')}</select>${icon('chev')}</span></label>`,
        foot: '<button class="btn" data-act="shut">Cancel</button><button class="btn main" data-act="isave">Save</button>' });
    },
    isave() { I.days = Number(document.getElementById('is-days').value); I.start = document.getElementById('is-view').value; V.shut(); location.hash = `#/insights/${I.start}`; V.draw(); V.toast('Saved.'); }
  });

  // ---------------------------------------------------------------- word bank
  const W = ST.words = { tab: 'all', find: '', subject: '', lang: 'Hindi', grade: '', sort: 'used', at: 'magnet' };
  const word = t => t.t[W.lang] || t.t.Hindi;
  const terms = () => B.TERMS.filter(t => (W.tab === 'all' || (W.tab === 'verified' && t.verified) || (W.tab === 'saved' && t.saved) || (W.tab === 'mine' && t.mine))
    && (!W.subject || t.subject === W.subject) && (!W.grade || String(t.grade) === W.grade) && (!W.find || `${t.en} ${Object.values(t.t).join(' ')}`.toLowerCase().includes(W.find.toLowerCase())))
    .sort((a, b) => W.sort === 'az' ? a.en.localeCompare(b.en) : b.used - a.used);
  const current = () => terms().find(t => t.en === W.at) || terms()[0];
  const termList = () => terms().map((t, k) => `<li data-key="${t.en}" style="--i:${k}"><button data-act="term" data-arg="${t.en}" aria-current="${current()?.en === t.en}"><span><b lang="${W.lang === 'Hindi' ? 'hi' : ''}">${word(t)}</b><small>${t.en}</small></span>${t.verified ? `<i class="tickmark" title="Checked">${icon('tick')}</i>` : ''}</button></li>`).join('');
  const termCard = () => {
    const t = current();
    if (!t) return empty('lens', 'No word found', W.tab === 'saved' ? 'Press the bookmark on a word to keep it here.' : 'Try the English word, or clear the filters.');
    return `<article class="term" style="${colours(B.COVER[t.subject] || B.COVER.Science)}">
      <header>${cover(B.COVER[t.subject] || B.COVER.Science)}<p class="over">${t.subject} · Grade ${t.grade}</p><h2>${word(t)}</h2><p>${t.en}</p></header>
      <dl><div><dt>What it means</dt><dd>${t.def}</dd></div><div><dt>In a sentence</dt><dd>${t.ex}</dd></div>
        <div class="trio">${Object.entries(t.t).map(([l, w]) => `<span><dt>${l}</dt><dd>${w}</dd></span>`).join('')}</div>
        <div><dt>Used in</dt><dd>${t.used} ${t.used === 1 ? 'chapter' : 'chapters'} · shared by Priya Menon · ${t.verified ? 'checked by the school' : 'not checked yet'}</dd></div></dl>
      <footer><button class="btn main" data-act="addWord" data-arg="${t.en}">${icon('plus')}Add to my chapter</button>
        <button class="btn" data-act="saveWord" data-arg="${t.en}" aria-pressed="${!!t.saved}">${icon('bookmark')}${t.saved ? 'Saved' : 'Save'}</button>
        <button class="btn" data-act="verifyWord" data-arg="${t.en}">${icon('shield')}${t.verified ? 'Unverify' : 'Verify'}<em class="chip">Admin</em></button>
        ${t.mine ? `<span class="grow"></span><button class="btn quiet danger-text" data-act="withdraw" data-arg="${t.en}">Withdraw</button>` : ''}</footer></article>`;
  };
  const reword = () => { V.flip(() => document.getElementById('terms'), () => { document.getElementById('terms').innerHTML = termList(); }); document.getElementById('term').innerHTML = termCard(); };
  const libPanel = on => `<h2>Library</h2><ul class="p-list"><li><a href="#/words" aria-current="${on === 'words'}">${icon('book')}<span>Word bank</span><em>${B.TERMS.length}</em></a></li>
      <li><a href="#/print" aria-current="${on === 'card'}">${icon('print')}<span>Class card</span></a></li><li><a href="#/print/handout" aria-current="${on === 'handout'}">${icon('list')}<span>Handout</span></a></li><li><a href="#/print/ready" aria-current="${on === 'ready'}">${icon('sparkle')}<span>Ready chapters</span></a></li></ul>`;
  V.pages.words = {
    nav: () => 'library', hue: () => 200, crumbs: () => [['', 'Word bank']],
    panel: () => `${libPanel('words')}<h3>Your chapter word lists</h3><ul class="p-list small">${[['Exploring Magnets', '0 of 10 locked'], ['How plants make food · 6 A', '2 of 2 locked'], ['How plants make food · Club', '2 of 2 locked']].map(([n, s]) => `<li><a href="review2.html#hi/words">${icon('lock')}<span>${n}<small>${s}</small></span></a></li>`).join('')}</ul>`,
    view: () => `<header class="pg enter"><div><h1>Word bank</h1><p>The words your school’s teachers agreed on, so every chapter uses the same one.</p></div><button class="btn main" data-act="shareWords">${icon('up')}Share my locked words</button></header>
      <div class="bar-tools enter" style="--i:1">${seg('wtab', [['all', 'All'], ['verified', 'Checked'], ['saved', 'Saved'], ['mine', 'Mine']], W.tab, 'Which words')}${finder('wfind', W.find, 'Search a word')}
        ${pick('wsubject', [['', 'All subjects'], ...[...new Set(B.TERMS.map(t => t.subject))].map(s => [s, s])], W.subject, 'Subject')}
        ${pick('wlang2', [['Hindi', 'Hindi'], ['Telugu', 'Telugu'], ['Kannada', 'Kannada']], W.lang, 'Language')}
        ${pick('wgrade2', [['', 'All grades'], ...[...new Set(B.TERMS.map(t => t.grade))].map(g => [String(g), `Grade ${g}`])], W.grade, 'Grade')}
        ${pick('wsort', [['used', 'Most used'], ['az', 'A to Z']], W.sort, 'Sort by')}</div>
      <div class="dictionary enter" style="--i:2"><ul id="terms">${termList()}</ul><div id="term">${termCard()}</div></div>`
  };
  ON.wfind = v => { W.find = v; reword(); };
  ON.wsubject = v => { W.subject = v; reword(); };
  ON.wlang2 = v => { W.lang = v; reword(); };
  ON.wgrade2 = v => { W.grade = v; reword(); };
  ON.wsort = v => { W.sort = v; reword(); };
  Object.assign(ACT, {
    wtab(v) { W.tab = v; V.draw(); },
    term(en) { W.at = en; document.querySelectorAll('#terms button').forEach(b => b.setAttribute('aria-current', b.dataset.arg === en)); document.getElementById('term').innerHTML = termCard(); },
    saveWord(en) { const t = B.TERMS.find(x => x.en === en); t.saved = !t.saved; V.draw(); V.toast(t.saved ? 'Saved.' : 'Removed from saved.'); },
    verifyWord(en) { const t = B.TERMS.find(x => x.en === en); t.verified = !t.verified; V.draw(); V.toast(t.verified ? 'Marked as checked for the school.' : 'No longer marked as checked.'); },
    withdraw(en) { V.sure({ title: `Withdraw “${en}”?`, body: 'Other teachers will no longer see it in the word bank.', ok: 'Withdraw', done: () => { B.TERMS.splice(B.TERMS.findIndex(x => x.en === en), 1); V.draw(); V.toast('Withdrawn.'); } }); },
    addWord(en) {
      V.modal({ title: `Add “${en}” to a chapter`, sub: 'It goes into that chapter’s word list.', size: 'small',
        body: `<div class="picks">${[['Exploring Magnets', 'Class 6 – A · Hindi'], ['How plants make food', 'Science Club · Hindi']].map(([n, c], k) => `<label class="pickcard"><input type="radio" name="ch" ${k ? '' : 'checked'}><b>${n}</b><small>${c}</small></label>`).join('')}</div>`,
        foot: `<button class="btn" data-act="shut">Cancel</button><button class="btn main" data-act="say" data-arg="“${en}” was added to the chapter.">Add</button>` });
    },
    shareWords() {
      V.modal({ title: 'Share your locked words', sub: 'Choose the words other teachers may use.',
        body: `<label class="switch"><input type="checkbox" checked data-on="allWords"><i></i>Select all</label><ul class="checklist">${[['बीज', 'seed'], ['जड़', 'root'], ['पत्ती', 'leaf'], ['प्रकाश', 'light']].map(([h, e]) => `<li><label><input type="checkbox" checked><b lang="hi">${h}</b><span>${e}</span><small>How plants make food</small></label></li>`).join('')}</ul>`,
        foot: '<button class="btn" data-act="shut">Cancel</button><button class="btn main" data-act="say" data-arg="Your words are now shared with the school.">Share</button>' });
    }
  });
  ON.allWords = on => document.querySelectorAll('.checklist input').forEach(i => { i.checked = on; });

  // ---------------------------------------------------------------- print studio: what you see is what comes out
  const P = ST.print = { card: 'science', level: 'standard', summary: true, glossary: true, questions: true, key: false };
  const cardPaper = () => {
    const s = SUBJECTS[P.card], c = CLASSES[s.cls];
    return `<div class="paper card-paper" style="${colours(B.COVER[s.name])}"><div class="paper-top">${cover(B.COVER[s.name])}<div><b>${c.name} · ${s.name}</b><small>eLearn AI · your class card</small></div></div>
      <div class="paper-mid">${qr()}<ol><li>Scan the QR code or open the eLearn app on a phone or computer.</li><li>Sign in with the email address and password from your teacher. You choose your own password the first time.</li><li>Chapters download once and then work without the internet.</li></ol></div>
      <p class="paper-code">Class code <b>${s.code}</b></p></div>`;
  };
  const lines = (n, short) => Array.from({ length: n }, (_, k) => `<i style="width:${k % 4 === 3 ? short : 100}%"></i>`).join('');
  const handoutPaper = () => `<div class="paper hand"><small>Class 6 – A · Science · version 5</small><h2>चुंबकों को जानें</h2>
    <p lang="hi">${SENTENCES.slice(0, P.level === 'simple' ? 3 : P.level === 'standard' ? 5 : 8).map(s => P.level === 'source' ? s.en : s.hi).join(' ')}</p>
    ${P.summary ? `<h3>In short</h3>${lines(3, 60)}` : ''}${P.glossary ? `<h3>Words</h3><p>${B.TERMS.slice(0, 4).map(t => `<b>${t.t.Hindi}</b> ${t.en}`).join(' · ')}</p>` : ''}
    ${P.questions ? `<h3>Questions</h3><ol>${['समान ध्रुव पास लाने पर क्या होता है?', 'दिक्सूचक की सुई क्या है?', 'चुंबक के कितने ध्रुव होते हैं?'].map(q => `<li lang="hi">${q}</li>`).join('')}</ol>` : ''}
    ${P.questions && P.key ? '<h3>Answers</h3><p lang="hi">1. दूर धकेलते हैं। 2. एक छोटा चुंबक। 3. दो।</p>' : ''}<div class="paper-foot">${qr()}<small>Scan to open the chapter in the app</small></div></div>`;
  const repaper = () => { const p = document.getElementById('preview'); p.innerHTML = location.hash.includes('handout') ? handoutPaper() : cardPaper(); if (!V.calm()) p.animate([{ opacity: .3, scale: .985 }, { opacity: 1, scale: 1 }], { duration: 240, easing: 'ease-out' }); };
  const READY = [['Exploring Magnets', 'Science · 6', 'Poles, attraction and repulsion, and magnets around us, with two things to try.', 'science/atom/0'], ['How Plants Make Food', 'Science · 7', 'Leaves, chlorophyll, what goes in and what comes out.', 'biology/leaf/1'], ['The Water Cycle', 'Science · 6', 'Evaporation, condensation, rain and why water keeps coming back.', 'science/telescope/1'], ['Understanding Fractions', 'Mathematics · 7', 'Parts of a whole, equivalent fractions and adding them.', 'maths/dots/0'], ['How a Panchayat Works', 'Social Science · 8', 'Gram Sabha, Panchayat, elections and what the village can decide.', 'social/monument/0'], ['The Cell', 'Science · 9', 'The parts of plant and animal cells and what each one does.', 'science/microscope/2']];
  V.pages.print = {
    nav: () => 'library', hue: () => 35,
    crumbs: a => [['#/words', 'Library'], ['', a === 'handout' ? 'Handout' : a === 'ready' ? 'Ready chapters' : 'Class card']],
    panel: a => libPanel(a === 'handout' ? 'handout' : a === 'ready' ? 'ready' : 'card'),
    view: a => {
      if (a === 'ready') return `<header class="pg enter"><div><h1>Ready chapters</h1><p>Short chapters written for eLearn. Use one as it is, or change it and make it yours.</p></div></header>
        <ul class="shelf ready">${READY.map(([t, m, d, c], k) => `<li class="book enter" style="--i:${k};${colours(c)}"><a class="book-3d" href="review2.html#add" aria-label="Use ${t}"><span class="pages"></span><span class="front">${cover(c)}</span></a><div class="book-info"><small>${m}</small><b>${t}</b><small>${d}</small><div class="row"><a class="btn main" href="review2.html#add">Use this</a><button class="btn" data-act="say" data-arg="Downloads the chapter text.">${icon('down')}Text</button></div></div></li>`).join('')}</ul>`;
      const hand = a === 'handout';
      return `<header class="pg enter"><div><h1>${hand ? 'Handout' : 'Class card'}</h1><p>${hand ? 'A paper copy of a published chapter, for students without a phone.' : 'One card to hand to each student.'}</p></div></header>
        <div class="print-studio"><div class="controls enter">
          ${hand ? `<h3>Chapter</h3><p>Exploring Magnets · 6 – A</p><h3>Reading level</h3>${seg('level', [['source', 'Source'], ['standard', 'Standard'], ['simple', 'Simple']], P.level, 'Reading level')}<h3>Include</h3>${[['summary', 'Summary'], ['glossary', 'Glossary'], ['questions', 'Questions'], ['key', 'Answer key']].map(([k, w]) => `<label class="switch"><input type="checkbox" data-on="part" data-part="${k}" ${P[k] ? 'checked' : ''}><i></i>${w}</label>`).join('')}`
            : `<h3>Which class?</h3>${pick('card', Object.entries(SUBJECTS).filter(([, s]) => s.mine).map(([k, s]) => [k, `${CLASSES[s.cls].name} · ${s.name}`]), P.card, 'Class')}
               <button class="btn" data-act="copy" data-arg="${SUBJECTS[P.card].code}">${icon('copy')}Copy class code</button><button class="btn" data-act="copy" data-arg="http://localhost:5105">${icon('link')}Copy app link</button><button class="btn" data-act="qrFile">${icon('down')}Download QR</button>
               <p class="note">${icon('lock')}The card has no names or passwords on it.</p>`}
          <button class="btn main big" data-act="doPrint">${icon('print')}Print</button><small class="muted">Choose “Save as PDF” in the print window to keep a copy.</small></div>
          <div id="preview" class="enter" style="--i:2">${hand ? handoutPaper() : cardPaper()}</div></div>`;
    }
  };
  ON.card = v => { P.card = v; V.draw(); };
  ON.part = (on, el) => { P[el.dataset.part] = on; repaper(); };
  ACT.qrFile = () => {
    const svg = document.querySelector('#preview .qr').outerHTML.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="460" height="460" style="background:#fff" ');
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    Object.assign(document.createElement('a'), { href: url, download: 'class-qr-sample.svg' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    V.toast('Downloaded class-qr-sample.svg');
  };
  Object.assign(ACT, {
    level(v) { P.level = v; document.querySelectorAll('[data-act=level]').forEach(b => b.setAttribute('aria-pressed', b.dataset.arg === v)); repaper(); },
    doPrint() { window.print(); }
  });

  // ---------------------------------------------------------------- settings: one page, with its index in the panel
  const SECTIONS = [['profile', 'users', 'Profile'], ['look', 'sun', 'Look and movement'], ['password', 'lock', 'Password'], ['signin', 'link', 'Ways to sign in'], ['delete', 'trash', 'Delete account']];
  const linked = ST.linked = { Google: false, Microsoft: false };
  V.pages.settings = {
    nav: () => '', hue: () => 265, crumbs: () => [['', 'Settings']],
    panel: a => `<h2>Settings</h2><ul class="p-list" id="set-nav">${SECTIONS.map(([k, ic, w]) => `<li><button data-act="jump" data-arg="${k}" aria-current="${(a || 'profile') === k}">${icon(ic)}<span>${w}</span></button></li>`).join('')}</ul>`,
    view: () => {
      const root = document.documentElement.dataset;
      return `<div class="settings"><header class="pg enter"><div><h1>Settings</h1><p>Your account, and how the website looks to you.</p></div></header>
        <section class="box enter" id="set-profile" style="--i:1"><h2>Profile</h2><div class="who">${V.face('Priya Menon', 'big')}<div><b>Priya Menon <span class="chip info">Teacher</span></b><small>priya.menon@school.example</small></div></div>
          <div class="chips">${Object.entries(SUBJECTS).filter(([, s]) => s.mine).map(([k, s]) => `<a class="chip" href="#/subject/${k}">${CLASSES[s.cls].name} · ${s.name}</a>`).join('')}</div><p class="note">${icon('lock')}Your school admin can change your name, email or role.</p></section>
        <section class="box enter" id="set-look" style="--i:2"><h2>Look and movement</h2><div class="looks">${[['', 'Like my computer'], ['light', 'Light'], ['dark', 'Dark']].map(([v, w]) => `<button data-act="theme" data-arg="${v}" aria-pressed="${(root.theme || '') === v}"><span class="look ${v || 'auto'}"><i></i><i></i><i></i></span>${w}</button>`).join('')}</div>
          <h3>Movement</h3>${seg('motion', [['', 'Lively'], ['calm', 'Calm']], root.motion || '', 'Movement')}<p class="muted">Calm keeps only soft fades. A computer set to “reduce motion” is always calm.</p></section>
        <section class="box enter" id="set-password" style="--i:3"><h2>Password</h2><div class="form-col"><label class="field">Current password<input type="password" autocomplete="off"></label><label class="field">New password<input type="password" data-on="newPass" autocomplete="off"></label>
          <span class="strength" id="strength" data-s="0"><i></i><i></i><i></i><i></i><small>At least 8 characters. Several words together are easy to remember.</small></span><label class="field">New password again<input type="password" autocomplete="off"></label>
          <p class="muted">Saving signs you out everywhere else.</p><div class="row"><button class="btn main" data-act="say" data-arg="Password saved.">Save password</button><button class="link" data-act="say" data-arg="An email with a link is on its way.">${icon('mail')}Email me a link instead</button></div></div></section>
        <section class="box enter" id="set-signin" style="--i:4"><h2>Ways to sign in</h2><p class="muted">Only your name and email address are shared.</p><ul class="rows">${Object.entries(linked).map(([n, on]) => `<li><span class="letter">${n[0]}</span><div><b>${n}</b><small>${on ? 'Connected' : 'Not connected'}</small></div><button class="btn" data-act="link" data-arg="${n}">${on ? 'Disconnect' : 'Connect'}</button></li>`).join('')}</ul></section>
        <section class="box enter danger-box" id="set-delete" style="--i:5"><h2>Delete account</h2><ul><li>Your account, sign-ins and place in every class are removed.</li><li>Your name is taken off the activity log. Lessons you made stay in the class.</li><li>Download your class lists first if you need them.</li></ul><button class="btn danger" data-act="deleteMe">${icon('trash')}Delete my account</button></section></div>`;
    },
    mount: a => {
      if (a) document.getElementById(`set-${a}`)?.scrollIntoView();
      V.spy = new IntersectionObserver(list => {
        const top = list.find(e => e.isIntersecting);
        if (top) document.querySelectorAll('#set-nav button').forEach(b => b.setAttribute('aria-current', `set-${b.dataset.arg}` === top.target.id));
      }, { rootMargin: '-20% 0px -65% 0px' });
      document.querySelectorAll('.settings section').forEach(s => V.spy.observe(s));
    }
  };
  ON.newPass = v => { document.getElementById('strength').dataset.s = !v ? 0 : 1 + Number(v.length >= 8) + Number(v.length >= 14) + Number(/\s|-/.test(v) && v.length >= 12); };
  Object.assign(ACT, {
    jump(k) { document.getElementById(`set-${k}`)?.scrollIntoView({ behavior: V.calm() ? 'auto' : 'smooth' }); },
    motion(v) { if (v) document.documentElement.dataset.motion = v; else delete document.documentElement.dataset.motion; V.draw(); },
    link(n) {
      if (!linked[n]) { linked[n] = true; V.draw(); return V.toast(`${n} is connected.`); }
      V.sure({ title: `Disconnect ${n}?`, body: `You will sign in with your password instead of ${n}.`, ok: 'Disconnect', done: () => { linked[n] = false; V.draw(); V.toast(`${n} disconnected.`); } });
    },
    deleteMe() { V.sure({ title: 'Delete your account?', body: 'Enter your password to confirm. This cannot be undone.', type: 'password', hint: 'Current password', ok: 'Delete my account', done: () => V.toast('This is only a mockup. Nothing was deleted.') }); }
  });
})();
