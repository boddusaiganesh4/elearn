// The teacher's side of the website mockup: the frame (side bar, top bar, search) and every signed-in page.
(function () {
  const M = window.M;
  const { ACT, icon, esc, toast, sheet, art, colours, avatar, C, calm } = M;
  const S = window.SIDE;
  const root = document.getElementById('root');
  const pop = document.getElementById('pop');

  // ---------------------------------------------------------------- the made-up school
  const COVER = { magnets: 'science/atom/0', plants: 'science/lens/2', bio: 'biology/leaf/1' };
  const SUBJECT_COVER = { Science: 'science/flask/0', English: 'english/book/0', Hindi: 'language/lotus/0', Mathematics: 'maths/solids/0', 'Social Science': 'social/globe/0', Biology: 'biology/sapling/0' };
  const CLASSES = {
    '6a': { name: 'Class 6 – A', grade: 6, students: 24, cover: 'maths/compass/0', drawing: 'book', subjects: ['science', 'english', 'hindi', 'maths', 'social'] },
    '6b': { name: 'Class 6 – B', grade: 6, students: 18, cover: 'language/lamp/0', drawing: 'lamp', subjects: ['science-b'] },
    bio: { name: 'Science Club', grade: 6, students: 15, cover: 'biology/butterfly/0', drawing: 'butterfly', subjects: ['biology'] }
  };
  const SUBJECTS = {
    science: { cls: '6a', name: 'Science', who: 'Priya Menon (you)', book: 'Curiosity', of: 13, code: '6EYF5W', waiting: 3 },
    english: { cls: '6a', name: 'English', who: 'A. Thomas', book: 'Poorvi', of: 5, code: 'NB3RWZ', waiting: 0 },
    hindi: { cls: '6a', name: 'Hindi', who: 'S. Verma', book: 'Malhar', of: 13, code: '7J95GU', waiting: 0 },
    maths: { cls: '6a', name: 'Mathematics', who: 'R. Kumar', book: 'Ganita Prakash', of: 10, code: 'BACSME', waiting: 0 },
    social: { cls: '6a', name: 'Social Science', who: 'N. Joseph', book: 'Exploring Society', of: 14, code: '9PK4A3', waiting: 0 },
    'science-b': { cls: '6b', name: 'Science', who: 'Priya Menon (you)', book: 'Curiosity', of: 13, code: 'BK4PGJ', waiting: 1 },
    biology: { cls: 'bio', name: 'Biology', who: 'Priya Menon (you)', book: 'All about plants', of: 2, code: 'BF6GTX', waiting: 2 }
  };
  const CHAPTERS = {
    science: [
      { n: 4, title: 'Exploring Magnets', cover: COVER.magnets, state: ['warn', 'Being edited'], have: 11, hash: '#review', note: 'Students still see version 5' },
      { n: 2, title: 'How plants make food', cover: COVER.plants, state: ['warn', 'Ready to check'], have: 0, hash: '#review', note: 'Students see nothing yet' }
    ],
    'science-b': [
      { n: 4, title: 'Exploring Magnets', cover: COVER.magnets, state: ['ok', 'Live · version 5'], have: 14, hash: '#live', note: '' },
      { n: 2, title: 'How plants make food', cover: COVER.plants, state: ['info', 'Ready to publish'], have: 0, hash: '#publish', note: '' }
    ],
    biology: [{ n: 1, title: 'How plants make food', cover: COVER.bio, state: ['ok', 'Live · version 1'], have: 12, hash: '#live', note: '' }]
  };
  const ROSTER = {
    '6a': ['Sai', 'Ganesh', 'Aarav Reddy', 'Diya Sharma', 'Meera Nair', 'Kabir Khan', 'Ananya Rao', 'Farhan Ali', 'Ishita Das', 'Rohan Patil', 'Nisha Verma', 'Arjun Singh', 'Pooja Iyer', 'Vikram Joshi', 'Sana Sheikh', 'Nikhil Gupta', 'Kavya Menon', 'Aditya Kulkarni', 'Riya Bose', 'Imran Pasha', 'Sneha Pillai', 'Harsh Yadav', 'Tanvi Hegde', 'Manoj Kumar'],
    '6b': ['Lakshmi Devi', 'Joseph Mathew', 'Priyanka Sahu', 'Karthik Raja', 'Asha George', 'Sameer Mirza', 'Divya Shetty', 'Ravi Teja', 'Neha Agarwal', 'Suresh Naik', 'Fatima Begum', 'Gaurav Jain', 'Keerthi Reddy', 'Mohan Lal', 'Swati Mishra', 'Yusuf Khan', 'Bhavya Rao', 'Deepak Sinha'],
    bio: ['Aarav Reddy', 'Diya Sharma', 'Meera Nair', 'Kabir Khan', 'Ananya Rao', 'Farhan Ali', 'Ishita Das', 'Rohan Patil', 'Nisha Verma', 'Arjun Singh', 'Pooja Iyer', 'Vikram Joshi', 'Sana Sheikh', 'Nikhil Gupta', 'Kavya Menon']
  };
  const mail = name => `${name.toLowerCase().replace(/\s+/g, '.')}@school.example`;
  const voiceHome = new Set(['Ganesh']);

  const NEEDS = [
    { id: 'q', tone: '#b3261e', lead: () => `<span class="stack-av">${['Diya Sharma', 'Aarav Reddy', 'Kabir Khan'].map(avatar).join('')}</span>`, title: '4 students are waiting for a reply', sub: '3 of them ask why two magnets push apart. Answer them together.', go: ['Reply', '#/messages'] },
    { id: 'r', tone: '#9c6b00', lead: () => mini(COVER.magnets), title: 'Exploring Magnets: your edits are not published', sub: 'Class 6 – A · Science · students still see version 5', go: ['Keep checking', 'review.html#review'] },
    { id: 'p', tone: '#0b57d0', lead: () => mini(COVER.plants), title: 'How plants make food is ready to publish', sub: 'Class 6 – B · Science · built this morning', go: ['Publish', 'review.html#publish'] },
    { id: 's', tone: '#7a2fb3', lead: () => `<span class="need-ic">${icon('flag')}</span>`, title: '6 students marked one sentence as confusing', sub: '“चुंबक के दो सिरे उसके ध्रुव हैं” · Exploring Magnets', go: ['Fix the sentence', 'review.html#hi/read'] }
  ];
  const mini = cover => `<span class="mini-cover" style="${colours(cover)}">${art(C.get(cover).art)}</span>`;

  const ST = { tab: {}, view: 'grid', find: '', later: new Set(), filter: 'all', chart: 'chart', cls: 'all', lang: 'hi', saved: new Set(['चुंबक']), set: 'profile', peopleTab: 'waiting', msg: 0, verified: new Set(), folded: null };

  // ---------------------------------------------------------------- small pieces
  const chip = ([kind, words]) => `<span class="chip ${kind}">${words}</span>`;
  const ring = (p, label, small = '') => `<span class="ring ${small}" data-p="${p}" style="--p:${p}"><span>${label}</span></span>`;
  const head = (title, sub, actions = '') => `<header class="pg-head in"><div><h1>${title}</h1><p>${sub}</p></div><div class="pg-actions">${actions}</div></header>`;
  const tabs = (key, list) => `<div class="tabs" role="tablist">${list.map(([id, words, n]) => `<button role="tab" data-act="tab" data-arg="${key}:${id}" aria-selected="${(ST.tab[key] || list[0][0]) === id}">${words}${n ? ` <em>${n}</em>` : ''}</button>`).join('')}<i class="tab-line" aria-hidden="true"></i></div>`;
  const tabOf = (key, first) => ST.tab[key] || first;
  const empty = (drawing, title, text, action = '') => `<div class="empty">${art(drawing)}<h3>${title}</h3><p>${text}</p>${action}</div>`;
  const i = n => `style="--i:${n}"`;

  // ---------------------------------------------------------------- Home
  function home() {
    const needs = NEEDS.filter(n => !ST.later.has(n.id));
    const h = new Date().getHours();
    const hello = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const date = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
    return `<section class="banner in">
        ${art('bulb', 'b1')}${art('book', 'b2')}
        <p class="banner-date">${date}</p><h1>${hello}, Priya</h1>
        <p>${needs.length ? `<b>${needs.length}</b> ${needs.length === 1 ? 'thing needs' : 'things need'} you today.` : 'You are all caught up. Enjoy your class.'}</p>
        <div class="banner-actions"><a class="btn white" href="review.html#add">${icon('plus')}Add a chapter</a><a class="btn glass" href="#/messages">${icon('send')}Message a class</a></div>
      </section>
      <div class="cols">
        <div class="col">
          <section class="card in" ${i(1)} aria-label="Needs you">
            <div class="card-head"><h2>Needs you</h2>${needs.length ? `<span class="count">${needs.length}</span>` : ''}${ST.later.size ? '<button class="quiet" data-act="allBack">Show the ones put off</button>' : ''}</div>
            ${needs.length ? `<ul class="needs">${needs.map((n, k) => `<li class="need in" data-need="${n.id}" style="--i:${k + 2};--tone:${n.tone}">${n.lead()}<div><b>${n.title}</b><small>${n.sub}</small></div>
              <span class="need-do"><a class="btn soft" href="${n.go[1]}">${n.go[0]} ${icon('arrow')}</a><button class="quiet" data-act="later" data-arg="${n.id}">Later</button></span></li>`).join('')}</ul>`
      : empty('lotus', 'Nothing is waiting', 'New questions and chapters show up here.')}
          </section>
          <section class="card in resume" ${i(3)}>
            <span class="resume-art" style="${colours(COVER.magnets)}">${art('atom')}</span>
            <div><small>Pick up where you left off</small><h3>Exploring Magnets</h3><p>Review · 11 notes to check in Hindi</p>
              <ol class="mini-steps" aria-label="Step 3 of 7">${['Sources', 'Draft', 'Review', 'Approve', 'Build', 'Preview', 'Publish'].map((s, k) => `<li class="${k < 2 ? 'done' : k === 2 ? 'now' : ''}" title="${s}"></li>`).join('')}</ol></div>
            <a class="btn primary" href="review.html#review">Continue ${icon('arrow')}</a>
          </section>
        </div>
        <div class="col side-col">
          <section class="card in" ${i(2)}><div class="card-head"><h2>Your classes</h2><a href="#/classes">See all</a></div>
            <ul class="mini-classes">${Object.entries(CLASSES).map(([id, c], k) => {
        const have = { '6a': [11, 24], '6b': [14, 18], bio: [12, 15] }[id];
        return `<li><a href="#/class/${id}"><span class="mini-cover" style="${colours(c.cover)}">${art(c.drawing)}</span><span><b>${c.name}</b><small>${have[0]} of ${have[1]} have the latest chapter</small></span>${ring(Math.round(have[0] / have[1] * 100), `<b data-count="${Math.round(have[0] / have[1] * 100)}">0</b>%`, 'sm')}</a></li>`;
      }).join('')}</ul></section>
          <section class="card in" ${i(4)}><h2>Since yesterday</h2>
            <ul class="feed">${[['chat', '<b>Diya Sharma</b> asked about magnets', '08:47'], ['down', '<b>9 more phones</b> got Exploring Magnets', 'Yesterday'], ['flag', '<b>2 students</b> marked a sentence', 'Yesterday'], ['tick', '<b>You</b> published Exploring Magnets to 6 – B', 'Yesterday']]
        .map(([ic, words, when]) => `<li><span>${icon(ic)}</span><p>${words}<small>${when}</small></p></li>`).join('')}</ul></section>
        </div>
      </div>`;
  }

  // ---------------------------------------------------------------- Classes
  function classCard([id, c], k) {
    const subjects = c.subjects.map(s => SUBJECTS[s]);
    const chapters = c.subjects.reduce((n, s) => n + (CHAPTERS[s]?.length || 0), 0);
    const waiting = subjects.reduce((n, s) => n + s.waiting, 0);
    return `<li class="cc in" style="--i:${k + 1};${colours(c.cover)}"><a href="#/class/${id}">
      <span class="cc-art">${art(c.drawing)}<b class="cc-tag">${id === 'bio' ? 'Club' : `${c.grade} ${id.slice(1).toUpperCase()}`}</b></span>
      <span class="cc-body"><b class="cc-name">${c.name}</b><span class="cc-subs">${subjects.map(s => `<i style="${colours(SUBJECT_COVER[s.name])}">${s.name}</i>`).join('')}</span>
      <span class="cc-foot"><span><b data-count="${c.students}">0</b> students</span><span><b data-count="${chapters}">0</b> ${chapters === 1 ? 'chapter' : 'chapters'}</span>${waiting ? `<span class="chip warn">${waiting} waiting</span>` : '<span class="chip ok">All answered</span>'}</span></span></a></li>`;
  }
  function classGrid() {
    const want = ST.find.trim().toLowerCase();
    const list = Object.entries(CLASSES).filter(([, c]) => !want || `${c.name} ${c.subjects.map(s => SUBJECTS[s].name).join(' ')}`.toLowerCase().includes(want));
    return `${list.map(classCard).join('')}
      <li class="cc add in" style="--i:${list.length + 1}"><button data-act="newClass">${icon('plus')}<b>New class</b><small>A grade and section, with its subjects</small></button></li>`;
  }
  const classes = () => `${head('Classes', 'One card for each grade and section. Open one to see its subjects and students.', `<button class="primary" data-act="newClass">${icon('plus')}New class</button>`)}
    <div class="toolbar in"><label class="finder">${icon('search')}<input id="class-find" type="search" placeholder="Search a class or a subject" value="${esc(ST.find)}" autocomplete="off"></label>
      <div class="chips">${Object.values(SUBJECTS).filter(s => s.who.includes('you')).map(s => `<a class="pillink" href="#/subject/${Object.keys(SUBJECTS).find(k => SUBJECTS[k] === s)}"><i style="${colours(SUBJECT_COVER[s.name])}"></i>${s.name} · ${CLASSES[s.cls].name.replace('Class ', '')}</a>`).join('')}</div></div>
    <ul class="ccs" id="ccs">${classGrid()}</ul>`;

  // ---------------------------------------------------------------- one class
  function studentRows(cls) {
    const want = ST.find.trim().toLowerCase();
    const list = ROSTER[cls].filter(n => (ST.filter !== 'voice' || voiceHome.has(n)) && (!want || n.toLowerCase().includes(want)));
    if (!list.length) return `<tr><td colspan="4">${empty('lens', 'No student found', 'Try another name or show everyone.')}</td></tr>`;
    return list.map((n, k) => `<tr data-act="student" data-arg="${esc(n)}" tabindex="0" ${i(Math.min(k, 12))} class="in"><th scope="row">${avatar(n, k)}<span><b>${n}</b><small>${mail(n)}</small></span></th>
      <td>${voiceHome.has(n) ? '<span class="chip info">Voice home</span>' : '<span class="muted">Standard</span>'}</td><td class="muted">${k % 3 ? '24 Dec' : '29 Dec'}</td><td class="end">${icon('arrow', 'go')}</td></tr>`).join('');
  }
  function klass(id) {
    const c = CLASSES[id] || CLASSES['6a'];
    const tab = tabOf('class', 'subjects');
    return `<header class="hero class-hero in" style="${colours(c.cover)}">${art(c.drawing, 'hero-art a1')}
        <div class="hero-crumbs">Classes / ${c.name}</div><h1>${c.name}</h1><p class="hero-sub">Grade ${c.grade} · Class teacher: Priya Menon</p>
        <div class="hero-stats"><div><b data-count="${c.students}">0</b> students</div><div><b data-count="${c.subjects.length}">0</b> ${c.subjects.length === 1 ? 'subject' : 'subjects'}</div><button data-act="addPeople">${icon('plus')}Add students</button></div></header>
      <div class="pg">
        ${tabs('class', [['subjects', 'Subjects', c.subjects.length], ['students', 'Students', c.students]])}
        ${tab === 'subjects' ? `<ul class="subject-rows">${c.subjects.map((sid, k) => {
      const s = SUBJECTS[sid];
      const list = CHAPTERS[sid] || [];
      const live = list.filter(x => x.state[0] === 'ok').length;
      return `<li class="in" ${i(k + 1)}><a href="#/subject/${sid}" style="${colours(SUBJECT_COVER[s.name])}"><span class="sr-art">${art(C.get(SUBJECT_COVER[s.name]).art)}</span>
            <span class="sr-name"><b>${s.name}</b><small>${s.who} · ${s.book}</small></span>
            <span class="sr-bar"><i><u style="width:${Math.max(2, list.length / s.of * 100)}%"></u></i><small>${list.length} of ${s.of} chapters added${live ? ` · ${live} live` : ''}</small></span>
            <span class="sr-flag">${s.waiting ? `<span class="chip warn">${s.waiting} questions waiting</span>` : ''}</span>${icon('arrow', 'go')}</a></li>`;
    }).join('')}
          <li class="in" ${i(c.subjects.length + 1)}><button class="add-row" data-act="say" data-arg="A short form: subject, textbook and teacher.">${icon('plus')}Add a subject</button></li></ul>`
    : `<div class="toolbar"><label class="finder">${icon('search')}<input id="st-find" type="search" placeholder="Search by name" value="${esc(ST.find)}" autocomplete="off"></label>
            <div class="seg">${[['all', 'Everyone'], ['voice', 'Voice home']].map(([f, w]) => `<button data-act="filter" data-arg="${f}" aria-pressed="${ST.filter === f}">${w}</button>`).join('')}</div>
            <span class="grow"></span><button data-act="say" data-arg="Downloads the class list as a CSV file.">${icon('down')}Class list</button><button class="primary" data-act="addPeople">${icon('plus')}Add students</button></div>
          <div class="card flush"><table class="people"><thead><tr><th>Student</th><th>App opens on</th><th>Added</th><th></th></tr></thead><tbody id="st-rows">${studentRows(id)}</tbody></table></div>`}
      </div>`;
  }

  // ---------------------------------------------------------------- one subject
  function subject(id) {
    const s = SUBJECTS[id] || SUBJECTS.science;
    const c = CLASSES[s.cls];
    const list = CHAPTERS[id] || [];
    const tab = tabOf('subject', 'chapters');
    const cv = SUBJECT_COVER[s.name];
    const questions = s.waiting ? [['Diya Sharma', 'उत्तर ध्रुव और उत्तर ध्रुव पास लाएँ तो क्या होगा?', '08:47'], ['Kabir Khan', 'दिक्सूचक की सुई हमेशा उत्तर की तरफ़ क्यों रुकती है?', '07:58'], ['Farhan Ali', 'अपना दिक्सूचक बनाने के लिए कौन सी सुई लें?', 'Yesterday']].slice(0, s.waiting) : [];
    return `<header class="hero class-hero in" style="${colours(cv)}">${art(C.get(cv).art, 'hero-art a1')}
        <div class="hero-crumbs">Classes / ${c.name} / ${s.name}</div>
        <div class="subjects">${c.subjects.map(k => `<a href="#/subject/${k}" aria-current="${k === id}">${SUBJECTS[k].name}</a>`).join('')}</div>
        <h1>${s.name}</h1><p class="hero-sub">${s.who} · ${s.book}</p>
        <div class="hero-stats"><div><b data-count="${c.students}">0</b> students</div><div><b data-count="${list.length}">0</b> of ${s.of} chapters</div><button data-act="tab" data-arg="subject:invite">${icon('copy')}Code ${s.code}</button><button data-act="subjectMenu" aria-label="More for this subject">${icon('dots')}</button></div></header>
      <div class="pg">
        ${tabs('subject', [['chapters', 'Chapters', list.length], ['questions', 'Questions', s.waiting], ['invite', 'Invite students']])}
        ${tab === 'chapters' ? `<ul class="shelf">${list.map((ch, k) => `<li class="book-card in" style="--i:${k + 1};${colours(ch.cover)}">
              <a class="book-art" href="review.html${ch.hash}" aria-label="Open ${ch.title}">${art(C.get(ch.cover).art)}</a>
              <button class="more" data-act="chapterMenu" data-arg="${esc(ch.title)}" aria-label="More for ${ch.title}">${icon('dots')}</button>
              <small>Chapter ${ch.n}</small><b>${ch.title}</b>${chip(ch.state)}
              ${ch.have ? `<span class="reach-bar"><i><u style="width:${ch.have / c.students * 100}%"></u></i><small>${ch.have} of ${c.students} students have it</small></span>` : `<span class="reach-bar"><small>${ch.note || 'Not shared yet'}</small></span>`}</li>`).join('')}
            <li class="book-card empty in" ${i(list.length + 1)}><a class="book-art" href="review.html#add" aria-label="Add a chapter">${icon('plus')}</a><small>Chapter</small><b>Add a chapter</b><a class="btn soft" href="review.html#add">Upload a file</a></li></ul>`
    : tab === 'questions' ? (questions.length ? `<ul class="q-list">${questions.map(([n, q, when], k) => `<li class="card in" ${i(k + 1)}>${avatar(n, k)}<div><small><b>${n}</b> · ${when}</small><p lang="hi">${q}</p></div><a class="btn soft" href="#/messages">Reply ${icon('arrow')}</a></li>`).join('')}</ul>`
      : empty('lotus', 'No questions waiting', 'When a student asks you something, it shows here and in Messages.'))
    : `<div class="invite card in" ${i(1)}><div><h2>Class code</h2><p class="code" aria-label="${s.code.split('').join(' ')}">${s.code.split('').map((x, k) => `<b ${i(k)}>${x}</b>`).join('')}</p>
              <p class="muted">Students open the eLearn app and sign in with the email you added.</p>
              <div class="row left"><button class="primary" data-act="say" data-arg="Code copied.">${icon('copy')}Copy code</button><a class="btn" href="#/share">${icon('print')}Print class card</a></div></div>${qr()}</div>`}
      </div>`;
  }
  /** A drawing that looks like a QR code. The real one is made by the website. */
  const qr = () => {
    const finder = (x, y) => `<path d="M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z"/>`;
    let cells = finder(0, 0) + finder(14, 0) + finder(0, 14);
    for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
      const taken = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
      if (!taken && (x * 7 + y * 13 + x * y * 3) % 7 < 3) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
    return `<svg class="qr" viewBox="-1 -1 23 23" role="img" aria-label="Sample QR code">${cells}</svg>`;
  };

  // ---------------------------------------------------------------- Insights
  const DAYS = [['16', 0], ['17', 1], ['18', 0], ['19', 2], ['20', 1], ['21', 3], ['22', 0], ['23', 1], ['24', 2], ['25', 1], ['26', 4], ['27', 2], ['28', 3], ['29', 5]];
  function chart(scale) {
    const data = DAYS.map(([d, n]) => [d, Math.round(n * scale)]);
    const W = 640, H = 200, max = Math.ceil(Math.max(4, ...data.map(d => d[1])) / 2) * 2, step = W / data.length;
    if (ST.chart === 'table') return `<div class="chart-table"><table class="people"><thead><tr><th>Day (December)</th><th>Questions</th></tr></thead><tbody>${data.map(([d, n]) => `<tr><td>${d}</td><td>${n}</td></tr>`).join('')}</tbody></table></div>`;
    const y = n => H - 24 - (n / max) * (H - 52);
    const peak = data.reduce((a, b) => (b[1] >= a[1] ? b : a));
    return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Questions from students, each day for two weeks">
      ${[0, .5, 1].map(f => `<line x1="0" x2="${W}" y1="${y(max * f)}" y2="${y(max * f)}" class="gl"/><text x="0" y="${y(max * f) - 4}" class="axis">${Math.round(max * f)}</text>`).join('')}
      ${data.map(([d, n], k) => {
        const x = k * step + step / 2 - 11;
        const top = y(n), base = y(0), r = Math.min(4, (base - top) / 2);
        return `<g class="bar-g" data-tip="${d} December: ${n} ${n === 1 ? 'question' : 'questions'}" tabindex="0" style="--i:${k}"><rect x="${k * step}" y="0" width="${step}" height="${H}" class="hit"/>
          ${n ? `<path class="col-mark" d="M${x} ${base}V${top + r}q0-${r} ${r}-${r}h${22 - 2 * r}q${r} 0 ${r} ${r}V${base}z"/>` : ''}
          ${d === peak[0] ? `<text x="${x + 11}" y="${top - 6}" class="value">${n}</text>` : ''}<text x="${x + 11}" y="${H - 6}" class="axis mid">${d}</text></g>`;
      }).join('')}</svg></div>`;
  }
  function insights() {
    const f = { all: 1, '6a': .6, '6b': .25, bio: .15 }[ST.cls];
    const n = v => Math.round(v * f);
    const tiles = [['chat', n(6), 'Questions waiting', 'Oldest from yesterday', 'warn'], ['tick', n(19), 'Answered in two weeks', 'Most within a day', ''], ['flag', n(9), 'Marks on sentences', 'On 3 sentences', ''], ['down', ST.cls === 'all' ? 37 : { '6a': 11, '6b': 14, bio: 12 }[ST.cls], 'Phones with the latest', `of ${ST.cls === 'all' ? 57 : CLASSES[ST.cls].students} students`, '']];
    return `${head('Insights', 'What your students ask and find hard, so you know what to teach again.', `<div class="seg">${[['all', 'All classes'], ['6a', '6 A'], ['6b', '6 B'], ['bio', 'Club']].map(([v, w]) => `<button data-act="cls" data-arg="${v}" aria-pressed="${ST.cls === v}">${w}</button>`).join('')}</div>`)}
      <p class="note-line in">${icon('shield')}Built only from what students send: their questions and the sentences they mark, plus which phones have a chapter. Quiz marks and study time stay on their phones.</p>
      <ul class="tiles">${tiles.map(([ic, v, label, sub, tone], k) => `<li class="card in ${tone}" ${i(k + 1)}><span>${icon(ic)}</span><b data-count="${v}">0</b><p>${label}<small>${sub}</small></p></li>`).join('')}</ul>
      <section class="card in" ${i(5)}><div class="card-head"><h2>Questions each day</h2><small class="muted">16 – 29 December</small><span class="grow"></span><div class="seg">${[['chart', 'bars', 'Chart'], ['table', 'table', 'Table']].map(([v, ic, w]) => `<button data-act="chart" data-arg="${v}" aria-pressed="${ST.chart === v}">${icon(ic)}${w}</button>`).join('')}</div></div>${chart(f)}</section>
      <div class="cols even">
        <section class="card in" ${i(6)}><h2>Sentences to teach again</h2><p class="muted">Marked as confusing, most first.</p>
          <ul class="confusing">${[['चुंबक के दो सिरे उसके ध्रुव हैं: उत्तरी ध्रुव और दक्षिणी ध्रुव।', 6, 'Exploring Magnets · 6 A'], ['समान ध्रुव एक-दूसरे को दूर धकेलते हैं।', 2, 'Exploring Magnets · 6 B'], ['पत्तियाँ धूप की मदद से भोजन बनाती हैं।', 1, 'How plants make food · Club']].map(([line, c, where]) => `<li><p lang="hi">${line}</p><span class="meter"><u style="width:${c / 6 * 100}%"></u></span><small>${c} ${c === 1 ? 'student' : 'students'} · ${where}</small><a href="review.html#hi/read">Fix this sentence ${icon('arrow')}</a></li>`).join('')}</ul></section>
        <section class="card in" ${i(7)}><h2>Chapters reaching phones</h2><p class="muted">A phone gets the chapter the next time it is online.</p>
          <ul class="reach-list">${[['Exploring Magnets · 6 A', 11, 24, COVER.magnets], ['Exploring Magnets · 6 B', 14, 18, COVER.magnets], ['How plants make food · Club', 12, 15, COVER.bio]].map(([name, a, b, cv]) => `<li>${mini(cv)}<div><b>${name}</b><span class="meter"><u style="width:${a / b * 100}%"></u></span><small>${a} of ${b} students</small></div></li>`).join('')}</ul></section>
      </div>`;
  }

  // ---------------------------------------------------------------- Word bank
  const TERMS = [
    ['magnet', 'चुंबक', 'అయస్కాంతం', 'ಅಯಸ್ಕಾಂತ', 'An object that pulls iron towards it.', 'Science'], ['pole', 'ध्रुव', 'ధ్రువం', 'ಧ್ರುವ', 'An end of a magnet, where its pull is strongest.', 'Science'],
    ['compass', 'दिक्सूचक', 'దిక్సూచి', 'ದಿಕ್ಸೂಚಿ', 'A free needle that shows north and south.', 'Science'], ['attraction', 'आकर्षण', 'ఆకర్షణ', 'ಆಕರ್ಷಣೆ', 'Two things pulling towards each other.', 'Science'],
    ['repulsion', 'प्रतिकर्षण', 'వికర్షణ', 'ವಿಕರ್ಷಣೆ', 'Two things pushing each other away.', 'Science'], ['photosynthesis', 'प्रकाश संश्लेषण', 'కిరణజన్య సంయోగక్రియ', 'ದ್ಯುತಿಸಂಶ್ಲೇಷಣೆ', 'How a plant makes food using light.', 'Biology'],
    ['chlorophyll', 'क्लोरोफिल', 'పత్రహరితం', 'ಪತ್ರಹರಿತ್ತು', 'The green matter in a leaf that catches light.', 'Biology']
  ];
  function termCards() {
    const col = { hi: 1, te: 2, kn: 3 }[ST.lang];
    const want = ST.find.trim().toLowerCase();
    const list = TERMS.filter(t => (tabOf('words', 'all') !== 'saved' || ST.saved.has(t[1])) && (!want || t.join(' ').toLowerCase().includes(want)));
    return list.length ? list.map((t, k) => `<li class="term in" style="--i:${k};${colours(SUBJECT_COVER[t[5]])}"><button class="flip" data-act="flip" aria-label="${t[0]}: show the meaning">
        <span class="front"><i>${t[5]}</i><b lang="${ST.lang}">${t[col]}</b><small>${t[0]}</small></span>
        <span class="back"><p>${t[4]}</p><small>Shared by Priya Menon · press to turn back</small></span></button>
      <button class="save" data-act="save" data-arg="${t[1]}" aria-pressed="${ST.saved.has(t[1])}" aria-label="Save ${t[0]}">${icon('bookmark')}</button></li>`).join('')
      : `<li class="wide">${empty('lens', 'No word found', 'Try the English word, or show all words.')}</li>`;
  }
  const words = () => `${head('Word bank', 'Words your school’s teachers have agreed on, so every chapter uses the same one.', `<button class="primary" data-act="say" data-arg="Your locked words are now shared with the school.">${icon('up')}Share my locked words</button>`)}
    <div class="cols wide-left">
      <div class="col">
        ${tabs('words', [['all', 'All words', TERMS.length], ['saved', 'Saved', ST.saved.size]])}
        <div class="toolbar"><label class="finder">${icon('search')}<input id="word-find" type="search" placeholder="Search a word" value="${esc(ST.find)}" autocomplete="off"></label>
          <div class="seg">${[['hi', 'हिन्दी'], ['te', 'తెలుగు'], ['kn', 'ಕನ್ನಡ']].map(([v, w]) => `<button lang="${v}" data-act="wordLang" data-arg="${v}" aria-pressed="${ST.lang === v}">${w}</button>`).join('')}</div></div>
        <ul class="terms" id="terms">${termCards()}</ul>
      </div>
      <aside class="card in" ${i(2)}><h2>Your chapter word lists</h2><p class="muted">Lock a word so it never changes by itself.</p>
        <ul class="reach-list">${[['Exploring Magnets', 0, 10, COVER.magnets], ['How plants make food · 6 A', 2, 2, COVER.plants], ['How plants make food · Club', 2, 2, COVER.bio]].map(([name, a, b, cv]) => `<li>${mini(cv)}<div><b>${name}</b><span class="meter"><u style="width:${a / b * 100}%"></u></span><small>${a} of ${b} locked</small></div><a class="btn" href="review.html#hi/words">Open</a></li>`).join('')}</ul></aside>
    </div>`;

  // ---------------------------------------------------------------- Print and share
  function share() {
    const id = ST.tab.card || 'science';
    const s = SUBJECTS[id];
    return `${head('Print and share', 'Paper for the classroom, and ready chapters to start from.')}
      <div class="cols even">
        <section class="card in" ${i(1)}><div class="card-head"><h2>Class card</h2><span class="grow"></span><select id="card-of" aria-label="Which class">${Object.entries(SUBJECTS).filter(([, x]) => x.who.includes('you')).map(([k, x]) => `<option value="${k}" ${k === id ? 'selected' : ''}>${CLASSES[x.cls].name} · ${x.name}</option>`).join('')}</select></div>
          <div class="paper" style="${colours(SUBJECT_COVER[s.name])}"><div class="paper-top">${art(C.get(SUBJECT_COVER[s.name]).art)}<div><b>${CLASSES[s.cls].name} · ${s.name}</b><small>eLearn AI</small></div></div>
            <div class="paper-mid">${qr()}<ol><li>Scan the code, or open the eLearn app.</li><li>Sign in with the email your teacher added.</li><li>Choose your own password the first time.</li></ol></div>
            <p class="paper-code">Class code <b>${s.code}</b></p></div>
          <div class="row left"><button class="primary" data-act="say" data-arg="Opens the computer's print window.">${icon('print')}Print</button><button data-act="say" data-arg="Link copied.">${icon('copy')}Copy app link</button></div></section>
        <div class="col">
          <section class="card in" ${i(2)}><h2>What students have now</h2><p class="muted">Read it exactly as their phones show it.</p>
            <ul class="reach-list">${[['Exploring Magnets', 'Class 6 – A · version 5', COVER.magnets], ['Exploring Magnets', 'Class 6 – B · version 5', COVER.magnets], ['How plants make food', 'Science Club · version 1', COVER.bio]].map(([name, sub, cv]) => `<li>${mini(cv)}<div><b>${name}</b><small>${sub}</small></div><button data-act="paper" data-arg="${name}">${icon('print')}Handout</button><a class="btn" href="review.html#preview">${icon('eye')}View</a></li>`).join('')}</ul></section>
          <section class="card in" ${i(3)}><h2>Start from a ready chapter</h2><p class="muted">Short chapters written for eLearn. Change them as you like.</p>
            <ul class="ready">${[['Exploring Magnets', 'Science · 6', COVER.magnets], ['The Water Cycle', 'Science · 6', 'science/telescope/1'], ['Understanding Fractions', 'Mathematics · 7', 'maths/dots/0'], ['How a Panchayat Works', 'Social Science · 8', 'social/monument/0'], ['The Cell', 'Science · 9', 'science/microscope/2'], ['How Plants Make Food', 'Science · 7', COVER.plants]].map(([name, sub, cv]) => `<li style="${colours(cv)}"><button data-act="use" data-arg="${name}"><span>${art(C.get(cv).art)}</span><b>${name}</b><small>${sub}</small></button></li>`).join('')}</ul></section>
        </div>
      </div>`;
  }

  // ---------------------------------------------------------------- Settings
  function settings() {
    const root = document.documentElement.dataset;
    const sec = [['profile', 'users', 'Profile'], ['password', 'lock', 'Password'], ['signin', 'shield', 'Ways to sign in'], ['look', 'sun', 'Look and movement'], ['delete', 'trash', 'Delete account']];
    const body = {
      profile: `<div class="who">${avatar('Priya Menon', 2)}<div><h3>Priya Menon</h3><p class="muted">priya.menon@school.example · Teacher</p></div></div>
        <p class="note-line">${icon('lock')}Your school admin can change your name, email or role.</p><h3>Your classes</h3><div class="chips">${Object.values(SUBJECTS).filter(s => s.who.includes('you')).map(s => `<span class="chip">${CLASSES[s.cls].name} · ${s.name}</span>`).join('')}</div>`,
      password: `<form class="form-col" data-form="password"><label>Current password<input type="password" autocomplete="off"></label><label>New password<input type="password" id="new-pass" autocomplete="off"></label>
        <span class="strength" id="strength" data-s="0"><i></i><i></i><i></i><i></i><small>At least 8 characters. Several words together are easy to remember.</small></span>
        <label>New password again<input type="password" autocomplete="off"></label><p class="muted">Saving signs you out everywhere else.</p><button class="primary" data-act="say" data-arg="Password saved.">Save password</button></form>`,
      signin: `<ul class="reach-list">${['Google', 'Microsoft'].map(n => `<li><span class="need-ic">${n[0]}</span><div><b>${n}</b><small>Only your name and email address are shared</small></div><button data-act="say" data-arg="Takes you to ${n}, then back here.">Connect</button></li>`).join('')}</ul>`,
      look: `<h3>Colours</h3><div class="looks">${[['', 'Like my computer'], ['light', 'Light'], ['dark', 'Dark']].map(([v, w]) => `<button data-act="theme" data-arg="${v}" aria-pressed="${(root.theme || '') === v}"><span class="look ${v || 'auto'}"><i></i><i></i><i></i></span>${w}</button>`).join('')}</div>
        <h3>Movement</h3><div class="seg">${[['', 'Lively'], ['calm', 'Calm']].map(([v, w]) => `<button data-act="motion" data-arg="${v}" aria-pressed="${(root.motion || '') === v}">${w}</button>`).join('')}</div><p class="muted">Calm turns the animations off. A computer set to “reduce motion” is always calm.</p>`,
      delete: `<ul class="plain"><li>Your account, sign-ins and place in every class are removed.</li><li>Your name shows as “Deleted account” in the activity log. Lessons you made stay in the class.</li><li>Download your class lists first if you need them.</li></ul>
        <label class="form-col">Type DELETE to confirm<input id="del-word" autocomplete="off"></label><button class="danger" id="del-go" disabled data-act="say" data-arg="This is only a mockup. Nothing was deleted.">${icon('trash')}Delete my account</button>`
    }[ST.set];
    return `${head('Settings', 'Your account, and how the website looks to you.')}
      <div class="set-grid"><nav class="set-nav in" aria-label="Settings">${sec.map(([id, ic, w]) => `<button data-act="set" data-arg="${id}" aria-current="${ST.set === id}">${icon(ic)}${w}</button>`).join('')}</nav>
        <section class="card in set-body" ${i(1)}><h2>${sec.find(x => x[0] === ST.set)[2]}</h2>${body}</section></div>`;
  }

  // ---------------------------------------------------------------- School admin
  const PENDING = [['Arun Prakash', 'Teacher', 'Government High School', '2 hours ago'], ['Shalini Rao', 'Reviewer', 'Government High School', 'Yesterday'], ['Imran Sheikh', 'Teacher', 'Model School', '3 days ago']];
  const STAFF = [['Priya Menon', 'Teacher', '3 classes'], ['A. Thomas', 'Teacher', '1 class'], ['S. Verma', 'Teacher', '1 class'], ['R. Kumar', 'Teacher', '1 class'], ['N. Joseph', 'Teacher', '1 class'], ['Meena Iyer', 'Reviewer', '4 classes']];
  function people() {
    const tab = tabOf('people', 'waiting');
    const waiting = PENDING.filter(p => !ST.verified.has(p[0]));
    return `${head('People', 'Who can use your school’s eLearn.', `<button data-act="say" data-arg="Choose a CSV file: name, email, role, class.">${icon('up')}Import a list</button><button class="primary" data-act="addPeople">${icon('plus')}Add a person</button>`)}
      <ul class="tiles">${[['users', 52, 'People'], ['book', 7, 'Classes'], ['shield', 9, 'Staff'], ['clock', waiting.length, 'To verify']].map(([ic, v, w], k) => `<li class="card in ${k === 3 && v ? 'warn' : ''}" ${i(k)}><span>${icon(ic)}</span><b data-count="${v}">0</b><p>${w}</p></li>`).join('')}</ul>
      ${tabs('people', [['waiting', 'To verify', waiting.length], ['staff', 'Staff'], ['students', 'Students'], ['activity', 'Activity']])}
      ${tab === 'waiting' ? (waiting.length ? `<ul class="verify">${waiting.map((p, k) => `<li class="card in" data-person="${p[0]}" ${i(k)}>${avatar(p[0], k)}<div><b>${p[0]}</b><small>${mail(p[0])} · ${p[2]}</small></div><span class="chip">${p[1]}</span><small class="muted">signed up ${p[3]}</small>
            <span class="need-do"><button class="primary" data-act="verify" data-arg="${p[0]}">${icon('tick')}Verify</button><button class="quiet" data-act="verify" data-arg="${p[0]}">Decline</button></span></li>`).join('')}</ul>` : empty('lotus', 'Nobody is waiting', 'New staff sign-ups show up here before they can create a class.'))
      : tab === 'activity' ? `<div class="card in"><ul class="feed">${[['tick', '<b>Priya Menon</b> published Exploring Magnets', 'Yesterday'], ['users', '<b>School admin</b> added 18 students to 6 – B', '24 Dec'], ['book', '<b>R. Kumar</b> saved a textbook', '23 Dec'], ['lock', '<b>A. Thomas</b> changed their password', '22 Dec']].map(([ic, w, when]) => `<li><span>${icon(ic)}</span><p>${w}<small>${when}</small></p></li>`).join('')}</ul></div>`
      : `<div class="card flush in"><table class="people"><thead><tr><th>Name</th><th>Role</th><th>Classes</th><th></th></tr></thead><tbody>${(tab === 'staff' ? STAFF : ROSTER['6a'].slice(0, 10).map(n => [n, 'Student', '6 – A'])).map((p, k) => `<tr class="in" ${i(k)}><th scope="row">${avatar(p[0], k)}<span><b>${p[0]}</b><small>${mail(p[0])}</small></span></th><td><span class="chip">${p[1]}</span></td><td class="muted">${p[2]}</td><td class="end"><button class="m-icon" data-act="personMenu" data-arg="${p[0]}" aria-label="More for ${p[0]}">${icon('dots')}</button></td></tr>`).join('')}</tbody></table></div>`}`;
  }
  const INBOX = [['Ramesh Babu', 'School rollout', 'We are a school of 600 students. Can two sections try it next month?', '10:12'], ['Sunita Sharma', 'Data and privacy', 'Where are the students’ names kept?', 'Yesterday'], ['Farah Ali', 'Something is not working', 'The PDF upload stopped at page 9.', '23 Dec']];
  function inbox() {
    const [name, topic, text] = INBOX[ST.msg];
    return `${head('Site messages', 'Sent from the public “Contact us” page.')}
      <div class="inbox in"><ul>${INBOX.map((m, k) => `<li><button data-act="openMsg" data-arg="${k}" aria-current="${ST.msg === k}">${avatar(m[0], k)}<span><b>${m[0]}</b><small>${m[1]}</small></span><time>${m[3]}</time></button></li>`).join('')}</ul>
        <article class="card"><div class="who">${avatar(name, ST.msg)}<div><h3>${name}</h3><p class="muted">${mail(name)} · ${topic}</p></div></div><p class="msg-text">${text}</p>
          <div class="row left"><button class="primary" data-act="say" data-arg="Opens your email with the address filled in.">${icon('mail')}Reply by email</button><button data-act="say" data-arg="Marked as done.">${icon('tick')}Done</button></div></article></div>`;
  }

  const messages = () => M.messages.page();

  // ---------------------------------------------------------------- the frame
  const PAGES = { home, classes, class: klass, subject, messages, insights, words, share, settings, people, inbox };
  const NAMES = { home: 'Home', classes: 'Classes', messages: 'Messages', insights: 'Insights', words: 'Word bank', share: 'Print and share', settings: 'Settings', people: 'People', inbox: 'Site messages' };
  let here = { page: '', arg: '' };

  // On a phone the bar is a drawer, so it always shows its words.
  const folded = () => window.innerWidth > 800 && (ST.folded === null ? window.innerWidth < 1120 : ST.folded);
  const badges = () => ({ messages: M.messages.waitingCount(), people: PENDING.length - ST.verified.size, inbox: 3 });

  function frame() {
    root.className = 'st-app' + (folded() ? ' folded' : '');
    root.innerHTML = `${S.html({ rail: folded(), badges: badges() })}<div class="st-scrim" data-act="nav"></div>
      <div class="st-main"><header class="st-top"><button class="m-icon st-menu" data-act="nav" aria-label="Menu">${icon('menu')}</button><nav class="crumbs" aria-label="You are here"></nav>
        <button class="st-search" data-act="palette">${icon('search')}<span>Search or jump to…</span><kbd>Ctrl K</kbd></button>
        <button class="m-icon" data-act="flipTheme" aria-label="Light or dark">${icon('moon')}</button>
        <button class="m-icon bell" data-act="bell" aria-label="Notifications">${icon('bell')}<em>4</em></button></header>
      <main class="st-page" id="page"></main></div>`;
  }

  function crumbs() {
    const { page, arg } = here;
    const out = [['#/home', 'Home']];
    if (page === 'class' || page === 'subject') {
      const cid = page === 'class' ? arg : SUBJECTS[arg]?.cls;
      out.push(['#/classes', 'Classes'], [`#/class/${cid}`, CLASSES[cid]?.name]);
      if (page === 'subject') out.push(['', SUBJECTS[arg]?.name]);
    } else if (page !== 'home') out.push(['', NAMES[page]]);
    return out.map(([href, w], k) => (k === out.length - 1 ? `<span aria-current="page">${w}</span>` : `<a href="${href}">${w}</a>`)).join('<i>/</i>');
  }

  /** Puts the page on screen. Fresh means the teacher has just arrived, so things come in one by one. */
  function draw(fresh) {
    const page = document.getElementById('page');
    page.className = `st-page page-${here.page}${fresh ? ' fresh' : ''}`;
    page.innerHTML = PAGES[here.page](here.arg);
    settle(page, fresh);
    if (fresh) { clearTimeout(draw.t); draw.t = setTimeout(() => page.classList.remove('fresh'), 1400); }
  }
  /** Numbers count up and rings fill; tab lines slide under the open tab. */
  function settle(box, fresh) {
    box.querySelectorAll('[data-count]').forEach(el => {
      const to = Number(el.dataset.count);
      if (!fresh || calm()) { el.textContent = to; return; }
      const start = performance.now();
      const step = now => { const k = Math.min(1, (now - start) / 700); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
    if (fresh && !calm()) box.querySelectorAll('[data-p]').forEach(el => { el.style.setProperty('--p', 0); requestAnimationFrame(() => requestAnimationFrame(() => el.style.setProperty('--p', el.dataset.p))); });
    box.querySelectorAll('.tabs').forEach(t => {
      const on = t.querySelector('[aria-selected="true"]');
      const line = t.querySelector('.tab-line');
      if (on) { line.style.width = on.offsetWidth + 'px'; line.style.translate = `${on.offsetLeft}px 0`; }
    });
  }

  function mark() {
    const bar = root.querySelector('.sb');
    const { page, arg } = here;
    const active = page === 'class' || page === 'subject' ? 'classes' : page;
    const sub = page === 'class' ? arg : page === 'subject' ? SUBJECTS[arg]?.cls : '';
    bar.querySelectorAll('[data-nav]').forEach(a => {
      const on = a.dataset.nav === active || a.dataset.nav === `class/${sub}`;
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    S.glide();
    badge();
  }
  function badge() {
    const b = badges();
    Object.entries(b).forEach(([k, n]) => { const el = root.querySelector(`[data-badge="${k}"]`); if (el) { el.textContent = n; el.hidden = !n; } });
  }

  function route() {
    const [page = 'home', arg = ''] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    close();
    if (window.PUBLIC.has(page)) {
      here = { page: 'public', arg };
      window.PUBLIC.show(root, page, arg);
      return walk();
    }
    const next = PAGES[page] ? { page, arg } : { page: 'home', arg: '' };
    if (next.page !== here.page || next.arg !== here.arg) { ST.find = ''; ST.filter = 'all'; }
    const first = !root.querySelector('.st-page');
    if (first) frame();
    const change = () => {
      here = next;
      root.classList.remove('open');
      root.querySelector('.crumbs').innerHTML = crumbs();
      draw(true);
      mark();
      window.scrollTo(0, 0);
    };
    if (!first && !calm() && document.startViewTransition) document.startViewTransition(change);
    else change();
    here = next;
    walk();
  }

  // ---------------------------------------------------------------- things that open over the page
  function close() { pop.innerHTML = ''; pop.className = ''; M.drawer.hidden = true; }
  function menu(anchor, items) {
    const r = anchor.getBoundingClientRect();
    pop.className = 'as-menu';
    pop.innerHTML = `<div class="menu" role="menu" style="top:${Math.min(r.bottom + 6, window.innerHeight - 60 - items.length * 42)}px;left:${Math.max(8, Math.min(r.left, window.innerWidth - 260))}px">${items.map(([ic, w, act, arg = '']) => `<button role="menuitem" data-act="${act}" data-arg="${esc(arg)}">${icon(ic)}${w}</button>`).join('')}</div>`;
    pop.querySelector('button').focus();
  }

  const jumps = () => [
    ...Object.entries(NAMES).map(([k, w]) => ['arrow', w, 'Page', `#/${k}`]),
    ...Object.entries(CLASSES).map(([k, c]) => ['book', c.name, 'Class', `#/class/${k}`]),
    ...Object.entries(SUBJECTS).map(([k, s]) => ['book', `${s.name} · ${CLASSES[s.cls].name}`, 'Subject', `#/subject/${k}`]),
    ...Object.values(CHAPTERS).flat().map(c => ['eye', c.title, 'Chapter', `review.html${c.hash}`]),
    ...Object.entries(ROSTER).slice(0, 2).flatMap(([k, list]) => list.map(n => ['users', n, `Student · ${CLASSES[k].name}`, `#/class/${k}`])),
    ['plus', 'Add a chapter', 'Do', 'review.html#add'], ['send', 'Message a class', 'Do', '#/messages'], ['print', 'Print a class card', 'Do', '#/share'], ['out', 'Public website', 'Page', '#/site']
  ];
  let found = [], at = 0;
  function results(q) {
    const want = q.trim().toLowerCase();
    const all = jumps();
    found = (want ? all.filter(x => `${x[1]} ${x[2]}`.toLowerCase().includes(want)) : [all.find(x => x[1] === 'Add a chapter'), all.find(x => x[1] === 'Messages'), all.find(x => x[1] === 'Science · Class 6 – A'), all.find(x => x[1] === 'Exploring Magnets'), all.find(x => x[1] === 'Print a class card')]).slice(0, 8);
    at = 0;
    return found.length ? found.map((x, k) => `<a role="option" href="${x[3]}" aria-selected="${k === 0}">${icon(x[0])}<span>${x[1]}</span><small>${x[2]}</small></a>`).join('') : '<p class="muted">Nothing found. Try a class, a chapter or a student’s name.</p>';
  }
  function palette() {
    pop.className = 'as-palette';
    pop.innerHTML = `<div class="palette" role="dialog" aria-modal="true" aria-label="Search"><label>${icon('search')}<input id="pal" placeholder="Search a class, chapter, student or page" autocomplete="off"><kbd>Esc</kbd></label><div class="pal-list" role="listbox">${results('')}</div></div>`;
    document.getElementById('pal').focus();
  }

  // the three steps of making a class, with the card drawn as you go
  const NEW = { step: 0, grade: 7, section: 'A', subjects: new Set(['Science']), lang: 'Hindi' };
  function wizard() {
    const step = [
      `<h3>Which class?</h3><div class="pickrow">${[5, 6, 7, 8, 9, 10].map(g => `<button data-act="grade" data-arg="${g}" aria-pressed="${NEW.grade === g}">${g}</button>`).join('')}</div><h3>Section</h3><div class="pickrow">${['A', 'B', 'C', 'D'].map(s => `<button data-act="section" data-arg="${s}" aria-pressed="${NEW.section === s}">${s}</button>`).join('')}</div>`,
      `<h3>Which subjects?</h3><p class="muted">Pick all you want in this class. You can add more later.</p><div class="pickrow wrap">${Object.keys(SUBJECT_COVER).map(s => `<button data-act="subj" data-arg="${s}" aria-pressed="${NEW.subjects.has(s)}">${s}</button>`).join('')}</div>`,
      `<h3>Which language do students learn in?</h3><div class="pickrow wrap">${['English', 'Hindi', 'Telugu', 'Kannada'].map(l => `<button data-act="wlang" data-arg="${l}" aria-pressed="${NEW.lang === l}">${l}</button>`).join('')}</div><p class="muted">Every chapter keeps the English beside it.</p>`
    ][NEW.step];
    pop.className = 'as-modal';
    pop.innerHTML = `<div class="wizard" role="dialog" aria-modal="true" aria-label="New class">
      <aside style="${colours('maths/protractor/0')}">${art('book')}<div class="wz-card"><b>Class ${NEW.grade} – ${NEW.section}</b><span>${[...NEW.subjects].map(s => `<i>${s}</i>`).join('') || '<i>No subject yet</i>'}</span><small>${NEW.lang}</small></div></aside>
      <div class="wz-form"><div class="wz-dots" aria-label="Step ${NEW.step + 1} of 3">${[0, 1, 2].map(k => `<i class="${k <= NEW.step ? 'on' : ''}"></i>`).join('')}<button class="m-icon" data-act="shut" aria-label="Close">${icon('x')}</button></div>${step}
        <div class="actions">${NEW.step ? '<button data-act="wstep" data-arg="-1">Back</button>' : ''}<button class="primary big" data-act="${NEW.step === 2 ? 'makeClass' : 'wstep'}" data-arg="1" ${NEW.subjects.size ? '' : 'disabled'}>${NEW.step === 2 ? 'Create class' : 'Next'} ${icon('arrow')}</button></div></div></div>`;
  }

  // ---------------------------------------------------------------- actions
  Object.assign(ACT, {
    nav() { root.classList.toggle('open'); },
    tab(a) { const [key, id] = a.split(':'); ST.tab[key] = id; ST.find = ''; draw(false); },
    later(id, b) { const li = b.closest('.need'); li.classList.add('gone'); setTimeout(() => { ST.later.add(id); draw(false); }, calm() ? 0 : 320); },
    allBack() { ST.later.clear(); draw(false); },
    say(words) { close(); toast(words); },
    filter(f) { ST.filter = f; draw(false); },
    cls(v) { ST.cls = v; draw(true); },
    chart(v) { ST.chart = v; draw(false); },
    wordLang(v) { ST.lang = v; draw(false); },
    flip(_, b) { b.classList.toggle('turned'); },
    save(w) { if (ST.saved.has(w)) ST.saved.delete(w); else ST.saved.add(w); draw(false); },
    use(name) { toast(`${name}: opens "Add a chapter" with this text ready.`); setTimeout(() => { location.href = 'review.html#add'; }, 900); },
    paper(name) { sheet(`Handout: ${name}`, `<p class="muted">A paper copy of the chapter for students without a phone: the text, pictures, word list and questions.</p><div class="sheet-paper"><h3>${name}</h3>${'<i></i>'.repeat(14)}</div><div class="row left"><button class="primary" data-act="say" data-arg="Opens the computer's print window.">${icon('print')}Print</button></div>`); },
    set(id) { ST.set = id; draw(false); },
    theme(v) { if (v) document.documentElement.dataset.theme = v; else delete document.documentElement.dataset.theme; draw(false); },
    motion(v) { if (v) document.documentElement.dataset.motion = v; else delete document.documentElement.dataset.motion; draw(false); },
    flipTheme() { const d = document.documentElement.dataset; const dark = d.theme ? d.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; d.theme = dark ? 'light' : 'dark'; if (here.page === 'settings') draw(false); },
    verify(name, b) { const li = b.closest('li'); li.classList.add('gone'); setTimeout(() => { ST.verified.add(name); draw(false); badge(); toast(b.textContent.includes('Decline') ? `${name} was declined.` : `${name} can now sign in and make a class.`); }, calm() ? 0 : 320); },
    openMsg(k) { ST.msg = Number(k); draw(false); },
    student(name) {
      const voice = voiceHome.has(name);
      sheet(name, `<div class="who">${avatar(name)}<div><p class="muted">${mail(name)}</p><span class="chip">${CLASSES[here.arg]?.name || ''}</span></div></div>
        <h3 class="sheet-h">What their app opens on</h3><div class="picks">${[['std', 'Standard home', 'The usual screens', !voice], ['voice', 'Voice home', 'For a student who is blind or has low vision', voice]].map(([v, t, d, on]) => `<label class="pick"><input type="radio" name="home" data-home="${v}" data-who="${esc(name)}" ${on ? 'checked' : ''}><b>${t}</b><small>${d}</small></label>`).join('')}</div>
        <p class="note-line">${icon('lock')}Only their teachers see this. Study progress stays on their phone.</p>
        <div class="row left"><a class="btn primary" href="#/messages">${icon('chat')}Message</a><button data-act="say" data-arg="A new password was made. Hand it to the student.">${icon('redo')}Reset password</button><button class="quiet" data-act="say" data-arg="Asks you to confirm, then removes them from this class.">${icon('trash')}Remove</button></div>`);
    },
    addPeople() { sheet('Add students', `<p class="muted">One per line: name, email. Or drop a CSV file here.</p><textarea class="paste" rows="8" placeholder="Asha George, asha.george@school.example&#10;Ravi Teja, ravi.teja@school.example"></textarea><p class="note-line">${icon('lock')}Each student gets a first password and chooses their own.</p><div class="row left"><button class="primary" data-act="say" data-arg="Students added. Their first passwords are ready to print.">${icon('plus')}Add to class</button></div>`); },
    subjectMenu(_, b) { menu(b, [['book', 'Change name or textbook', 'say', 'A short form to rename it or change the textbook.'], ['users', 'Teachers and reviewers', 'say', 'Who else can edit this subject.'], ['trash', 'Delete this subject', 'say', 'Asks you to type the subject name, then removes it.']]); },
    chapterMenu(title, b) { menu(b, [['eye', 'See it as a student', 'link', 'review.html#preview'], ['print', 'Print a handout', 'paper', title], ['redo', 'Restart the draft', 'say', 'Asks first. Students keep what is published.'], ['trash', 'Delete the chapter', 'say', 'Asks first, then takes it off the phones.']]); },
    personMenu(name, b) { menu(b, [['users', 'Change role', 'say', `Choose a new role for ${name}.`], ['redo', 'Reset password', 'say', 'A new password was made.'], ['trash', 'Delete account', 'say', 'Asks first, then removes the account.']]); },
    link(href) { close(); location.href = href; },
    bell(_, b) {
      pop.className = 'as-menu';
      const r = b.getBoundingClientRect();
      pop.innerHTML = `<div class="menu notes" role="dialog" aria-label="Notifications" style="top:${r.bottom + 8}px;left:${Math.max(8, r.right - 340)}px"><h3>Notifications</h3>${[['chat', '4 students are waiting for a reply', '#/messages'], ['flag', '6 students marked a sentence', '#/insights'], ['eye', 'How plants make food is ready to publish', 'review.html#publish'], ['users', '3 staff are waiting to be verified', '#/people']].map(([ic, w, href], k) => `<a href="${href}" style="--i:${k}">${icon(ic)}<span>${w}</span></a>`).join('')}</div>`;
    },
    palette,
    shut: close,
    newClass() { NEW.step = 0; wizard(); },
    grade(g) { NEW.grade = Number(g); wizard(); }, section(s) { NEW.section = s; wizard(); }, wlang(l) { NEW.lang = l; wizard(); },
    subj(s) { if (NEW.subjects.has(s)) NEW.subjects.delete(s); else NEW.subjects.add(s); wizard(); },
    wstep(d) { NEW.step += Number(d); wizard(); },
    makeClass() { close(); toast(`Class ${NEW.grade} – ${NEW.section} is ready. Now add its students.`); }
  });

  // ---------------------------------------------------------------- listening
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-side]');
    if (s) {
      if (s.dataset.side === 'fold') { ST.folded = !folded(); root.querySelector('.sb').outerHTML = S.html({ rail: folded(), badges: badges() }); root.classList.toggle('folded', folded()); mark(); }
      else menu(s, [['book', 'Add a chapter', 'link', 'review.html#add'], ['classes', 'New class', 'newClass'], ['users', 'Add students', 'addPeople'], ['send', 'Write a message', 'link', '#/messages']]);
      return;
    }
    if (pop.innerHTML && !e.target.closest('.menu, .palette, .wizard, [data-act="bell"], [data-act$="Menu"], [data-act="palette"], [data-act="newClass"]') && (e.target === pop || !pop.contains(e.target))) close();
    if (e.target.closest('.pal-list a')) close();
    if (e.target.closest('.menu button') && pop.classList.contains('as-menu')) { pop.innerHTML = ''; pop.className = ''; }
    if (here.page === 'messages') setTimeout(badge, 0);
  });
  document.addEventListener('input', e => {
    const x = e.target;
    if (x.id === 'class-find') { ST.find = x.value; const g = document.getElementById('ccs'); g.innerHTML = classGrid(); settle(g, false); }
    if (x.id === 'st-find') { ST.find = x.value; document.getElementById('st-rows').innerHTML = studentRows(here.arg); }
    if (x.id === 'word-find') { ST.find = x.value; document.getElementById('terms').innerHTML = termCards(); }
    if (x.id === 'pal') document.querySelector('.pal-list').innerHTML = results(x.value);
    if (x.id === 'del-word') document.getElementById('del-go').disabled = x.value !== 'DELETE';
    if (x.id === 'new-pass') { const v = x.value; document.getElementById('strength').dataset.s = !v ? 0 : 1 + Number(v.length >= 8) + Number(v.length >= 14) + Number(/\s|-/.test(v) && v.length >= 12); }
  });
  document.addEventListener('change', e => {
    const x = e.target;
    if (x.id === 'card-of') { ST.tab.card = x.value; draw(false); }
    if (x.dataset?.home) {
      if (x.dataset.home === 'voice') voiceHome.add(x.dataset.who); else voiceHome.delete(x.dataset.who);
      draw(false);
      toast(`${x.dataset.who}'s app opens on ${x.dataset.home === 'voice' ? 'Voice home' : 'the standard home'} next time it is online.`);
    }
  });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && root.querySelector('.st-page')) { e.preventDefault(); return palette(); }
    if (e.key === 'Escape') return close();
    if (e.key === 'Enter' && e.target.matches('tr[data-act]')) return e.target.click();
    if (e.target.id !== 'pal' || !found.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      at = (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length;
      document.querySelectorAll('.pal-list a').forEach((a, k) => a.setAttribute('aria-selected', k === at));
    }
    if (e.key === 'Enter') { const href = found[at][3]; close(); location.href = href; }
  });
  // one tooltip for chart columns and the folded side bar
  const tip = document.createElement('div');
  tip.className = 'tip';
  document.body.appendChild(tip);
  const showTip = e => {
    const t = e.target.closest?.('.bar-g[data-tip], .sb.mini [data-tip]');
    if (!t) { tip.classList.remove('on'); return; }
    const r = (t.querySelector?.('.col-mark') || t).getBoundingClientRect();
    tip.textContent = t.dataset.tip;
    tip.classList.add('on');
    const side = t.closest('.sb');
    tip.style.left = (side ? r.right + 10 : Math.max(8, r.left + r.width / 2 - tip.offsetWidth / 2)) + 'px';
    tip.style.top = (side ? r.top + r.height / 2 - 14 : r.top - 36) + 'px';
  };
  document.addEventListener('pointerover', showTip);
  document.addEventListener('focusin', showTip);
  window.addEventListener('resize', () => {
    const bar = root.querySelector('.sb');
    if (!bar) return;
    if (bar.classList.contains('mini') !== folded()) { bar.outerHTML = S.html({ rail: folded(), badges: badges() }); root.classList.toggle('folded', folded()); mark(); } else S.glide();
  });
  window.addEventListener('hashchange', route);

  // ---------------------------------------------------------------- the walkthrough control (not part of the design)
  const WALK = [['#/home', 'Home'], ['#/classes', 'Classes'], ['#/class/6a', 'One class'], ['#/subject/science', 'One subject'], ['#/messages', 'Messages'], ['#/insights', 'Insights'], ['#/words', 'Word bank'], ['#/share', 'Print and share'], ['#/settings', 'Settings'], ['#/people', 'People (admin)'], ['#/inbox', 'Site messages (admin)'],
    ['#/signin', 'Login (unchanged)'], ['#/register', 'Create account (unchanged)'], ['#/reset', 'Forgot password (unchanged)'], ['#/site', 'Website: welcome (unchanged)'], ['#/site/features', 'Website: features'], ['#/site/schools', 'Website: for schools'], ['#/site/solutions', 'Website: solutions'], ['#/site/templates', 'Website: templates'], ['#/site/guides', 'Website: guides'], ['#/site/pricing', 'Website: pricing'], ['#/site/contact', 'Website: contact'], ['#/site/delete', 'Website: delete account']];
  function walk() {
    const now = location.hash || '#/home';
    const k = Math.max(0, WALK.findIndex(w => w[0] === now));
    document.getElementById('walk').innerHTML = `<span>Mockup</span><a href="${WALK[(k + WALK.length - 1) % WALK.length][0]}" aria-label="Previous screen">‹</a>
      <select id="walk-to" aria-label="Jump to a screen">${WALK.map(([h, name], n) => `<option value="${h}" ${h === now ? 'selected' : ''}>${n + 1}. ${name}</option>`).join('')}<option value="review.html#add">A chapter, step by step</option></select>
      <a class="go" href="${WALK[(k + 1) % WALK.length][0]}">Next ›</a>`;
    const sel = document.getElementById('walk-to');
    sel.onchange = () => { if (sel.value.startsWith('review')) location.href = sel.value; };
  }

  window.addEventListener('DOMContentLoaded', route);
})();
