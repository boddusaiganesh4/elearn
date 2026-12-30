// All classes, one class (subjects and students) and one subject (shelf, board, textbook, questions, invite).
(function () {
  const V = window.V;
  const { B, icon, esc, art, colours, cover, face, anon, ST, ACT, ON, seg, pick, finder, empty, pager, qr } = V;
  const { CLASSES, SUBJECTS, CHAPTERS, NAMES, COVER, LANGS, mail, VOICE, MISSING } = B;
  const chaptersOf = id => CHAPTERS[id] || [];
  const totalChapters = c => c.subjects.reduce((n, s) => n + chaptersOf(s).length, 0);
  const waitingIn = sub => B.THREADS.filter(t => t.waiting && t.sub === sub).reduce((n, t) => n + t.ask.length, 0);
  const waitingOf = c => c.subjects.reduce((n, s) => n + waitingIn(s), 0);
  const bar = (part, whole) => `<span class="bar"><i style="width:${whole ? Math.max(part ? 4 : 0, part / whole * 100) : 0}%"></i></span>`;

  // ---------------------------------------------------------------- all classes
  const L = ST.list = { find: '', lang: '', grade: '', sort: 'grade', view: 'grid' };
  const shownClasses = () => Object.entries(CLASSES).filter(([, c]) =>
    (!L.find || `${c.name} ${c.subjects.map(s => SUBJECTS[s].name).join(' ')}`.toLowerCase().includes(L.find.toLowerCase()))
    && (!L.lang || c.subjects.some(s => SUBJECTS[s].lang === L.lang)) && (!L.grade || String(c.grade) === L.grade))
    .sort(([, a], [, b]) => L.sort === 'name' ? a.name.localeCompare(b.name) : L.sort === 'new' ? b.made - a.made : a.grade - b.grade || a.made - b.made);
  const card = ([id, c], k) => `<li class="tile enter" data-key="${id}" style="--i:${k};--h:${c.hue};${colours(c.cover)}"><a href="#/class/${id}">
    <span class="tile-art vt-src" data-vt="class/${id}">${art(c.art)}<b>${c.short}</b></span>
    <span class="tile-body"><b>${c.name}</b><span class="dots">${c.subjects.map(s => `<i style="${colours(COVER[SUBJECTS[s].name])}" title="${SUBJECTS[s].name}"></i>`).join('')}<small>${c.subjects.length === 1 ? SUBJECTS[c.subjects[0]].name : `${c.subjects.length} subjects`} · ${SUBJECTS[c.subjects[0]].lang}</small></span>
    <span class="nums"><span><b data-count="${c.students}">0</b> students</span><span><b data-count="${totalChapters(c)}">0</b> chapters</span></span>
    ${bar(c.have, c.students)}<small>${c.have ? `${c.have} of ${c.students} have the latest chapter` : 'Nothing published yet'}</small></span>
    ${waitingOf(c) ? `<em class="flag">${waitingOf(c)} question${waitingOf(c) === 1 ? '' : 's'}</em>` : ''}</a></li>`;
  const classResults = () => {
    const list = shownClasses();
    if (!list.length) return empty('lens', 'No class matches', 'Try another word, or clear the filters.', '<button class="btn" data-act="lclear">Clear filters</button>');
    const groups = L.sort === 'grade' ? [...new Set(list.map(([, c]) => c.grade))].map(g => [`Grade ${g}`, list.filter(([, c]) => c.grade === g)]) : [['', list]];
    return groups.map(([title, part]) => `${title ? `<h2 class="group">${title}</h2>` : ''}<ul class="tiles ${L.view === 'list' ? 'as-list' : ''}">${part.map(card).join('')}</ul>`).join('')
      + `<p class="count-line">Showing ${list.length} of ${Object.keys(CLASSES).length} classes</p>`;
  };
  const classPanel = () => `<h2>Classes</h2>
    <ul class="p-list">${Object.entries(CLASSES).map(([id, c]) => `<li><a href="#/class/${id}"><i class="swatch" style="--h:${c.hue}"></i><span>${c.name}</span><em>${waitingOf(c) || ''}</em></a></li>`).join('')}</ul>
    <h3>Your subjects</h3>
    <ul class="p-list">${Object.entries(SUBJECTS).filter(([, s]) => s.mine).map(([id, s]) => `<li><a href="#/subject/${id}"><i class="swatch" style="--h:${CLASSES[s.cls].hue}"></i><span>${s.name} · ${CLASSES[s.cls].short}</span></a></li>`).join('')}</ul>`;

  V.pages.classes = {
    nav: () => 'classes', hue: () => 250, crumbs: () => [['', 'Classes']], panel: classPanel,
    view: () => `<header class="pg enter"><div><h1>Classes</h1><p>One tile for each grade and section.</p></div><button class="btn main" data-act="newClass">${icon('plus')}New class</button></header>
      <div class="bar-tools enter" style="--i:1">${finder('lfind', L.find, 'Search a class or a subject')}
        ${pick('llang', [['', 'All languages'], ...[...new Set(Object.values(SUBJECTS).map(s => s.lang))].map(l => [l, l])], L.lang, 'Language')}
        ${pick('lgrade', [['', 'All grades'], ...[...new Set(Object.values(CLASSES).map(c => c.grade))].map(g => [String(g), `Grade ${g}`])], L.grade, 'Grade')}
        ${pick('lsort', [['grade', 'By grade'], ['name', 'By name'], ['new', 'Newest first']], L.sort, 'Sort by')}
        <span class="grow"></span>${seg('lview', [['grid', icon('grid')], ['list', icon('list')]], L.view, 'Grid or list')}</div>
      <div id="results">${classResults()}</div>`
  };
  const relist = () => V.flip(() => document.getElementById('results'), () => { const box = document.getElementById('results'); box.innerHTML = classResults(); box.querySelectorAll('.enter').forEach(e => e.classList.remove('enter')); V.count(box, false); });
  ON.lfind = v => { L.find = v; relist(); };
  ON.llang = v => { L.lang = v; relist(); };
  ON.lgrade = v => { L.grade = v; relist(); };
  ON.lsort = v => { L.sort = v; relist(); };
  Object.assign(ACT, {
    lview(v) { L.view = v; V.draw(); },
    lclear() { L.find = L.lang = L.grade = ''; V.draw(); }
  });

  // ---------------------------------------------------------------- one class
  const K = ST.klass = { view: 'faces', find: '', sort: 'name', down: false, page: 1, only: 'all' };
  const roster = id => NAMES[id].map((name, k) => ({ name, email: mail(name), voice: VOICE.has(name), missing: id === '6a' ? MISSING[name] || [] : [], added: k % 3 ? '24 Dec' : '29 Dec', order: (k % 3 ? 24 : 29) * 100 + k }));
  const shownStudents = id => roster(id).filter(s => (K.only !== 'voice' || s.voice) && (K.only !== 'missing' || s.missing.length) && (!K.find || `${s.name} ${s.email}`.toLowerCase().includes(K.find.toLowerCase())))
    .sort((a, b) => (K.sort === 'name' ? a.name.localeCompare(b.name) : a.order - b.order) * (K.down ? -1 : 1));
  const subjectsNote = (c, s) => s.missing.length ? `<span class="chip warn">${c.subjects.length - s.missing.length} of ${c.subjects.length}</span>` : `<span class="chip ok">All ${c.subjects.length}</span>`;
  function students(id) {
    const c = CLASSES[id];
    const list = shownStudents(id);
    if (!list.length) return empty('lens', 'No student found', 'Try another name or show everyone.');
    if (K.view === 'faces') {
      return `<ul class="faces">${list.map((s, k) => `<li data-key="${s.email}" style="--i:${Math.min(k, 20)}" class="enter"><button data-act="student" data-arg="${id}|${esc(s.name)}">${face(s.name, 'big')}<b>${s.name}</b>${s.voice ? '<small class="chip info">Voice home</small>' : s.missing.length ? '<small class="chip warn">Not in every subject</small>' : '<small>&nbsp;</small>'}</button></li>`).join('')}</ul>`;
    }
    const last = Math.max(1, Math.ceil(list.length / 10));
    K.page = Math.min(K.page, last);
    const th = (by, w) => `<th aria-sort="${K.sort === by ? (K.down ? 'descending' : 'ascending') : 'none'}"><button data-act="ksort" data-arg="${by}">${w} <i>${K.sort === by ? (K.down ? '↓' : '↑') : ''}</i></button></th>`;
    return `<div class="table"><table><thead><tr>${th('name', 'Student')}<th>Subjects</th><th>App opens on</th>${th('added', 'Added')}<th><span class="sr">Actions</span></th></tr></thead>
      <tbody>${list.slice((K.page - 1) * 10, K.page * 10).map(s => `<tr data-key="${s.email}"><th scope="row">${face(s.name)}<span><b>${s.name}</b><small>${s.email}</small></span></th>
        <td>${subjectsNote(c, s)}${s.missing.length ? ` <button class="link" data-act="say" data-arg="${s.name} is now in every subject.">Add to the rest</button>` : ''}</td>
        <td>${s.voice ? '<span class="chip info">Voice home</span>' : 'Standard'}</td><td class="muted">${s.added}</td>
        <td class="end"><button class="ib" data-act="studentMenu" data-arg="${id}|${esc(s.name)}" aria-label="Actions for ${s.name}">${icon('dots')}</button></td></tr>`).join('')}</tbody></table></div>
      ${pager('kpage', K.page, 10, list.length)}`;
  }
  const restudents = id => V.flip(() => document.getElementById('students'), () => { const box = document.getElementById('students'); box.innerHTML = students(id); box.querySelectorAll('.enter').forEach(e => e.classList.remove('enter')); });
  const subjectRow = (sid, k) => {
    const s = SUBJECTS[sid], list = chaptersOf(sid);
    const live = list.filter(x => x.version).length;
    return `<li class="enter" style="--i:${k};${colours(COVER[s.name])}"><a href="#/subject/${sid}">
      <span class="shelf-peek vt-src" data-vt="subject/${sid}">${list.slice(0, 4).map(x => `<i style="${colours(x.cover)}">${cover(x.cover)}</i>`).join('') || `<i>${cover(COVER[s.name])}</i>`}</span>
      <span class="s-name"><b>${s.name}</b><small>${s.teacher}${s.mine ? ' (you)' : ''} · ${s.book}</small></span>
      <span class="s-prog">${bar(live, list.length)}<small>${list.length ? `${live} of ${list.length} published` : 'No chapters yet'}</small></span>
      <span>${waitingIn(sid) ? `<em class="chip warn">${waitingIn(sid)} waiting</em>` : ''}</span>${icon('arrow', 'go')}</a></li>`;
  };
  const hero = (c, art1, over, title, sub, stats, vt = true) => `<header class="hero enter ${vt ? 'vt-hero' : ''}" style="${colours(c)}">${art(art1, 'h-art')}<p class="over">${over}</p><h1>${title}</h1><p>${sub}</p><div class="h-stats">${stats}</div></header>`;

  V.pages.class = {
    nav: a => `class/${a}`, hue: a => CLASSES[a]?.hue || 255,
    crumbs: a => [['#/classes', 'Classes'], ['', CLASSES[a]?.name || 'Class']],
    panel: (a, b) => {
      const c = CLASSES[a] || CLASSES['6a'];
      return `<h2>${c.name}</h2><p class="p-sub">Grade ${c.grade} · ${c.students} students</p>
        <ul class="p-list"><li><a href="#/class/${a}" aria-current="${b !== 'students'}">${icon('book')}<span>Subjects</span><em>${c.subjects.length}</em></a></li>
          <li><a href="#/class/${a}/students" aria-current="${b === 'students'}">${icon('users')}<span>Students</span><em>${c.students}</em></a></li></ul>
        <h3>Subjects</h3><ul class="p-list">${c.subjects.map(s => `<li><a href="#/subject/${s}"><i class="swatch" style="--h:${c.hue}"></i><span>${SUBJECTS[s].name}</span><em>${chaptersOf(s).length || ''}</em></a></li>`).join('')}</ul>
        <button class="btn wide" data-act="addSubject" data-arg="${a}">${icon('plus')}Add a subject</button>`;
    },
    view: (a, b) => {
      const c = CLASSES[a] || CLASSES['6a'], id = CLASSES[a] ? a : '6a';
      const tab = b === 'students' ? 'students' : 'subjects';
      return `${hero(c.cover, c.art, `Grade ${c.grade}`, c.name, 'Class teacher: Priya Menon', `<span><b data-count="${c.students}">0</b> students</span><span><b data-count="${c.subjects.length}">0</b> ${c.subjects.length === 1 ? 'subject' : 'subjects'}</span><span><b data-count="${c.have}">0</b> phones up to date</span><button data-act="addStudent" data-arg="${id}">${icon('plus')}Add a student</button>`)}
        <nav class="tabs" aria-label="${c.name}"><a href="#/class/${id}" aria-current="${tab === 'subjects'}">Subjects <em>${c.subjects.length}</em></a><a href="#/class/${id}/students" aria-current="${tab === 'students'}">Students <em>${c.students}</em></a></nav>
        ${tab === 'subjects' ? `<ul class="s-rows">${c.subjects.map(subjectRow).join('')}<li class="enter" style="--i:${c.subjects.length}"><button class="add-row" data-act="addSubject" data-arg="${id}">${icon('plus')}Add a subject</button></li></ul>`
          : `<div class="bar-tools">${finder('kfind', K.find, 'Search by name or email')}${seg('konly', [['all', 'Everyone'], ['voice', 'Voice home'], ['missing', 'Missing a subject']], K.only, 'Which students')}<span class="grow"></span>
              ${seg('kview', [['faces', icon('grid')], ['table', icon('list')]], K.view, 'Faces or table')}<button class="btn" data-act="classList" data-arg="${id}">${icon('down')}Class list</button></div>
             <div id="students" data-id="${id}">${students(id)}</div>`}`;
    }
  };
  const cid = () => document.getElementById('students')?.dataset.id;
  ON.kfind = v => { K.find = v; K.page = 1; restudents(cid()); };
  Object.assign(ACT, {
    konly(v) { K.only = v; K.page = 1; V.draw(); },
    kview(v) { K.view = v; V.draw(); },
    ksort(by) { if (K.sort === by) K.down = !K.down; else { K.sort = by; K.down = false; } restudents(cid()); },
    kpage(p) { K.page = Number(p); restudents(cid()); },
    classList(id) { V.csv(`class-${id}-students.csv`, [['name', 'email', 'app opens on'], ...roster(id).map(s => [s.name, s.email, s.voice ? 'Voice home' : 'Standard'])]); },
    studentMenu(a, el) { const [id, name] = a.split('|'); V.menu(el, [['users', 'Profile and app home', 'student', a], ['chat', 'Messages', 'goHash', '#/messages'], ['trash', 'Remove from class', 'removeStudent', a, 'danger']], name); },
    student(a) {
      const [id, name] = a.split('|');
      const s = roster(id).find(x => x.name === name), c = CLASSES[id];
      V.sheet({
        title: name, sub: `${s.email} · ${c.name}`,
        body: `<div class="center">${face(name, 'huge')}</div><h3>What their app opens on</h3>${homePicker(s.voice)}<h3>Subjects</h3><div class="chips">${c.subjects.map(x => `<span class="chip ${s.missing.includes(x) ? 'warn' : 'ok'}">${SUBJECTS[x].name}${s.missing.includes(x) ? ' · not added' : ''}</span>`).join('')}</div>`,
        foot: `<button class="btn main" data-act="saveHome" data-arg="${a}">Save</button>${s.missing.length ? `<button class="btn" data-act="say" data-arg="${name} is now in every subject.">Add to the rest</button>` : ''}<span class="grow"></span><button class="btn quiet danger-text" data-act="removeStudent" data-arg="${a}">Remove</button>`
      });
    },
    saveHome(a) {
      const name = a.split('|')[1];
      const voice = document.querySelector('input[name=home][value=voice]').checked;
      if (voice) VOICE.add(name); else VOICE.delete(name);
      V.shut();
      V.draw();
      V.toast(`${name}’s app opens on ${voice ? 'Voice home' : 'the standard home'} next time it is online.`);
    },
    removeStudent(a) {
      const [id, name] = a.split('|');
      V.sure({ title: `Remove ${name}?`, body: `${name} is taken off ${CLASSES[id].name}. Their account stays.`, ok: 'Remove from class', done: () => { NAMES[id] = NAMES[id].filter(x => x !== name); CLASSES[id].students--; V.draw(); V.toast(`${name} was removed.`); } });
    },
    goHash(h) { V.shut(); location.hash = h; },
    addStudent(id) {
      const c = CLASSES[id];
      V.modal({
        title: 'Add a student', sub: `They join ${c.name} in every subject you teach there.`,
        body: `<label class="field">Email address<input type="email" id="as-mail" autocomplete="off" placeholder="asha@school.example"></label>
          <label class="field">Name<input id="as-name" autocomplete="off"><small>Needed for a new account.</small></label><h3>What their app opens on</h3>${homePicker(false)}`,
        foot: `<button class="btn" data-act="shut">Cancel</button><button class="btn main" data-act="makeStudent" data-arg="${id}">Add</button>`
      });
    },
    makeStudent(id) {
      const name = document.getElementById('as-name').value.trim(), email = document.getElementById('as-mail').value.trim();
      if (!/.+@.+\..+/.test(email)) return document.getElementById('as-mail').focus();
      if (!name) return document.getElementById('as-name').focus();
      NAMES[id].push(name);
      CLASSES[id].students++;
      if (document.querySelector('input[name=home][value=voice]').checked) VOICE.add(name);
      V.draw();
      ACT.credentials([[name, email]]);
    },
    /** The one time a temporary password is shown. */
    credentials(people) {
      const word = k => `kite-river-${41 + k * 7}-moon`;
      V.ST.made = people.map(([n, e], k) => [n, e, word(k)]);
      V.modal({
        title: people.length > 1 ? `${people.length} accounts are ready` : 'The account is ready',
        sub: 'Temporary passwords are shown only now. Copy them or download the file, and hand them over privately.',
        body: `<ul class="creds">${V.ST.made.map(([n, e, p], k) => `<li style="--i:${k}">${face(n)}<span><b>${esc(n)}</b><small>${esc(e)}</small></span><code>${p}</code><button class="ib" data-act="copy" data-arg="${p}" aria-label="Copy password">${icon('copy')}</button></li>`).join('')}</ul>`,
        foot: `<button class="btn" data-act="credsFile">${icon('down')}Download</button><button class="btn main" data-act="shut">Done</button>`
      });
    },
    credsFile() { V.csv('sign-in-details.csv', [['name', 'email', 'temporaryPassword'], ...V.ST.made]); },
    newClass() { W.step = 0; wizard(); },
    addSubject(id) {
      const c = CLASSES[id];
      V.modal({
        title: `Add a subject to ${c.name}`,
        body: `<label class="field">Subject<input id="ns-name" list="ns-list" autocomplete="off"><datalist id="ns-list">${Object.keys(COVER).filter(n => !c.subjects.some(s => SUBJECTS[s].name === n)).map(n => `<option value="${n}">`).join('')}</datalist></label>
          <label class="field">Language<span class="pick wide"><select id="ns-lang">${LANGS.map(l => `<option ${l === SUBJECTS[c.subjects[0]].lang ? 'selected' : ''}>${l}</option>`).join('')}</select>${icon('chev')}</span></label>
          <label class="field">Textbook (optional)<input id="ns-book" autocomplete="off"></label>
          <label class="field">Its chapters, one title per line<textarea rows="4" id="ns-chapters"></textarea><small>Numbers are added for you.</small></label>
          <label class="switch"><input type="checkbox" checked><i></i>Add the ${c.students} students of ${c.name} too</label>`,
        foot: `<button class="btn" data-act="shut">Cancel</button><button class="btn main" data-act="makeSubject" data-arg="${id}">Add subject</button>`
      });
    },
    makeSubject(id) {
      const name = document.getElementById('ns-name').value.trim();
      if (!name) return document.getElementById('ns-name').focus();
      const key = `new-${Object.keys(SUBJECTS).length}`;
      SUBJECTS[key] = { cls: id, name, teacher: B.me, mine: true, book: document.getElementById('ns-book').value.trim() || 'No textbook yet', lang: document.getElementById('ns-lang').value, code: 'NEW4XK' };
      COVER[name] = COVER[name] || 'english/notes/0';
      CLASSES[id].subjects.push(key);
      V.shut();
      V.draw();
      V.toast(`${esc(name)} was added.`);
    }
  });
  const homePicker = voice => `<div class="picks">${[['standard', 'Standard home', 'Classes, chapters and tasks to look through. The small voice bubble is there too.', !voice], ['voice', 'Voice home', 'For a student who is blind or has low vision. After the fingerprint there is one big bubble.', voice]].map(([v, t, d, on]) => `<label class="pickcard"><input type="radio" name="home" value="${v}" ${on ? 'checked' : ''}><b>${t}</b><small>${d}</small></label>`).join('')}</div><p class="note">${icon('lock')}Only this student’s teachers and the school can see this choice.</p>`;

  // ---------------------------------------------------------------- the three steps of a new class
  const W = { step: 0, grade: 7, section: 'B', subjects: new Set(['Science']), lang: 'Hindi' };
  function wizard() {
    const choose = (act, list, on) => `<div class="chips big">${list.map(v => `<button data-act="${act}" data-arg="${v}" aria-pressed="${on(v)}">${v}</button>`).join('')}</div>`;
    const step = [
      `<h3>Which grade?</h3>${choose('wgrade', [5, 6, 7, 8, 9, 10], v => W.grade === v)}<h3>Section</h3>${choose('wsection', ['A', 'B', 'C', 'D'], v => W.section === v)}`,
      `<h3>Which subjects?</h3><p class="muted">Pick all you want. You can add more later.</p>${choose('wsubject', Object.keys(COVER), v => W.subjects.has(v))}`,
      `<h3>Which language do students learn in?</h3>${choose('wlang', LANGS, v => W.lang === v)}<p class="muted">Every chapter keeps the English beside it. Have a speaker of the language check the first chapter.</p>`
    ][W.step];
    const names = ['Class', 'Subjects', 'Language'];
    const body = `<div class="wizard"><aside style="${colours('maths/protractor/0')}">${art('book')}<div class="wz-card"><b>Class ${W.grade} – ${W.section}</b><span>${[...W.subjects].map(s => `<i>${s}</i>`).join('') || '<i>No subject yet</i>'}</span><small>${W.lang}</small></div></aside>
      <div><ol class="wz-steps">${names.map((n, k) => `<li class="${k < W.step ? 'done' : k === W.step ? 'now' : ''}"><i>${k < W.step ? icon('tick') : k + 1}</i>${n}</li>`).join('')}</ol><div class="wz-body">${step}</div></div></div>`;
    const foot = `${W.step ? '<button class="btn" data-act="wstep" data-arg="-1">Back</button>' : ''}<span class="grow"></span><button class="btn main" data-act="${W.step === 2 ? 'makeClass' : 'wstep'}" data-arg="1" ${W.subjects.size ? '' : 'disabled'}>${W.step === 2 ? 'Create class' : 'Next'}${icon('arrow')}</button>`;
    const there = document.querySelector('.modal.wide');
    if (there) { there.querySelector('.m-body').innerHTML = body; there.querySelector('footer').innerHTML = foot; }
    else V.modal({ title: 'New class', size: 'wide', body, foot });
  }
  Object.assign(ACT, {
    wgrade(v) { W.grade = Number(v); wizard(); }, wsection(v) { W.section = v; wizard(); }, wlang(v) { W.lang = v; wizard(); },
    wsubject(v) { if (W.subjects.has(v)) W.subjects.delete(v); else W.subjects.add(v); wizard(); },
    wstep(d) { W.step += Number(d); wizard(); },
    makeClass() {
      const id = `${W.grade}${W.section.toLowerCase()}`, name = `Class ${W.grade} – ${W.section}`;
      if (CLASSES[id]) return V.toast(`${name} is already there. Pick another section.`);
      const subjects = [...W.subjects].map((s, k) => {
        SUBJECTS[`${id}-${k}`] = { cls: id, name: s, teacher: B.me, mine: true, book: 'No textbook yet', lang: W.lang, code: Math.random().toString(36).slice(2, 8).toUpperCase() };
        return `${id}-${k}`;
      });
      CLASSES[id] = { name, short: id.toUpperCase(), grade: W.grade, hue: (Object.keys(CLASSES).length * 67 + 200) % 360, cover: COVER[SUBJECTS[subjects[0]].name], art: 'book', students: 0, have: 0, subjects, made: Object.keys(CLASSES).length + 1 };
      NAMES[id] = [];
      V.shut();
      location.hash = `#/class/${id}`;
      V.confetti();
      V.toast(`${name} is ready. Now add its students.`);
    }
  });

  // ---------------------------------------------------------------- one subject
  const S = ST.subject = { view: 'shelf' };
  const STATE = x => x.failed ? ['bad', 'Drafting stopped'] : x.paused ? ['warn', 'Paused'] : x.pct ? ['info', `Drafting ${x.pct}%`] : x.stage === 'published' ? ['ok', `Live · version ${x.version}`] : x.stage === 'built' ? ['info', 'Ready to publish'] : x.stage === 'sources' ? ['', 'Needs a file'] : x.version ? ['warn', 'Being edited'] : ['warn', 'Ready to check'];
  const HREF = x => x.n === 4 ? (x.stage === 'published' ? 'review2.html#live' : 'review2.html#review') : x.stage === 'built' ? 'review2.html#publish' : x.stage === 'sources' ? 'review2.html#add' : '';
  const openBook = (x, sid) => HREF(x) ? `href="${HREF(x)}"` : `href="#" data-act="chapterNote" data-arg="${x.n}"`;
  function extra(x) {
    if (x.failed) return `<small class="bad-text">${x.failed}</small><button class="link" data-act="say" data-arg="Drafting again from page 7.">Try again</button>`;
    if (x.paused) return `<small>${icon('pause')}The free AI limit was reached. It carries on by itself at ${x.paused}.</small>`;
    if (x.pct) return `<span class="bar live"><i style="width:${x.pct}%"></i></span><small>Reading page 9 of 14</small>`;
    if (x.editor) return `<small class="editing">${face(x.editor)}${x.editor} is editing</small>`;
    if (x.have) return `${bar(x.have, CLASSES['6a'].students)}<small>${x.have} students have it</small>`;
    const say = x.note || 'Not shared yet';
    return say === STATE(x)[1] ? '' : `<small>${say}</small>`;
  }
  const book = (sid, k) => x => `<li class="book enter" style="--i:${k};${colours(x.cover)}" data-key="${sid}-${x.n}">
    <a class="book-3d" ${openBook(x, sid)} aria-label="Open ${x.title}"><span class="pages"></span><span class="front ${x.n === 4 ? 'vt-src' : ''}">${cover(x.cover)}<b>${x.n}</b></span></a>
    <div class="book-info"><button class="ib" data-act="chapterMenu" data-arg="${sid}|${x.n}" aria-label="More for ${x.title}">${icon('dots')}</button><small>Chapter ${x.n}</small><b>${x.title}</b>
    <span class="chip ${STATE(x)[0]}">${STATE(x)[1]}</span>${x.copyOf ? `<small>${icon('copy')}Copy from ${x.copyOf}</small>` : ''}${extra(x)}</div></li>`;
  const COLUMNS = [['sources', 'Sources'], ['drafting', 'Drafting'], ['review', 'Review'], ['approved', 'Approved'], ['built', 'Built'], ['published', 'Published']];
  const chapters = sid => [...chaptersOf(sid)].sort((a, b) => a.n - b.n);
  function chapterArea(sid) {
    const s = SUBJECTS[sid], list = chapters(sid);
    if (S.view === 'book') {
      return `<section class="toc enter"><header><div><h2>${s.book}</h2><p>Students see the chapters of this book, in order.</p></div>
        <button class="btn" data-act="editBook" data-arg="${sid}">${icon('pen')}Edit textbook</button><button class="btn" data-act="addBook" data-arg="${sid}">${icon('plus')}Add a textbook</button></header>
        <ol>${B.TOC.map((title, k) => { const x = list.find(c => c.n === k + 1); return `<li class="enter" style="--i:${k}"><b>${k + 1}</b><span>${x ? x.title : title}</span>${x ? `<span class="chip ${STATE(x)[0]}">${STATE(x)[1]}</span>` : `<a class="link" href="review2.html#add">${icon('plus')}Add</a>`}</li>`; }).join('')}</ol></section>`;
    }
    if (!list.length) return empty(V.C.get(COVER[s.name]).art, 'No chapters yet', 'Add one and eLearn drafts the lessons for you to check.', `<a class="btn main" href="review2.html#add">${icon('plus')}Add a chapter</a>`);
    if (S.view === 'board') {
      return `<div class="board">${COLUMNS.map(([key, name], n) => { const col = list.filter(x => x.stage === key); return `<section class="enter" style="--i:${n}"><h3>${name}<em>${col.length}</em></h3>${col.map(x => `<article data-key="${sid}-${x.n}" style="${colours(x.cover)}"><a ${openBook(x, sid)}><i>${cover(x.cover)}</i><span><small>Chapter ${x.n}</small><b>${x.title}</b></span></a><span class="chip ${STATE(x)[0]}">${STATE(x)[1]}</span>${x.pct ? `<span class="bar live"><i style="width:${x.pct}%"></i></span>` : ''}</article>`).join('') || '<p class="muted">Nothing here</p>'}</section>`; }).join('')}</div>`;
    }
    return `<ul class="shelf">${list.map((x, k) => book(sid, k)(x)).join('')}
      <li class="book add enter" style="--i:${list.length}"><a class="book-3d" href="review2.html#add" aria-label="Add a chapter"><span class="front">${icon('plus')}</span></a><div class="book-info"><b>Add a chapter</b><small>Upload a PDF or paste text</small></div></li></ul>`;
  }
  const questions = sid => {
    const list = B.THREADS.filter(t => t.sub === sid);
    return list.length ? `<ul class="q-rows">${list.map((t, k) => `<li class="enter" style="--i:${k}">${anon(t.s ?? 4)}<div><p lang="hi">${t.ask[0]}</p><small>${t.ask.length} ${t.ask.length === 1 ? 'student' : 'students'} · ${t.at}</small></div><span class="chip ${t.waiting ? 'warn' : 'ok'}">${t.waiting ? 'Waiting' : 'Answered'}</span><a class="btn" href="#/messages/${t.id}">${t.waiting ? 'Reply' : 'Open'}</a></li>`).join('')}</ul>`
      : empty('lotus', 'No questions', 'When a student asks you something, it shows here and in Messages.');
  };
  const invite = sid => {
    const s = SUBJECTS[sid];
    return `<section class="invite enter"><div><h2>Class code</h2><p class="code" aria-label="${s.code.split('').join(' ')}">${s.code.split('').map((x, k) => `<b style="--i:${k}">${x}</b>`).join('')}</p>
      <p>Students open the eLearn app and sign in with the email you added.</p><div class="row"><button class="btn main" data-act="copy" data-arg="${s.code}">${icon('copy')}Copy code</button><button class="btn" data-act="copy" data-arg="http://localhost:5105">${icon('link')}Copy app link</button><a class="btn" href="#/print">${icon('print')}Print class card</a></div></div>
      <div class="qr-box">${qr()}<button class="link" data-act="say" data-arg="Downloads the QR code as a picture.">${icon('down')}Download</button></div></section>`;
  };
  V.pages.subject = {
    nav: a => `class/${SUBJECTS[a]?.cls}`, hue: a => CLASSES[SUBJECTS[a]?.cls || '6a'].hue,
    crumbs: a => { const s = SUBJECTS[a] || SUBJECTS.science; return [['#/classes', 'Classes'], [`#/class/${s.cls}`, CLASSES[s.cls].name], ['', s.name]]; },
    panel: (a, b) => {
      const sid = SUBJECTS[a] ? a : 'science', s = SUBJECTS[sid], c = CLASSES[s.cls];
      return `<a class="p-back" href="#/class/${s.cls}">${icon('back')}${c.name}</a><h2>${s.name}</h2><p class="p-sub">${s.teacher} · ${s.lang}</p>
        <ul class="p-list">${[['', 'book', 'Chapters', chaptersOf(sid).length], ['questions', 'chat', 'Questions', waitingIn(sid) || ''], ['invite', 'users', 'Invite students', '']].map(([k, ic, w, n]) => `<li><a href="#/subject/${sid}${k && '/' + k}" aria-current="${(b || '') === k}">${icon(ic)}<span>${w}</span><em>${n}</em></a></li>`).join('')}</ul>
        ${chapters(sid).length ? `<h3>Chapters</h3><ul class="p-list small">${chapters(sid).map(x => `<li><a ${openBook(x, sid)}><i class="state ${STATE(x)[0]}"></i><span>${x.n}. ${x.title}</span></a></li>`).join('')}</ul>` : ''}
        ${c.subjects.length > 1 ? `<h3>Other subjects</h3><ul class="p-list small">${c.subjects.filter(k => k !== sid).map(k => `<li><a href="#/subject/${k}">${icon('book')}<span>${SUBJECTS[k].name}</span></a></li>`).join('')}</ul>` : ''}`;
    },
    view: (a, b) => {
      const sid = SUBJECTS[a] ? a : 'science', s = SUBJECTS[sid], c = CLASSES[s.cls], tab = b || 'chapters';
      return `${hero(COVER[s.name], V.C.get(COVER[s.name]).art, c.name, s.name, `${s.teacher} · ${s.book} · ${s.lang}`, `<span><b data-count="${c.students}">0</b> students</span><span><b data-count="${chaptersOf(sid).length}">0</b> chapters</span><a href="#/subject/${sid}/invite">${icon('copy')}Code ${s.code}</a><button data-act="subjectMenu" data-arg="${sid}" aria-label="More for this subject">${icon('dots')}</button>`)}
        <div class="bar-tools"><nav class="tabs" aria-label="${s.name}">${[['chapters', 'Chapters'], ['questions', 'Questions'], ['invite', 'Invite']].map(([k, w]) => `<a href="#/subject/${sid}${k === 'chapters' ? '' : '/' + k}" aria-current="${tab === k}">${w}</a>`).join('')}</nav><span class="grow"></span>
          ${tab === 'chapters' ? `${seg('sview', [['shelf', 'Shelf'], ['board', 'Board'], ['book', 'Textbook']], S.view, 'How to show the chapters')}<a class="btn main" href="review2.html#add">${icon('plus')}Add a chapter</a>` : ''}</div>
        ${tab === 'questions' ? questions(sid) : tab === 'invite' ? invite(sid) : chapterArea(sid)}`;
    }
  };
  Object.assign(ACT, {
    sview(v) { S.view = v; V.draw(true); },
    chapterNote() { V.toast('In this mockup the full journey is built for Exploring Magnets.'); },
    chapterMenu(a, el) {
      const [sid, n] = a.split('|');
      const x = chaptersOf(sid).find(c => c.n === Number(n));
      V.menu(el, [['eye', 'See what students see', 'goPage', 'review2.html#preview'], ['book', 'View the source file', 'say', 'Opens the uploaded file beside the draft.'], ['print', 'Print a handout', 'goHash', '#/print/handout'], ['redo', 'Restart the draft', 'restart', a], ['trash', 'Delete the chapter', 'deleteChapter', a, 'danger']], x.title);
    },
    goPage(h) { location.href = h; },
    restart(a) { V.sure({ title: 'Restart this chapter?', body: 'The draft, your corrections and the other languages are thrown away. The uploaded file stays, and students keep what is already published.', ok: 'Restart', done: () => V.toast('The chapter is being drafted again.') }); },
    deleteChapter(a) {
      const [sid, n] = a.split('|');
      V.sure({ title: 'Delete this chapter?', body: 'It is removed with its drafts and taken off students’ phones. This cannot be undone.', ok: 'Delete chapter', done: () => { CHAPTERS[sid] = CHAPTERS[sid].filter(c => c.n !== Number(n)); V.draw(); V.toast('Chapter deleted.'); } });
    },
    subjectMenu(sid, el) { V.menu(el, [['pen', 'Textbook', 'editBook', sid], ['users', 'Students and staff', 'goHash', `#/class/${SUBJECTS[sid].cls}/students`], ['trash', 'Delete this subject', 'deleteSubject', sid, 'danger']]); },
    deleteSubject(sid) {
      const s = SUBJECTS[sid], c = CLASSES[s.cls];
      V.sure({ title: `Delete ${s.name}?`, body: `This removes ${s.name} from ${c.name}, with all its chapters, drafts and student questions, and takes it off the learner app. The other subjects stay.`, word: s.code, hint: `Type the class code ${s.code} to confirm`, ok: 'Delete subject',
        done: () => { c.subjects = c.subjects.filter(x => x !== sid); location.hash = `#/class/${s.cls}`; V.toast(`${s.name} was deleted.`); } });
    },
    editBook(sid) {
      V.modal({ title: 'Edit textbook', sub: 'Students see the chapters of this book, in order.', body: `<label class="field">Textbook<input value="${esc(SUBJECTS[sid].book)}"></label><label class="field">Its chapters, one title per line<textarea rows="10">${B.TOC.join('\n')}</textarea><small>Numbers are added for you.</small></label>`,
        foot: `<button class="btn quiet danger-text" data-act="say" data-arg="A textbook with chapters on it cannot be removed.">Remove textbook</button><span class="grow"></span><button class="btn" data-act="shut">Cancel</button><button class="btn main" data-act="say" data-arg="Textbook saved.">Save</button>` });
    },
    addBook() {
      V.modal({ title: 'Add a textbook', body: '<label class="field">Textbook<input></label><label class="field">Its chapters, one title per line<textarea rows="8"></textarea><small>Type or paste. Numbers are added for you.</small></label>',
        foot: '<button class="btn" data-act="shut">Cancel</button><button class="btn main" data-act="say" data-arg="Textbook saved.">Save</button>' });
    }
  });
})();
