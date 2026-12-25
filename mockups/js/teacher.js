// The teacher's website: the current studio screens (same markup and styles) with the planned additions, marked "New".
// Runs inside the mockup's desktop frame (index.html) or on its own (teacher.html).
(function () {
  const embedded = window.parent !== window;
  window.M = window.M || { S: { tc: { modes: {} } } };
  const data = window.MAGNETS;
  const PAGES = data.content.pages;

  // ---------- icons: the studio's own (components/icons.tsx) ----------
  const PATHS = {
    calculator: 'M6 3h12v18H6ZM9 7h6M9 12h.1M12 12h.1M15 12h.1M9 16h.1M12 16h.1M15 16h.1',
    home: 'M3 10.5 12 3l9 7.5M5.5 9v11h13V9M10 20v-5h4v5',
    classes: 'M12 6.5C10 5 7 4.5 3 5v13c4-.5 7 0 9 1.5 2-1.5 5-2 9-1.5V5c-4-.5-7 0-9 1.5Zm0 0v13',
    glossary: 'M6 3h13v15H6a2 2 0 0 0-2 2V5a2 2 0 0 1 2-2ZM4 20a2 2 0 0 0 2 2h13v-4',
    analytics: 'M5 20v-7M12 20V4M19 20v-11',
    resources: 'M3 6a1 1 0 0 1 1-1h5l2 2.5h9a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1ZM3 10h18',
    settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM10.3 3h3.4l.5 2.6 1.9 1.1 2.5-.9 1.7 3-2 1.7v2.2l2 1.7-1.7 3-2.5-.9-1.9 1.1-.5 2.6h-3.4l-.5-2.6-1.9-1.1-2.5.9-1.7-3 2-1.7v-2.2l-2-1.7 1.7-3 2.5.9 1.9-1.1Z',
    help: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5M12 17.2v.1',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-4-4',
    bell: 'M6 16V10a6 6 0 0 1 12 0v6l1.5 2h-15ZM10 21h4',
    signOut: 'M14 4H5v16h9M10 12h11M17 8l4 4-4 4',
    people: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20c0-3.5 2.9-5.5 6.5-5.5S15.5 16.5 15.5 20M16 4.5a3.5 3.5 0 0 1 0 6.5M17.5 14.8c2.4.6 4 2.4 4 5.2',
    trend: 'M4 4h16v13H9l-5 4ZM8 13l3-3 2 2 4-4M14 8h3v3',
    plus: 'M12 5v14M5 12h14',
    atom: 'M12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2ZM12 3c5 0 5 18 0 18S7 3 12 3ZM4.2 7.5c2.5-4.3 18.1 4.7 15.6 9S1.7 11.8 4.2 7.5ZM19.8 7.5c2.5 4.3-13.1 13.3-15.6 9S17.3 3.2 19.8 7.5Z',
    dna: 'M5 3c0 6 14 12 14 18M19 3c0 6-14 12-14 18M8 6h8M8.5 18h7M10 9.5h4M10 14.5h4',
    tick: 'M4.5 12.5 9.5 17.5 19.5 6.5',
    check: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM8 12.2l2.7 2.7L16 9.5',
    play: 'M7 5l12 7-12 7Z',
    pdf: 'M6 3h8l5 5v13H6ZM14 3v5h5M9 17c2-1 3.5-4 3.5-6s-1.5-1.5-1 .5 2 4 4.5 4.5-.5 1.5-2 .5-3.5-.5-5 .5Z',
    file: 'M6 3h8l5 5v13H6ZM14 3v5h5M9 13h6M9 17h6',
    eye: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    upload: 'M12 16V5m-4 4 4-4 4 4M5 15v5h14v-5',
    sparkle: 'M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9ZM19 16v4M17 18h4',
    scan: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M7 12h10',
    list: 'M9 6h11M9 12h11M9 18h11M4 6h.1M4 12h.1M4 18h.1',
    translate: 'M3 5h10M8 3v2M11 5c-.8 4-3.8 7.5-7.5 9M5.5 9c1.5 2.5 3.5 4 6 5M13 21l4.5-10L22 21M14.5 17.5h6',
    pause: 'M8 5v14M16 5v14',
    chevron: 'M6 9l6 6 6-6',
    arrow: 'M4 12h16M14 6l6 6-6 6',
    refresh: 'M20 11a8 8 0 0 0-14-4L4 9m0-5v5h5M4 13a8 8 0 0 0 14 4l2-2m0 5v-5h-5',
    pen: 'M4 20l1-4L16 5l3 3L8 19ZM14 7l3 3',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6ZM8.5 12l2.5 2.5 4.5-5',
    alert: 'M12 4 2.5 20h19ZM12 10v4M12 17v.1',
    tools: 'M14 7a4 4 0 0 0 5.5 4.6L11 20a2 2 0 0 1-3-3l8.5-8.5M4 5l3-2 4 4v2H9L5 5.5ZM15 15l5 5',
    lock: 'M6 11h12v9H6ZM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14.5v2',
    download: 'M12 4v11m-4-4 4 4 4-4M5 17v3h14v-3',
    calendar: 'M4 6h16v15H4ZM4 10.5h16M8 3v5M16 3v5',
    chat: 'M4 5h16v11H9l-5 4Z',
    printer: 'M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7Z',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6',
    globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
    cap: 'M2 9l10-5 10 5-10 5ZM6 11v5c3 3 9 3 12 0v-5M22 9v6',
    sort: 'M4 6h10M4 12h7M4 18h4M17 5v14m-3-3 3 3 3-3',
    grid: 'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z'
  };
  const icon = (name, size = 20, cls = '') => `<svg ${cls ? `class="${cls}"` : ''} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;
  const logo = size => {
    const shape = 'M18.6 1 37.4 11.8v7L21.6 28.6c-2.4 1.5-5.4.8-6.7-1.5s-.5-4.9 1.8-6.2l10.2-6.6-8.3-4.1L7.8 16v13.1l11.6 6.4 18-9.5v8.6L18.9 44.5.8 34V11.8Z';
    return `<svg class="brand-mark" width="${size}" height="${size}" viewBox="-3.9 -0.3 46 46" aria-hidden="true"><defs><linearGradient id="lg${size}" gradientUnits="userSpaceOnUse" x1="3" y1="30" x2="37" y2="30"><stop offset="0" stop-color="#2449e0"/><stop offset=".55" stop-color="#6a55ee"/><stop offset="1" stop-color="#ad66f2"/></linearGradient></defs><path d="${shape}" fill="url(#lg${size})" stroke="url(#lg${size})" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
  };

  // ---------- state ----------
  const NAMES = ['The Wonderful World of Science', 'Diversity in the Living World', 'Mindful Eating: A Path to a Healthy Body', 'Exploring Magnets', 'Measurement of Length and Motion', 'Materials Around Us', 'Temperature and its Measurement', 'A Journey through States of Water', 'Methods of Separation in Everyday Life', 'Living Creatures: Exploring their Characteristics', 'Nature’s Treasures', 'Beyond Earth'];
  const fresh = () => ({
    screen: 'dashboard', status: 'in_review', page: 8, level: 'standard', card: 0, back: false, quiz: 0, term: 0, node: 'root',
    resolved: {}, classView: 'book', step: 0, building: 0, both: false, notify: true, note: '', delivered: 0,
    lesson: 'review', lstep: 0, lpart: 2, lok: {},   // the audio lesson: none, making, review or approved
    voice: ['Meera Nair'], added: [],   // students whose app opens on Voice home, and students added here
    zoom: 100, from: 'chapter.pages', chatView: 'chat', chat: null, draft: '', restricted: true, previewPage: 0,
    // Questions from other students. The mockup's own student is added by the phone.
    others: [
      { id: 'o1', ch: 'magnets', page: 9, q: 'If I break a magnet, do I get one north pole and one south pole?', at: '10:05', reply: '', draft: 'Yes. Each piece becomes a full magnet with its own north and south pole. Read page 69 again.' },
      { id: 'o2', ch: 'food', page: 0, q: 'Where does the oxygen go?', at: '09:40', reply: '', draft: 'The leaf lets it out into the air through tiny openings. It is the air we breathe.' },
      { id: 'o3', ch: 'food', page: 0, q: 'Can a leaf make food from a torch?', at: 'Yesterday', reply: 'A little, but a torch is much weaker than the sun.' }
    ]
  });
  let T = fresh();
  const originals = [...data.study.flashcards, ...data.study.quiz, ...data.glossary.terms].map(o => [o, JSON.stringify(o)]);
  let shared = { pub: 'none', threads: [] };

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const plain = s => s.replace(/\[\[[a-z0-9-]+\|([^\]]*)\]\]/g, '$1');
  const post = msg => { if (embedded) window.parent.postMessage(msg, '*'); };
  const tag = (text = 'New') => `<em class="new-tag">${text}</em>`;
  const bookImg = n => `book/page-${String(n).padStart(2, '0')}.jpg`;
  const hideBroken = 'onerror="this.style.visibility=\'hidden\'"';
  const words = (p, level = 'standard') => p.sentences.map(s => plain(s[level] || s.standard)).join(' ');
  const modeOf = n => data.modeOf(n);
  const counts = () => ['explain', 'summary', 'skip'].map(m => PAGES.filter(p => modeOf(p.n) === m).length);
  // A paragraph's number as the studio writes it (p1, p2 …), over the parts students will get.
  const paraNo = id => data.content.paragraphs.findIndex(p => p.id === id) + 1;

  // The things the AI was unsure about, shown in the studio's existing flag panel.
  const FLAGS = [
    { id: 'pg8', page: 8, kind: 'picture uncertain', msg: 'The two photos on this page look alike. Check that the words say what is different.' },
    { id: 'pg14', page: 14, kind: 'page shortened', msg: 'Pages 74 to 77 hold questions and a project, so they are shortened. Choose Explain for any page you want in full.' }
  ];
  const openFlags = () => FLAGS.filter(f => !T.resolved[f.id]);

  // ---------- the frame: sidebar and top bar (components/Shell.tsx) ----------
  const nav = active => [['dashboard', 'Dashboard', 'home'], ['classes', 'Classes', 'classes'], ['', 'Glossary Commons', 'glossary'], ['', 'Analytics', 'analytics'], ['', 'Resources', 'resources'], ['', 'Settings', 'settings']]
    .map(([to, label, ic]) => `<li><a href="#" ${to ? `data-go="${to}"` : 'data-a="same"'} ${label === active ? 'aria-current="page"' : ''}>${icon(ic, 22)}<span>${label}</span>${label === 'Classes' ? '<small class="side-count">5 classes</small>' : ''}</a></li>`).join('');
  const waiting = () => allQuestions().filter(q => !q.reply).length;
  const shell = (body, crumbs, active = 'Classes') => `<div class="app">
    <aside class="sidebar"><div class="side-brand"><a class="brand" href="#" data-go="classes">${logo(40)}<span>eLearn <em class="ai-badge">AI</em></span></a><p>The AI Classroom Platform</p></div>
      <nav aria-label="Main"><ul class="side-nav">${nav(active)}</ul></nav>
      <div class="side-foot"><button type="button" data-a="same">${icon('help', 22)}<span>Help &amp; Support</span></button></div></aside>
    <div class="app-body">
      <header class="topbar"><div id="topbar-crumbs" class="crumb-slot"><nav aria-label="Breadcrumb" class="breadcrumb"><ol>${[['Dashboard', 'dashboard'], ...crumbs].map(([l, to], i, all) => `<li ${i === all.length - 1 ? 'aria-current="page"' : ''}>${to && i < all.length - 1 ? `<a href="#" data-go="${to}">${l}</a>` : l}</li>`).join('')}</ol></nav></div>
        <div class="topbar-tools"><button type="button" class="search-trigger" data-a="same">${icon('search', 18)}<span class="search-trigger-text">Search across classes...</span><kbd>Ctrl K</kbd></button>
          <div class="notif"><button type="button" class="round-btn" data-go="insights" aria-label="Notifications">${icon('bell', 22)}${waiting() ? `<span class="badge">${waiting()}</span>` : ''}</button></div>
          <button type="button" class="round-btn" data-a="same" aria-label="Help">${icon('help', 22)}</button>
          <span class="whoami"><span class="avatar-lg" style="width:40px;height:40px;--av:var(--accent-4)">PM</span><span class="whoami-text"><span class="whoami-name">Priya Menon</span><small>Teacher</small></span></span>
          <button type="button" class="sign-out" data-a="same">${icon('signOut', 18)}<span>Sign out</span></button></div></header>
      <main id="main">${body}</main></div></div>`;

  const modal = (size, title, desc, content, foot, closeTo) => `<div class="mock-backdrop"><dialog open class="modal modal-${size}" aria-label="${title}"><div class="modal-body">
    <header class="modal-head"><h2>${title}</h2><button type="button" class="icon-btn" aria-label="Close" data-go="${closeTo}">✕</button></header>
    ${desc ? `<div class="modal-desc">${desc}</div>` : ''}<div class="modal-content">${content}</div>${foot ? `<footer class="modal-foot">${foot}</footer>` : ''}</div></dialog></div>`;
  const statCards = list => `<ul class="stat-cards" aria-label="Summary">${list.map(([ic, value, label, sub, warn]) => `<li class="${warn ? 'tone-warn' : ''}"><span class="stat-icon${typeof ic === 'number' ? ' plain-ring' : ''}">${typeof ic === 'number' ? ring(ic) : icon(ic, 22)}</span><span><strong>${value}</strong><span>${label}</span>${sub ? `<span class="stat-sub${warn ? ' warn' : ''}">${sub}</span>` : ''}</span></li>`).join('')}</ul>`;

  // ---------- dashboard (unchanged) ----------
  const published = () => T.status === 'published';
  const chapterCount = () => (published() ? 4 : 3);
  const addedCount = () => (T.status === 'none' ? 3 : 4);
  const ring = share => `<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="10" fill="none" stroke="var(--border)" stroke-width="3.5"/><circle cx="14" cy="14" r="10" fill="none" stroke="var(--primary)" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${62.8 * share} 62.8" transform="rotate(-90 14 14)"/></svg>`;
  const dashboard = () => {
    const items = [
      waiting() && ['Questions from your students', 'Class 6 – A Science', 'questions', 'Urgent', 'Reply', 'insights'],
      T.status === 'in_review' && ['Exploring Magnets is ready to review', 'Class 6 – A Science', 'review', 'Ready to review', 'Review draft', 'chapter.pages'],
      T.status === 'approved' && ['Exploring Magnets is approved: build it', 'Class 6 – A Science', 'approved', 'Approved', 'Build', 'chapter.pages'],
      T.status === 'built' && ['Exploring Magnets is built: publish it', 'Class 6 – A Science', 'built', 'Built', 'Publish', 'chapter.pages']
    ].filter(Boolean);
    return shell(`<div class="page dash"><header class="page-head hero"><div><h1>Welcome back, Priya <span class="wave">👋</span></h1><p class="muted">What is waiting for you, and how your classes are doing.</p></div>
      <div class="hero-side">${statCards([['classes', 5, 'Active classes', `${addedCount() + 5} chapters`], ['people', 136, 'Students', 'in your classes'], ['alert', items.length, 'Waiting for you', items.length ? 'Needs review' : 'All clear', items.length > 0], [(chapterCount() + 5) / (addedCount() + 5), `${chapterCount() + 5} / ${addedCount() + 5}`, 'Units published', `${Math.floor((chapterCount() + 5) / (addedCount() + 5) * 100)}% complete`]])}</div></header>
      <div class="dash-columns">
        <section class="card"><div class="card-head"><h2>Needs your attention ${items.length ? `<span class="chip">${items.length} items</span>` : ''}</h2></div>
          ${items.length ? `<ul class="needs scroll">${items.map(([a, b, kind, label, act, to]) => `<li><div><strong>${a}</strong><small>${b}</small><span class="tag tag-${kind}">${label}</span></div><button class="btn small" data-go="${to}">${act}</button></li>`).join('')}</ul>` : '<p class="muted">Nothing is waiting for you.</p>'}</section>
        <section class="card"><h2>Chapters published</h2><p class="muted card-sub">Publishing progress by class</p><ul class="bars scroll">
          ${[['Class 6 – A Science', chapterCount(), addedCount(), 'blue'], ['Class 6 – B Science', 3, 3, 'blue'], ['Science Club Biology', 2, 2, 'blue']].map(([n, a, b, tone]) => `<li class="tone-${tone}"><div class="bars-head"><a href="#" data-go="subject.6a-sci">${n}</a></div><span class="bars-track"><span style="width:${a / b * 100}%"></span></span><span class="bars-pct">${Math.round(a / b * 100)}%</span><small>${a} of ${b} published</small></li>`).join('')}</ul></section>
        <section class="card"><div class="card-head"><h2>Recent activity</h2></div><select aria-label="Show"><option>All events</option></select><ul class="timeline scroll">
          ${[published() && ['Published a chapter', 'Exploring Magnets', 'just now'], ['Generated a draft', 'Exploring Magnets', '20 minutes ago'], ['Uploaded a source', 'Exploring Magnets', '25 minutes ago'], ['Added a chapter', 'Exploring Magnets', '26 minutes ago'], ['Sent a reply', 'Food from sunlight', 'yesterday']].filter(Boolean).map(([a, c, w]) => `<li><span><strong>Priya Menon</strong> · ${a}</span><small>${c} · Class 6 – A Science · ${w}</small></li>`).join('')}</ul></section>
      </div></div>`, [['Overview']], 'Dashboard');
  };

  const STAGES = [['sources', 'Sources'], ['drafting', 'Drafting'], ['review', 'Review'], ['approved', 'Approved'], ['built', 'Built'], ['published', 'Published']];
  const columnOf = s => ({ none: null, created: 'sources', sources_added: 'sources', drafting: 'drafting', in_review: 'review', approved: 'approved', building: 'built', built: 'built', published: 'published' })[s];
  const CHIP = { created: ['Created', ''], sources_added: ['Source added', ''], drafting: ['Drafting', 'sel'], in_review: ['In review', 'sel'], approved: ['Approved', 'ok'], building: ['Building', 'warn'], built: ['Built', 'ok'], published: ['Published', 'ok'] };
  const chip = s => `<span class="chip ${CHIP[s][1]}">${CHIP[s][0]}</span>`;
  const phones = () => `<p class="fine is-new">${T.delivered || 21} of 32 students have it</p>`;
  // a drawing of a QR code, not a working one
  const qr = () => `<svg viewBox="0 0 25 25" width="104" height="104" role="img" aria-label="QR code" style="background:#fff" shape-rendering="crispEdges"><path fill="#000" d="${Array.from({ length: 625 }, (_, i) => { const x = i % 25, y = Math.floor(i / 25), corner = (a, b) => x >= a && x < a + 7 && y >= b && y < b + 7; const eye = [[1, 1], [17, 1], [1, 17]].find(([a, b]) => corner(a, b)); const on = eye ? Math.max(Math.abs(x - eye[0] - 3), Math.abs(y - eye[1] - 3)) !== 2 : x > 0 && y > 0 && x < 24 && y < 24 && (x * 7 + y * 13 + x * y) % 5 < 2; return on ? `M${x} ${y}h1v1h-1z` : ''; }).join('')}"/></svg>`;

  // ---------- classes → subjects → chapters ----------
  // A class is a grade and a section. Its subjects are inside it, and chapters are added inside a subject.
  const ME = 'Priya Menon';
  const SUBJECT = { // name, icon, colour inside a class
    sci: ['Science', 'atom', 'green'], mat: ['Mathematics', 'calculator', 'blue'], eng: ['English', 'pen', 'orange'],
    hin: ['Hindi', 'translate', 'purple'], soc: ['Social Science', 'globe', 'teal'], bio: ['Biology', 'dna', 'teal']
  };
  const GANITA = ['Patterns in Mathematics', 'Lines and Angles', 'Number Play', 'Data Handling and Presentation', 'Prime Time', 'Perimeter and Area', 'Fractions', 'Playing with Constructions', 'Symmetry', 'The Other Side of Zero'];
  const POORVI = ['Fables and Folk Tales', 'Friendship', 'Nurturing Nature', 'Sports and Wellness', 'Culture and Tradition'];
  const MALHAR = ['मातृभूमि', 'गोल', 'पहली बूँद', 'हार की जीत', 'रहीम के दोहे', 'मेरी माँ', 'जलाते चलो'];
  const SOCIETY = ['Locating Places on the Earth', 'Oceans and Continents', 'Landforms and Life', 'Timeline and Sources of History', 'India, That Is Bharat'];
  const sub = (id, teacher, book, titles, done = 0) => ({ id, teacher, book, titles, done });
  const CLASSES = [
    { id: '6a', grade: 6, section: 'A', head: ME, students: 32, subjects: [sub('sci', ME, 'Curiosity', NAMES, 3), sub('mat', 'R. Kumar', 'Ganita Prakash', GANITA, 4), sub('eng', 'A. Thomas', 'Poorvi', POORVI, 2), sub('hin', 'S. Verma', 'Malhar', MALHAR, 3), sub('soc', 'M. Das', 'Exploring Society', SOCIETY, 0)] },
    { id: '6b', grade: 6, section: 'B', head: 'R. Kumar', students: 30, subjects: [sub('sci', ME, 'Curiosity', NAMES, 3), sub('mat', 'R. Kumar', 'Ganita Prakash', GANITA, 4)] },
    { id: '7a', grade: 7, section: 'A', head: ME, students: 34, subjects: [sub('sci', ME, null, []), sub('mat', 'R. Kumar', null, []), sub('eng', 'A. Thomas', null, [])] },
    { id: '8a', grade: 8, section: 'A', head: 'M. Das', students: 28, subjects: [sub('sci', ME, null, []), sub('soc', 'M. Das', null, [])] },
    { id: 'club', name: 'Science Club', grade: 6, section: '', head: ME, students: 12, subjects: [sub('bio', ME, 'All about plants', ['Food from sunlight', 'How plants make food'], 2)] }
  ];
  const TONE = { 6: 'blue', 7: 'green', 8: 'orange' }; // as today: the class colour follows the grade
  const classOf = id => CLASSES.find(c => c.id === id) || CLASSES[0];
  const subjectOf = ref => { const [cid, sid] = (ref || '6a-sci').split('-'); const c = classOf(cid); return { c, s: c.subjects.find(x => x.id === sid) || c.subjects[0] }; };
  const nameOf = c => c.name || `Class ${c.grade} – ${c.section}`;
  const isMain = (c, s) => c.id === '6a' && s.id === 'sci'; // the one subject this mockup can work in
  const doneOf = (c, s) => s.done + (published() && s.id === 'sci' && (c.id === '6a' || (c.id === '6b' && T.both)) ? 1 : 0);
  const questionsIn = (c, s) => (isMain(c, s) ? waiting() : 0);
  const draftsIn = (c, s) => (isMain(c, s) && T.status === 'in_review' ? 1 : 0);
  const waitingLine = (questions, drafts) => [questions && `<span class="chip warn">${questions} question${questions > 1 ? 's' : ''} waiting</span>`, drafts && `<span class="chip sel">${drafts} draft to review</span>`].filter(Boolean).join(' ');
  const meter = (done, total) => (total ? `<span class="meter"><span style="width:${done / total * 100}%"></span></span><small class="muted">${done} of ${total} chapters published</small>` : '<small class="muted">No chapters yet</small>');
  const subjectChip = (c, s) => `<li><a class="subj-chip tone-${SUBJECT[s.id][2]}" href="#" data-go="subject.${c.id}-${s.id}">${icon(SUBJECT[s.id][1], 15)}${SUBJECT[s.id][0]}</a></li>`;

  const classCard = c => {
    const q = c.subjects.reduce((n, s) => n + questionsIn(c, s), 0), d = c.subjects.reduce((n, s) => n + draftsIn(c, s), 0);
    return `<li class="class-tile tone-${TONE[c.grade]}">
    <div class="class-banner">${icon(c.id === 'club' ? 'dna' : 'cap', 30)}${icon(c.id === 'club' ? 'dna' : 'cap', 84, 'banner-art')}<span class="grade-pill">${c.id === 'club' ? 'Club' : `${c.grade} ${c.section}`}</span></div>
    <div class="class-body"><div class="class-title"><h2><a href="#" data-go="class.${c.id}">${nameOf(c)}</a></h2><p>${c.head === ME ? 'You are the class teacher' : `Class teacher: ${c.head}`} · ${c.students} students</p></div>
      <ul class="subj-chips" aria-label="Subjects">${c.subjects.map(s => subjectChip(c, s)).join('')}</ul>
      <p class="class-waiting">${waitingLine(q, d) || `<span class="muted">${icon('check', 15)} Nothing waiting for you</span>`}</p>
      <div class="class-actions"><button class="btn open-class" data-go="class.${c.id}">Open class ${icon('arrow', 18)}</button><button class="btn square" data-a="same" aria-label="Class settings">${icon('settings')}</button></div></div></li>`;
  };
  const myTeaching = () => CLASSES.flatMap(c => c.subjects.filter(s => s.teacher === ME).map(s => ({ c, s })));
  const classes = () => {
    const school = CLASSES.filter(c => c.id !== 'club'), mine = myTeaching();
    const total = CLASSES.reduce((n, c) => n + c.subjects.reduce((m, s) => m + doneOf(c, s), 0), 0);
    return shell(`<div class="page"><header class="page-head hero"><div><h1>Your classes</h1><p class="muted">Open a class to see its subjects. Chapters are added inside a subject.</p></div>
      <div class="hero-side">${statCards([['classes', CLASSES.length, 'Classes'], ['glossary', mine.length, 'Subjects you teach'], ['people', CLASSES.reduce((n, c) => n + c.students, 0), 'Students'], ['check', total, 'Chapters published']])}<button type="button" class="primary create" data-go="newclass">${icon('plus', 18)}Create a class</button></div></header>
    <section class="card my-subjects"><h2>Your subjects ${tag()}</h2><p class="muted card-sub">Go straight to what you teach.</p>
      <ul>${mine.map(({ c, s }) => `<li class="tone-${SUBJECT[s.id][2]}"><a href="#" data-go="subject.${c.id}-${s.id}"><span class="subject-icon">${icon(SUBJECT[s.id][1], 20)}</span><span><strong>${SUBJECT[s.id][0]}</strong><small>${nameOf(c)}</small></span>${questionsIn(c, s) + draftsIn(c, s) ? `<span class="badge-count">${questionsIn(c, s) + draftsIn(c, s)}</span>` : ''}</a></li>`).join('')}</ul></section>
    <div class="list-toolbar classes-toolbar" role="search"><div class="search">${icon('search', 18, 'search-icon')}<input type="search" placeholder="Search a class or a subject" aria-label="Find a class"><kbd>Ctrl F</kbd></div>
      <div class="filters"><span class="pick">${icon('cap', 18)}<select aria-label="Grade"><option>All grades</option></select>${icon('chevron', 16)}</span></div></div>
    ${[...new Set(school.map(c => c.grade))].map(g => `<h2 class="grade-head">Grade ${g}</h2><ul class="class-grid">${school.filter(c => c.grade === g).map(classCard).join('')}</ul>`).join('')}
    <h2 class="grade-head">Clubs and groups</h2><ul class="class-grid">${classCard(classOf('club'))}
      <li class="add-tile"><button type="button" data-go="newclass"><strong>${icon('plus')}Add a class</strong><span>A grade and section, with its subjects</span></button></li></ul></div>`, [['Classes']]);
  };

  const newClass = () => classes() + modal('md', 'Create a class', 'A class is a grade and section. Choose its subjects and who teaches each one.',
    `<div class="stack"><div class="grid-2"><div class="field"><label>Grade</label><select><option>7</option></select></div><div class="field"><label>Section</label><input value="B"></div></div>
      <div class="field"><label>Class teacher</label><select><option>${ME} (you)</option><option>R. Kumar</option></select></div>
      <fieldset class="field pick-subjects"><legend><strong>Subjects</strong></legend>${[['sci', true, ME], ['mat', true, 'R. Kumar'], ['eng', true, 'A. Thomas'], ['hin', false, 'S. Verma'], ['soc', false, 'M. Das']].map(([id, on, who]) => `<div class="pick-row"><label class="check"><input type="checkbox" ${on ? 'checked' : ''}> ${SUBJECT[id][0]}</label><select aria-label="Teacher of ${SUBJECT[id][0]}"><option>${who}</option></select></div>`).join('')}
        <button type="button" class="small" data-a="same">${icon('plus', 16)} Another subject</button></fieldset>
      <div class="field"><label>Students read in</label><select><option>English and Hindi</option><option>English and Telugu</option></select></div></div>`,
    '<button data-go="classes">Cancel</button><button class="primary" data-go="class.7a">Create class</button>', 'classes');

  // ---------- one class: its subjects, or its students ----------
  const classHead = c => `<header class="page-head class-head tone-${TONE[c.grade]}"><span class="class-head-icon">${icon(c.id === 'club' ? 'dna' : 'cap', 30)}</span><div><h1>${nameOf(c)}</h1><p class="row fine"><span class="chip">${c.head === ME ? 'You are the class teacher' : `Class teacher: ${c.head}`}</span><span class="chip">${c.students} students</span><span class="chip">${c.subjects.length} subject${c.subjects.length > 1 ? 's' : ''}</span></p></div></header>`;
  const classTabs = (c, tab) => `<div role="tablist" class="tabs">${[['class', 'Subjects', c.subjects.length], ['students', 'Students', c.students]].map(([to, label, n]) => `<button role="tab" aria-selected="${tab === to}" data-go="${to}.${c.id}">${label}<span class="chip small-chip">${n}</span></button>`).join('')}</div>`;
  const subjectRow = (c, s) => {
    const [name, ic, tone] = SUBJECT[s.id];
    return `<li class="subject-row tone-${tone}"><span class="subject-icon big">${icon(ic, 26)}</span>
      <div class="subject-who"><h3><a href="#" data-go="subject.${c.id}-${s.id}">${name}</a></h3><p class="muted">${s.teacher}${s.teacher === ME ? ' (you)' : ''} · ${s.book || 'No textbook yet'}</p></div>
      <div class="subject-progress">${meter(doneOf(c, s), s.titles.length)}</div>
      <p class="subject-waiting">${waitingLine(questionsIn(c, s), draftsIn(c, s))}</p>
      <button class="btn" data-go="subject.${c.id}-${s.id}">Open ${icon('arrow', 16)}</button></li>`;
  };
  const classPage = id => {
    const c = classOf(id);
    return shell(`<div class="page class-page">${classHead(c)}${classTabs(c, 'class')}
      <section><div class="chapters-head"><h2>Subjects ${tag()}</h2><button type="button" class="primary" data-go="newsubject.${c.id}">${icon('plus', 18)} Add subject</button></div>
      <ul class="subject-rows">${c.subjects.map(s => subjectRow(c, s)).join('')}</ul></section></div>`, [['Classes', 'classes'], [nameOf(c)]]);
  };
  const STUDENT_NAMES = ['Aarav Kumar', 'Ananya Rao', 'Diya Sharma', 'Ishaan Reddy', 'Kabir Singh', 'Meera Nair', 'Rohan Das', 'Sana Khan'];
  const studentsPage = id => {
    const c = classOf(id);
    return shell(`<div class="page class-page">${classHead(c)}${classTabs(c, 'students')}
      <section class="card"><div class="chapters-head"><h2>Students</h2><div class="row"><button data-a="same">${icon('upload', 18)} Import CSV</button><button class="primary" data-go="newstudent.${c.id}">${icon('plus', 18)} Add students</button></div></div>
        <p class="notice">Add a student once, here. They see every subject of ${nameOf(c)}.</p>
        <div class="table-wrap"><table class="people-table"><thead><tr><th>Name</th><th>Email</th><th>Has the latest chapters</th><th>App opens on ${tag()}</th><th></th></tr></thead><tbody>${people().map((n, i) => `<tr><td>${esc(n)}</td><td>${mailOf(n)}</td><td>${i % 3 === 2 ? '<span class="chip warn">Not yet</span>' : '<span class="chip ok">Yes</span>'}</td><td>${voiceHome(n) ? '<span class="chip vh-chip">Voice home</span>' : '<span class="muted">Standard home</span>'}</td><td><button class="small" data-go="student.${c.id}-${i}" aria-label="Profile of ${esc(n)}">Profile</button></td></tr>`).join('')}</tbody></table></div>
        <p class="muted fine">${people().length} of ${c.students + T.added.length} shown</p></section>
      <section class="card share-card"><div class="share-text"><h2>Invite students</h2><p class="muted">They sign in to the learner app and see this class with all its subjects.</p><button class="btn" data-a="same">${icon('printer', 18)} Printable class card</button></div><figure class="qr-box"><figcaption>Scan to open the learner app</figcaption>${qr()}</figure></section></div>`,
      [['Classes', 'classes'], [nameOf(c), `class.${c.id}`], ['Students']]);
  };
  // The app home a teacher picks for one student. Kabir Singh is the student whose phone is beside this website.
  const PHONE = 'Kabir Singh';
  const people = () => [...STUDENT_NAMES, ...T.added];
  const mailOf = n => `${esc(n.split(' ')[0].toLowerCase())}@school.example`;
  const voiceHome = n => (n === PHONE ? !!shared.voiceHome : T.voice.includes(n));
  const homePicker = on => `<fieldset class="vh-pick is-new"><legend>When the app opens, show ${tag()}</legend>
    <label><input type="radio" name="home" value="standard" ${on ? '' : 'checked'}><span class="vh-phone" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span><b>Standard home</b><small>Classes, chapters and tasks to look through. The small voice bubble is there too.</small></span></label>
    <label><input type="radio" name="home" value="voice" ${on ? 'checked' : ''}><span class="vh-phone voice" aria-hidden="true"><u></u></span><span><b>Voice home</b><small>For a student who is blind or has low vision. After the fingerprint there is one big bubble. Everything is spoken, and a tap anywhere starts it.</small></span></label></fieldset>
    <p class="muted fine">${icon('lock', 16)} Only this student’s teachers and the school can see this choice. You can change it at any time.</p>`;
  const studentProfile = arg => {
    const [cid, i] = arg.split('-'), n = people()[+i] || PHONE, c = classOf(cid);
    return studentsPage(cid) + modal('md', esc(n), `${mailOf(n)} · ${nameOf(c)}`, homePicker(voiceHome(n)),
      `${n === PHONE ? `<button data-a="seePhone" data-v="${esc(n)}">Save and see the phone</button>` : ''}<button data-go="students.${cid}">Cancel</button><button class="primary" data-a="saveHome" data-v="${esc(n)}">Save</button>`, `students.${cid}`);
  };
  const newStudent = id => studentsPage(id) + modal('md', `Add a student to ${nameOf(classOf(id))}`, 'They sign in with this email and choose their own password the first time.',
    `<div class="stack"><div class="field"><label for="ns-name">Name</label><input id="ns-name" value="Farah Ali"></div><div class="field"><label for="ns-mail">Email</label><input id="ns-mail" value="farah@school.example"></div>${homePicker(false)}</div>`,
    `<button data-go="students.${id}">Cancel</button><button class="primary" data-a="addStudent" data-v="${id}">Add student</button>`, `students.${id}`);
  const newSubject = id => {
    const c = classOf(id);
    return classPage(c.id) + modal('md', `Add a subject to ${nameOf(c)}`, 'The students of this class will see it straight away.',
      `<div class="stack"><div class="field"><label>Subject</label><select><option>Social Science</option><option>Hindi</option><option>Computer Science</option><option>Another subject</option></select></div>
        <div class="field"><label>Teacher</label><select><option>${ME} (you)</option><option>M. Das</option></select></div>
        <div class="field"><label>Textbook</label><select><option>Type the chapter list myself</option><option>No textbook yet</option></select></div>
        <div class="field"><label>Chapter titles, one per line</label><textarea rows="4" placeholder="Locating Places on the Earth&#10;Oceans and Continents"></textarea></div></div>`,
      `<button data-go="class.${c.id}">Cancel</button><button class="primary" data-go="class.${c.id}">Add subject</button>`, `class.${c.id}`);
  };

  // ---------- one subject of a class: its chapters ----------
  const boardCard = (c, s, title, n, status, mine) => {
    const there = mine ? 'data-go="chapter.pages"' : 'data-a="other"';
    if (status === 'created' || status === 'sources_added') {
      return `<li class="board-card source-card"><p class="source-name is-pdf">${icon('pdf', 22)}<strong>${title}</strong></p><p class="fine muted">PDF</p><p class="source-foot"><span class="chip ok">${icon('tick', 14)} Processed</span><a href="#" ${there}>View</a></p><p><button class="danger-text small" data-a="same">${icon('trash', 16)} Delete</button></p></li>`;
    }
    const busy = status === 'drafting' || status === 'building';
    return `<li class="board-card"><a class="board-title" href="#" ${there}><strong>${title}</strong></a>
      <p class="row fine">${['approved', 'built', 'published'].includes(status) ? '' : chip(status)}${status === 'published' ? '<span class="chip">Version 1</span>' : ''}</p>
      ${busy ? `<p class="fine">Working: ${status === 'drafting' ? `Explaining each page (${Math.round(T.step / DONE * 100)}%)` : `Recording audio (${T.building}%)`}</p>` : ''}
      ${status === 'published' ? `<a class="fine" href="#" ${mine ? 'data-go="published"' : 'data-a="other"'}>See what learners see</a>${mine ? phones() : ''}` : ''}
      ${busy ? '' : `<p><button class="small" data-a="same">${icon('refresh', 16)} Restart</button></p><p><button class="danger-text small" data-a="same">${icon('trash', 16)} Delete</button></p>`}
      <p class="fine muted">${SUBJECT[s.id][0]} • Chapter ${n}</p>${s.book ? `<p class="fine">${s.book} textbook</p>` : ''}</li>`;
  };
  const board = (c, s) => {
    const mine = isMain(c, s) ? columnOf(T.status) : null;
    return `<div class="board">${STAGES.map(([id, label]) => {
      const list = id === 'published' ? s.titles.slice(0, s.done).map((t, i) => boardCard(c, s, t, i + 1, 'published')) : [];
      if (mine === id) list.push(boardCard(c, s, 'Exploring Magnets', 4, T.status, true));
      return `<section class="board-col ${list.length ? '' : 'is-empty'}"><h3>${label} <span class="count">${list.length}</span></h3>${list.length ? `<ul class="plain board-list">${list.join('')}</ul>` : '<p class="fine muted">None</p>'}</section>`;
    }).join('')}</div>`;
  };
  const chapterList = (c, s) => `<div class="card table-wrap"><table class="people-table"><thead><tr><th class="num">No.</th><th>Chapter</th><th>Status</th><th>Students who have it</th><th></th></tr></thead><tbody>${s.titles.map((title, i) => {
    const n = i + 1;
    const state = n <= s.done ? 'published' : isMain(c, s) && n === 4 && T.status !== 'none' ? T.status : c.id === '6b' && s.id === 'sci' && n === 4 && published() && T.both ? 'published' : null;
    const have = state === 'published' ? `${n === 4 && isMain(c, s) ? T.delivered || 21 : c.students - n} of ${c.students}` : '—';
    const action = state && isMain(c, s) && n === 4 ? '<button class="small primary" data-go="chapter.pages">Open</button>' : state ? '<button class="small" data-a="other">Open</button>' : `<button class="small ${n === doneOf(c, s) + 1 ? 'primary' : ''}" data-go="addchapter.${c.id}-${s.id}">${icon('plus', 16)} Add chapter</button>`;
    return `<tr><td class="num">${n}</td><td>${title}</td><td>${state ? chip(state) : '<span class="muted">Not added</span>'}</td><td>${have}</td><td class="num">${action}</td></tr>`;
  }).join('')}</tbody></table></div>`;
  const subjectPage = ref => {
    const { c, s } = subjectOf(ref);
    const [name, ic, tone] = SUBJECT[s.id];
    const here = `subject.${c.id}-${s.id}`;
    return shell(`<div class="page class-page">
      <nav class="subj-switch" aria-label="Subjects of ${nameOf(c)}">${c.subjects.map(x => `<a href="#" data-go="subject.${c.id}-${x.id}" class="tone-${SUBJECT[x.id][2]}" ${x.id === s.id ? 'aria-current="page"' : ''}>${icon(SUBJECT[x.id][1], 16)}${SUBJECT[x.id][0]}</a>`).join('')}</nav>
      <header class="page-head class-head tone-${tone}"><span class="class-head-icon">${icon(ic, 30)}</span><div><h1>${name}</h1><p class="row fine"><span class="chip">${nameOf(c)}</span><span class="chip">${s.teacher}${s.teacher === ME ? ' (you)' : ''}</span><span class="chip">English and Hindi</span>${s.book ? `<span class="chip">Textbook: ${s.book}</span>` : ''}</p></div></header>
      <ul class="nav-cards">${[['chat', questionsIn(c, s), 'Questions', 'Waiting for a reply', isMain(c, s)], ['trend', '', 'Insights', 'How the class is doing', isMain(c, s)], ['glossary', '', 'Words', 'Key words of this subject', false]].map(([i, n, t, d, live]) => `<li><a class="tile" href="#" ${live ? 'data-go="insights"' : 'data-a="same"'}><span class="tile-top"><span class="stat-icon">${icon(i, 22)}</span>${n === '' ? '' : `<span class="stat-n">${n}</span>`}</span><strong>${t}</strong><span class="muted">${d}</span></a></li>`).join('')}</ul>
      <section class="chapters-section"><div class="chapters-head"><h2>Chapters ${s.titles.length ? `<span class="chip">${doneOf(c, s)} of ${s.titles.length} published</span>` : ''}</h2>
          <div class="row">${s.titles.length ? `<div class="view-toggle seg" role="group" aria-label="Show chapters as"><button aria-pressed="${T.classView === 'book'}" data-a="view" data-v="book">List</button><button aria-pressed="${T.classView === 'board'}" data-a="view" data-v="board">Board</button></div>` : ''}
          <button type="button" class="primary" data-go="addchapter.${c.id}-${s.id}">${icon('plus', 18)} Add chapter</button></div></div>
        ${s.titles.length ? (T.classView === 'board' ? board(c, s) : chapterList(c, s)) : `<div class="card empty-subject"><span class="subject-icon big">${icon(ic, 26)}</span><h3>No chapters yet</h3><p class="muted">Add the textbook's chapter list so students see the whole book in order, or add one chapter at a time.</p><div class="row"><button data-a="same">${icon('plus', 16)} Add the textbook</button><button class="primary" data-go="addchapter.${c.id}-${s.id}">${icon('upload', 16)} Add a chapter</button></div></div>`}</section></div>`,
      [['Classes', 'classes'], [nameOf(c), `class.${c.id}`], [name, T.screen.startsWith('addchapter') ? here : undefined]]);
  };
  const addChapter = ref => {
    const { c, s } = subjectOf(ref);
    const next = doneOf(c, s), title = s.titles[next] || '';
    const here = `subject.${c.id}-${s.id}`;
    return subjectPage(ref) + modal('md', `Add a chapter to ${nameOf(c)} ${SUBJECT[s.id][0]}`, 'Choose the chapter, then add its textbook pages. The class and subject are already set.',
      `<div class="stack">${s.titles.length ? `<div class="field"><label>Chapter of ${s.book}</label><select>${s.titles.map((t, i) => `<option ${i === next ? 'selected' : ''}>${i + 1} · ${t}</option>`).join('')}<option>A chapter of my own</option></select></div>` : ''}
        <div class="field"><label>Chapter title</label><input value="${title}" placeholder="Chapter title"></div>
        <div class="drop-box">${icon('upload', 26)}<strong>Choose the chapter's PDF</strong><span class="muted">or drop it here</span></div>
        <fieldset class="field" style="border:0;padding:0"><legend><strong>Where does this text come from?</strong></legend>
          <label class="check"><input type="radio" name="lic" data-a="lic" data-v="0" ${T.restricted ? '' : 'checked'}> I wrote it, or I have the right to share it</label>
          <label class="check"><input type="radio" name="lic" data-a="lic" data-v="1" ${T.restricted ? 'checked' : ''}> NCERT or other restricted material</label></fieldset></div>`,
      `<button data-go="${here}">Cancel</button><button class="primary" data-a="${isMain(c, s) ? 'addChapter' : 'other'}">Add chapter</button>`, here);
  };

  // ---------- one chapter: the same seven steps and three panels ----------
  const STEP_NAMES = ['Sources', 'Draft', 'Review', 'Approve', 'Build', 'Preview', 'Publish'];
  const currentStep = () => ({ none: 0, created: 0, sources_added: 0, drafting: 1, in_review: 2, approved: 4, building: 4, built: 6, published: 7 })[T.status];
  const steps = () => {
    const cur = currentStep();
    return `<ol class="ch-steps">${STEP_NAMES.map((s, i) => `<li class="${i < cur ? 'done' : i === cur ? 'now' : ''}" ${i === cur ? 'aria-current="step"' : ''}><span class="ch-dot">${i < cur ? icon('tick', 18) : i === cur ? icon('play', 14) : i + 1}</span><span class="ch-step-text"><span>${s}</span>${i === cur ? `<small>${T.status === 'drafting' ? `${Math.min(100, Math.round(T.step / DONE * 100))}%` : 'Current Step'}</small>` : ''}</span></li>`).join('')}</ol>`;
  };
  const hasDraft = () => ['in_review', 'approved', 'building', 'built', 'published'].includes(T.status);
  const readOnly = () => T.status !== 'in_review';
  const hasFile = () => !['none', 'created'].includes(T.status);

  const sourcesPanel = () => `<aside class="panel panel-sources"><div class="panel-head"><h2 class="panel-title">Sources &amp; Structure</h2><button class="small ghost pane-hide" data-a="same">⟨</button></div>
    <section class="ch-card"><h3>Source File</h3><p class="muted">${hasFile() ? 'Source files uploaded: 1' : 'No source file yet.'}</p>
      ${hasFile() ? `<ul class="source-list"><li class="used">${icon('pdf', 20, 'is-pdf')}<span><strong>TestBook.pdf</strong><small>18 pages • 7.1 MB</small><span class="chip sel">Used for draft</span><button class="small" data-go="viewer.1">${icon('eye', 16)}View file</button></span></li></ul><button class="small ch-replace" ${['sources_added', 'in_review'].includes(T.status) ? 'data-a="same"' : 'disabled'}>${icon('upload', 16)} Replace Source</button>` : ''}${T.status === 'drafting' ? '<p class="muted">To start over from here, use Restart at the top of the page.</p>' : ''}</section>
    ${hasDraft() ? `<section class="ch-card is-new"><h3>Outline by page ${tag()}</h3><p class="muted">Choose a textbook page</p>
        <ul class="ch-outline">${PAGES.map(p => `<li><button aria-current="${T.page === p.n}" data-a="page" data-v="${p.n}"><span class="ch-outline-id">${p.book}</span><span class="ch-outline-words">${p.title}</span>${FLAGS.some(f => f.page === p.n && !T.resolved[f.id]) ? '<span class="chip warn">⚑</span>' : modeOf(p.n) === 'explain' ? '<span></span>' : `<span class="chip">${modeOf(p.n) === 'skip' ? 'Skip' : 'Short'}</span>`}</button></li>`).join('')}</ul></section>
      <section class="ch-card"><div class="ch-card-head"><div><h3>AI Flag Review</h3><p class="muted">${FLAGS.length} flags found • ${openFlags().length ? `${openFlags().length} open` : 'All resolved'}</p></div><span class="ch-shield ${openFlags().length ? 'open' : ''}">${icon(openFlags().length ? 'alert' : 'shield', 28)}</span></div>
        ${openFlags().length ? `<ol class="triage">${openFlags().map(f => `<li class="card"><p style="margin:0"><strong>Page ${60 + f.page}</strong> <span class="chip bad">${f.kind}</span></p><p style="margin:4px 0">${f.msg}</p><div class="row"><button class="small" data-a="page" data-v="${f.page}">Jump</button><button class="small" data-a="resolve" data-v="${f.id}" ${readOnly() ? 'disabled' : ''}>Resolve</button></div></li>`).join('')}</ol>` : '<p class="muted">Nothing to check. Nice work.</p>'}</section>` : ''}</aside>`;

  // The middle panel before a draft: components/Steps.tsx.
  const sourcesStep = () => `<div class="stack sources-step"><h2>Add your chapter</h2><p class="muted">Upload one PDF. If you have several scanned page images, combine them into one PDF first. You can also paste text or your own notes.</p>
    ${hasFile() ? `<div class="generate-banner">${icon('sparkle', 22)}<p>Your file is ready. Generate a draft from it, or add a different file first.<br><span class="is-new">${tag()} Every page is explained one by one. You choose Explain, Short or Skip for each when it is ready.</span></p><button class="primary" data-a="generate">${icon('sparkle', 18)}Generate draft</button></div>
      <div class="file-card">${icon('pdf', 26, 'is-pdf')}<span><strong>TestBook.pdf</strong><small>18 pages • 7.1 MB</small></span><button data-go="viewer.1">${icon('eye', 18)}View file</button></div>` : ''}
    <div class="dropzone">${icon('upload', 40)}<p class="drop-title">Drop your chapter PDF here, or browse</p><p class="hint">Largest file: 50 MB • PDF or text files</p><div class="row drop-actions"><button data-a="upload">${icon('pdf', 18)}Choose a PDF</button><button class="primary" data-a="upload">${icon('upload', 18)}Upload file</button></div></div></div>`;

  // The making screen (components/PipelineView.tsx) with one new stage.
  const STAGE_LIST = [['scan', 'Read pages'], ['sparkle', 'Explain each page', true], ['list', 'Number sentences'], ['translate', 'Translate'], ['check', 'Check numbers and terms'], ['sparkle', 'Build study tools']];
  const DONE = 30;
  const making = () => {
    const read = Math.min(18, T.step), explained = Math.max(0, Math.min(18, T.step - 4));
    const stage = T.step < 18 ? (T.step < 6 ? 0 : 1) : Math.min(5, 2 + Math.floor((T.step - 18) / 4));
    const done = T.step >= DONE;
    const page = done ? 18 : Math.max(1, Math.min(18, read));
    const figures = PAGES.slice(0, read).flatMap(p => p.full.filter(x => x.kind === 'figure' && x.img).map(x => x.img));
    return `<section class="pipe"><header class="pipe-head"><div><h2>${done ? 'Your draft is ready' : 'Building your draft'}</h2><p class="muted">${done ? 'Every step has finished. Open it to review and correct before students see it.' : 'This takes a few minutes. You can leave this page; the draft keeps building.'}</p></div>
      <div class="row">${done ? `<button class="primary" data-a="openDraft">Open the draft ${icon('arrow', 16)}</button>` : `<button class="small" data-a="same">${icon('pause', 16)} Pause animation</button>`}</div></header>
      <div class="pipe-stage"><ol class="pipe-flow">${STAGE_LIST.map(([ic, label, isNew], i) => `<li class="${done || i < stage ? 'done' : i === stage ? 'active' : 'todo'}${isNew ? ' is-new' : ''}"><span class="pipe-node">${icon(done || i < stage ? 'tick' : ic, 20)}</span><span>${label}${isNew ? ` ${tag()}` : ''}</span></li>`).join('')}</ol>
        <div class="pipe-progress"><div class="row"><span>${done ? 'Ready' : STAGE_LIST[stage][1]}</span><span>Page ${page} of 18 · ${Math.min(100, Math.round(T.step / DONE * 100))}%</span></div><div class="pipe-bar"><span style="width:${Math.min(100, T.step / DONE * 100)}%"></span></div></div>
        <div class="pipe-body"><figure class="pipe-viewer"><div class="pipe-sheet look-${done ? 'done' : 'extract'}" style="aspect-ratio:1071/1415"><img src="${bookImg(page)}" alt="Page ${page}" ${hideBroken}>${done ? '' : '<span class="pipe-scan"></span>'}</div><figcaption>Page ${page} of 18</figcaption></figure>
          <div class="pipe-side">${figures.length ? `<div class="pipe-card"><h3>Pictures found: ${figures.length}</h3><ul class="pipe-figures">${figures.slice(-8).map(f => `<li><img src="book/${f}.jpg" alt="" ${hideBroken}></li>`).join('')}</ul></div>` : ''}
            <div class="pipe-card"><h3>What is happening</h3><ul class="pipe-log"><li>Opened TestBook.pdf, 18 page(s)</li>${[explained - 2, explained - 1, explained].filter(n => n > 0).map(n => `<li class="is-new">Page ${n}: ${modeOf(n) === 'explain' ? 'explained' : 'shortened'}, ${PAGES[n - 1].full.filter(x => x.kind === 'figure').length} pictures</li>`).join('')}</ul></div></div></div>
        <ol class="pipe-strip">${PAGES.map(p => `<li class="${p.n <= read ? 'read' : ''}${p.n === page ? ' now' : ''}"><img src="${bookImg(p.n)}" alt="" ${hideBroken}><span>${p.n}</span>${p.n <= explained ? `<i class="pipe-mode is-${modeOf(p.n)}">${modeOf(p.n) === 'explain' ? 'E' : 'S'}</i>` : ''}</li>`).join('')}</ol></div></section>`;
  };

  // ---------- the new Pages tab ----------
  const listDetail = (noun, entries, at, action, detail) => `<div class="ld"><ul class="ld-list">${entries.map(([title, sub, mark, lead], i) => `<li><button aria-current="${i === at}" data-a="${action}" data-v="${i}">${lead || `<span class="ld-n">${i + 1}</span>`}<span class="ld-text"><span class="ld-title">${title}</span>${sub ? `<span class="ld-sub">${sub}</span>` : ''}</span>${mark || ''}</button></li>`).join('')}</ul>
    <div class="ld-detail"><div class="ld-pager"><span>${noun} ${at + 1} of ${entries.length}</span><span><button class="ld-step prev" data-a="${action}" data-v="${at - 1}" ${at === 0 ? 'disabled' : ''}>${icon('chevron', 18)}</button><button class="ld-step next" data-a="${action}" data-v="${at + 1}" ${at === entries.length - 1 ? 'disabled' : ''}>${icon('chevron', 18)}</button></span></div>${detail}</div></div>`;
  const field = (label, value, id, one) => (readOnly()
    ? `<div class="fx read"><span class="fx-label">${label}</span><p>${esc(value)}</p></div>`
    : `<div class="fx"><label class="fx-label" for="f-${id}">${label}</label>${one ? `<input id="f-${id}" data-edit="${id}" value="${esc(value)}">` : `<textarea id="f-${id}" data-edit="${id}" rows="${Math.min(6, Math.ceil(String(value).length / 42) + 1)}">${esc(value)}</textarea>`}</div>`);
  const partView = p => {
    if (p.kind === 'figure') return `<div class="pg-figure">${p.img ? `<img src="book/${p.img}.jpg" alt="" ${hideBroken}>` : ''}${field('Picture, explained', words(p), p.id)}</div>`;
    return field({ heading: 'Heading', activity: 'Try it', diagram: 'Drawing added to help' }[p.kind] || 'Explanation', words(p), p.id);
  };
  const pagesTab = () => {
    const [e, s, k] = counts();
    const p = PAGES[T.page - 1], mode = modeOf(p.n);
    const entries = PAGES.map(x => [`Page ${x.book}`, x.title, FLAGS.some(f => f.page === x.n && !T.resolved[f.id]) ? `<span class="ld-mark warn">${icon('alert', 14)}</span>` : modeOf(x.n) === 'explain' ? '' : `<span class="chip">${modeOf(x.n) === 'skip' ? 'Skip' : 'Short'}</span>`, `<img class="pg-mini" src="${bookImg(x.n)}" alt="" ${hideBroken}>`]);
    const flags = FLAGS.filter(f => f.page === p.n && !T.resolved[f.id]);
    const detail = `<article class="ld-card"><header class="ld-head"><h3>Page ${p.book} · ${p.title}</h3></header>
      <div class="pg-choose"><button class="pg-page" data-go="viewer.${p.n}" aria-label="Open page ${p.book}"><img src="${bookImg(p.n)}" alt="Page ${p.book} of the textbook" ${hideBroken}></button>
        <div><span class="fx-label">Students get</span><div class="seg" role="group">${[['explain', 'Explain'], ['summary', 'Short'], ['skip', 'Skip']].map(([v, l]) => `<button aria-pressed="${mode === v}" data-a="mode" data-v="${v}" ${readOnly() ? 'disabled' : ''}>${l}</button>`).join('')}</div>
        <p class="fx-hint">${mode === 'explain' ? 'The whole page, in simple words.' : mode === 'summary' ? (p.note || 'Only the main point.') : 'Nothing to study. Students can still open the original page.'}</p></div></div>
      ${flags.map(f => `<p class="notice">${f.msg} <button class="small" data-a="resolve" data-v="${f.id}">Looks right</button></p>`).join('')}
      ${data.shownOn(p).map(partView).join('')}</article>`;
    return `<div class="tb pg-tab"><div class="tb-bar"><p class="tb-summary">18 pages · ${e} explained · ${s} short · ${k} skipped ${tag()}</p><div class="tb-controls"><button class="small" data-go="viewer.${p.n}">${icon('eye', 16)} View page</button></div></div>
      ${listDetail('Page', entries, T.page - 1, 'pageIndex', detail)}</div>`;
  };

  // ---------- the existing tabs, with page numbers added ----------
  const textTab = () => {
    let last = 0;
    return `<div class="row" role="group"><button class="chip ${T.level === 'standard' ? 'sel' : ''}" data-a="level" data-v="standard" style="min-height:32px">Standard</button><button class="chip ${T.level === 'simple' ? 'sel' : ''}" data-a="level" data-v="simple" style="min-height:32px">Simple</button></div>
      <div class="row review-tools"><label style="font-weight:400">Show changes <select style="width:auto"><option>since the AI draft</option><option>off</option></select></label><label class="check"><input type="checkbox"> Only changed sentences</label><button data-a="same">Confidence lens</button></div>
      <p class="hint keys-hint">Keys: J next item, K previous, E edit, Esc leave the text box, V verified, F flag for a colleague.</p>
      <div>${data.content.paragraphs.map((p, i) => {
        const head = p.page !== last ? `<p class="pg-head is-new">Page ${p.page} ${tag()} <button class="small ghost" data-go="viewer.${p.page - 60}">${icon('eye', 16)} Original</button></p>` : '';
        last = p.page;
        return `${head}<section class="para"><div class="para-head"><strong>p${i + 1}</strong><select disabled><option>${{ heading: 'Heading', figure: 'Figure', activity: 'Text', diagram: 'Figure' }[p.kind] || 'Text'}</option></select></div>
          ${p.kind === 'figure' && p.img ? `<img class="pg-inline" src="book/${p.img}.jpg" alt="" ${hideBroken}>` : ''}
          <div class="pair"><textarea ${readOnly() ? 'readonly' : ''}>${esc(words(p, T.level))}</textarea><div class="row"><span class="chip ${readOnly() ? 'ok' : 'warn'}">${readOnly() ? '✓ Verified' : 'Needs review'}</span></div></div></section>`;
      }).join('')}</div>`;
  };
  const cardsTab = () => {
    const cards = data.study.flashcards, i = Math.min(T.card, cards.length - 1), c = cards[i];
    return `<div class="tb"><div class="tb-bar"><p class="tb-summary">${cards.length} flashcards <span class="is-new">from the whole chapter, pages 61–78 ${tag()}</span></p></div>
      ${listDetail('Card', cards.map(x => [x.front, x.back, `<span class="chip is-new">p. ${x.page}</span>`]), i, 'card',
        `<article class="ld-card"><button class="flip ${T.back ? 'back' : ''}" data-a="flip"><span class="flip-side">${T.back ? 'Back' : 'Front'}</span><span class="flip-text">${T.back ? c.back : c.front}</span><span class="flip-hint">${icon('refresh', 14)} Turn the card</span></button>
          ${field('Front', c.front, 'cf', true)}${field('Back', c.back, 'cb')}
          <div class="src-box"><div class="src-head"><span class="src-label">Cited paragraphs</span><button class="src-chip" data-go="viewer.${c.pdf}">Page ${c.page}</button></div></div></article>`)}</div>`;
  };
  const quizTab = () => {
    const list = data.study.quiz, i = Math.min(T.quiz, list.length - 1), q = list[i];
    return `<div class="tb"><div class="tb-bar"><p class="tb-summary">${list.length} questions <span class="is-new">from the whole chapter ${tag()}</span></p><div class="tb-controls"><div class="seg"><button aria-pressed="true">Edit</button><button aria-pressed="false" data-a="same">Try it as a student</button></div></div></div>
      ${listDetail('Question', list.map(x => [x.stem, `${x.options.length} options`, `<span class="chip is-new">p. ${x.page}</span>`]), i, 'quiz',
        `<article class="ld-card">${field('Question', q.stem, 'qs')}<fieldset class="quiz-options"><legend class="fx-label">Options: pick the correct one</legend>${q.options.map((o, k) => { const right = o.id === q.correctOptionId; return `<div class="quiz-option ${right ? 'correct' : ''}"><div class="quiz-option-head">${readOnly() ? '' : `<input type="radio" name="right" aria-label="Option ${'ABCD'[k]} is correct" data-a="correct" data-v="${o.id}" ${right ? 'checked' : ''}>`}<span class="quiz-letter">${'ABCD'[k]}</span>${readOnly() ? `<span class="quiz-text">${esc(o.text)}</span>` : `<input class="quiz-text" aria-label="Option ${'ABCD'[k]}" data-edit="qo${k}" value="${esc(o.text)}">`}${right ? `<span class="chip ok">${icon('check', 14)} Correct</span>` : ''}</div></div>`; }).join('')}</fieldset>
          ${field('Hint', q.hint, 'qh')}${field('Explanation', q.explanation, 'qe')}
          <div class="src-box"><div class="src-head"><span class="src-label">Cited paragraphs</span><button class="src-chip" data-go="viewer.${q.pdf}">Page ${q.page}</button></div></div></article>`)}</div>`;
  };
  const glossaryTab = () => {
    const terms = data.glossary.terms, i = Math.min(T.term, terms.length - 1), t = terms[i];
    return `<div class="tb"><div class="tb-bar"><p class="tb-summary">${terms.length} words</p></div>${listDetail('Word', terms.map(x => [x.localized, x.definition, `<span class="chip is-new">p. ${x.page}</span>`]), i, 'term',
      `<article class="ld-card"><header class="ld-head"><h3>${t.localized}</h3><span class="ld-actions"><button data-a="same">${icon('lock', 16)} Lock</button></span></header>${field('Meaning', t.definition, 'gd')}${field('Example', t.example, 'ge')}</article>`)}</div>`;
  };
  const mapTab = () => {
    const nodes = data.mindmap.nodes;
    return `<p class="tb-help">The mind map of the whole chapter, as today.</p><ul class="mm-tree">${nodes.map(n => `<li role="treeitem" aria-selected="${T.node === n.id}" data-a="node" data-v="${n.id}" style="padding-left:${8 + n.depth * 22}px"><span class="mm-bullet">${n.depth < 2 ? '▾' : '•'}</span> ${n.label}</li>`).join('')}</ul>`;
  };
  const summaryTab = () => `<article class="doc"><p class="doc-kicker">Study guide</p><h3>Summary of the whole chapter</h3><p class="doc-body">${plain(data.study.summary.text.standard || data.study.summary.text)}</p></article>
    <article class="doc"><h3>${data.extra.en.workedTitle}</h3><ol>${data.extra.en.worked.map(s => `<li>${s}</li>`).join('')}</ol></article>`;
  const qaTab = () => `<div class="tb"><div class="tb-bar"><p class="tb-summary">${data.qa.items.length} prepared answers</p></div>${data.qa.items.map(x => `<article class="doc"><h3>${x.questions[0]}</h3><p>${x.answer}</p></article>`).join('')}</div>`;
  const tablesTab = () => data.study.comparisonTables.map(t => `<article class="doc"><h3>${t.title}</h3><table><thead><tr>${t.columns.map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${t.rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></article>`).join('');
  const audioTab = () => `<p class="tb-help">What will be read aloud, as today. Audio is made when the pack is built.</p><ol>${data.content.paragraphs.flatMap(p => p.sentences).slice(0, 14).map(s => `<li>${plain(s.standard)}</li>`).join('')}</ol>`;

  // ---------- the audio lesson: Priya Menon and Ravi talk the chapter through (js/lesson.js) ----------
  // The teacher reads and hears every line, changes what is wrong, and approves it apart from the chapter.
  const LESSON = window.LESSON, WHO = LESSON.people, LEVELS = window.VOICE_LEVELS || {};
  const KINDS = { example: ['Real-life example', ''], wrong_idea: ['Wrong idea, on purpose', 'warn'], question: ['Question', 'sel'], picture: ['Describes a picture', ''], recap: ['Recap', ''] };
  const LESSON_STEPS = [['list', 'Plan the topics'], ['chat', 'Write the conversation'], ['shield', 'Check it against the chapter']];
  const linesIn = p => [...p.lines, ...p.again], live = p => linesIn(p).filter(l => !l.gone);
  const findLine = id => LESSON.parts.flatMap(linesIn).find(l => l.id === id);
  const seconds = l => (l.edited ? l.text.length / 14 : (LEVELS['lesson/' + l.id] || '').length / 20) + (l.pause || 0);
  const clock = s => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
  const toCheck = p => live(p).filter(l => l.flag && !T.lok[l.id]).length + (p.missing && !T.lok[p.id] ? 1 : 0);
  const allToCheck = () => LESSON.parts.reduce((n, p) => n + toCheck(p), 0);
  const pagesOf = l => [...new Set(l.from.map(id => (data.content.all.find(p => p.id === id) || {}).page).filter(Boolean))];
  const lessonLocked = () => T.lesson === 'approved';
  const lineView = l => {
    const w = WHO[l.who], k = KINDS[l.kind], off = lessonLocked() ? 'disabled' : '';
    if (l.gone) return `<li class="ls-gone"><span>Line removed.</span><button class="small" data-a="lineBack" data-v="${l.id}">Undo</button></li>`;
    const state = l.edited ? `<span class="chip ${l.recorded ? 'ok' : 'warn'} ls-state">${l.recorded ? '✓ Recorded again' : 'Changed'}</span>` : '';
    return `<li class="ls-line is-${l.who}" data-row="${l.id}" style="--who:${w.colour}"><span class="ls-face">${w.art}</span><div class="ls-body">
      <div class="ls-meta">${l.fresh && !off ? `<select data-who="${l.id}" aria-label="Who says it">${Object.entries(WHO).map(([v, x]) => `<option value="${v}" ${v === l.who ? 'selected' : ''}>${x.name}</option>`).join('')}</select>` : `<b>${w.name}</b>`}${k ? `<span class="chip ${k[1]}">${k[0]}</span>` : ''}${pagesOf(l).map(n => `<button class="src-chip" data-go="viewer.${n - 60}" aria-label="Open page ${n} of the textbook">Page ${n}</button>`).join('')}${state}</div>
      <textarea data-line="${l.id}" aria-label="What ${w.name} says" ${off ? 'readonly' : ''}>${esc(l.text)}</textarea>
      ${l.pause ? `<label class="ls-pause">Then wait <select data-pause="${l.id}" ${off}>${[3, 4, 6, 8, 10].map(n => `<option ${n === l.pause ? 'selected' : ''}>${n}</option>`).join('')}</select> seconds, so the student can answer</label>` : ''}
      ${l.flag && !T.lok[l.id] ? `<p class="notice"><span>${l.flag} Is it a good example?</span><button class="small" data-a="lineOk" data-v="${l.id}">Looks right</button></p>` : ''}</div>
      <div class="ls-tools"><button class="icon-btn" data-a="hear" data-v="${l.id}" aria-label="Hear this line">${icon('play', 18)}</button>${off ? '' : `<button class="icon-btn" data-a="record" data-v="${l.id}" aria-label="Record this line again" title="Record again">${icon('refresh', 18)}</button><button class="icon-btn" data-a="lineBelow" data-v="${l.id}" aria-label="Add a line below" title="Add a line below">${icon('plus', 18)}</button><button class="icon-btn" data-a="lineGone" data-v="${l.id}" aria-label="Remove this line" title="Remove">${icon('trash', 18)}</button>`}</div></li>`;
  };
  const lessonStart = () => `<div class="ls-empty is-new"><div class="ls-pair">${['priya', 'ravi'].map(k => `<span class="ls-face">${WHO[k].art}</span>`).join('')}</div><h3>Turn this chapter into a conversation ${tag()}</h3>
    <p>Priya Menon explains one topic at a time. Ravi asks what a student would ask, and sometimes gets it wrong, so it can be cleared up. Students listen to it on the phone, without the internet.</p>
    <ol class="ls-steps"><li><b>The AI writes it</b><span>Only from this chapter. Each line shows its page.</span></li><li><b>You check it</b><span>Read it, hear it, change it.</span></li><li><b>It is recorded</b><span>It goes out with the chapter when you publish.</span></li></ol>
    <button class="primary" data-a="makeLesson">${icon('sparkle', 18)} Make the audio lesson</button>
    <p class="muted fine">You can publish the chapter without it. Students then hear the chapter read out, sentence by sentence.</p></div>`;
  const lessonMaking = () => {
    const at = Math.min(2, Math.floor(T.lstep / 6)), topic = Math.min(LESSON.parts.length, Math.max(1, Math.ceil((T.lstep - 5) / 6 * LESSON.parts.length)));
    return `<div class="ls-empty is-new" aria-live="polite"><div class="ls-pair busy">${['priya', 'ravi'].map(k => `<span class="ls-face">${WHO[k].art}</span>`).join('')}</div><h3>Writing the lesson</h3><p>${['Choosing the topics, and what students often get wrong.', `Part ${topic} of ${LESSON.parts.length}: ${LESSON.parts[topic - 1].title}`, 'Comparing every line with the chapter.'][at]}</p>
      <div class="progress"><span style="width:${T.lstep / 18 * 100}%"></span></div><ul class="ls-stages">${LESSON_STEPS.map(([ic, l], i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}">${icon(i < at ? 'tick' : ic, 18)} ${l}</li>`).join('')}</ul><p class="muted fine">You can leave this page. It carries on.</p></div>`;
  };
  const lessonPhoneButton = () => (embedded ? '<button class="small" data-a="lessonPhone">Mockup only: hear it on a student’s phone</button>' : '');
  const lessonTab = () => {
    if (T.lesson === 'none') return lessonStart();
    if (T.lesson === 'making') return lessonMaking();
    const i = T.lpart, p = LESSON.parts[i], n = allToCheck(), every = LESSON.parts.flatMap(x => x.lines).filter(l => !l.gone), stale = LESSON.parts.flatMap(live).filter(l => l.edited && !l.recorded).length;
    const entries = LESSON.parts.map((x, k) => [x.title, `${live(x).length} lines · ${clock(x.lines.filter(l => !l.gone).reduce((s, l) => s + seconds(l), 0))}`, toCheck(x) ? `<span class="chip warn" title="To check">${toCheck(x)}</span>` : `<span class="ld-mark ok" title="Nothing to check">${icon('tick', 14)}</span>`, `<span class="ld-n">${k === 0 ? '★' : k === LESSON.parts.length - 1 ? '?' : k}</span>`]);
    const right = p.missing && !T.lok[p.id] ? `<p class="notice"><span>${p.missing.text}</span><button class="small" data-a="addMissing" data-v="${p.id}">Add it</button><button class="small" data-a="lineOk" data-v="${p.id}">Leave it out</button></p>` : '';
    return `<div class="tb ls"><div class="tb-bar"><p class="tb-summary">About ${Math.round(every.reduce((s, l) => s + seconds(l), 0) / 60)} minutes · ${LESSON.parts.length} parts ${tag()}</p><div class="tb-controls">${lessonLocked() ? `<span class="chip ok">✓ Lesson approved</span><button class="small" data-a="lessonAgain">${icon('pen', 16)} Change it</button>` : `<button class="primary small" data-a="approveLesson" ${n ? 'disabled' : ''}>${icon('check', 16)} Approve lesson</button>`}</div></div>
      ${lessonLocked() ? `<p class="notice ok"><span>Approved by Priya Menon. It goes out with the chapter when you publish.</span>${lessonPhoneButton()}</p>` : `<ul class="ls-checks"><li title="Every fact has a page. Numbers and names match. Every wrong idea is put right.">${icon('tick', 14)} Matches the chapter</li>${n ? `<li class="warn">${icon('alert', 14)} ${n} for you to check</li>` : ''}${stale ? `<li class="warn">${icon('refresh', 14)} ${stale} changed, recorded when you approve</li>` : ''}</ul>`}
      ${listDetail('Part', entries, i, 'lessonPart', `<article class="ld-card"><header class="ld-head"><h3>${p.title}</h3><span class="ld-actions"><button data-a="hearPart" data-v="${p.id}">${icon('play', 16)} <span>Hear this part</span></button></span></header>
        ${right}<ol class="ls-lines">${p.lines.map(lineView).join('')}</ol>
        ${p.again.length ? `<div class="ls-again"><h4>If the student says “I did not understand”</h4><p class="muted fine">A simpler way to say it. Students hear this only when they ask.</p><ol class="ls-lines">${p.again.map(lineView).join('')}</ol></div>` : ''}</article>`)}${embedded && !lessonLocked() ? `<p class="mock-only">${lessonPhoneButton()}</p>` : ''}</div>`;
  };
  // Hearing a line. A changed line has no recording in this mockup, so a voice on this computer reads it.
  const sound = new Audio();
  let queue = [], turn = 0, hold;
  const mark = () => {
    root.querySelectorAll('.ls-line').forEach(el => { const on = queue[turn] === el.dataset.row; el.classList.toggle('on', on); const b = el.querySelector('[data-a="hear"]'); b.innerHTML = icon(on ? 'pause' : 'play', 18); b.setAttribute('aria-label', on ? 'Stop' : 'Hear this line'); });
    const b = root.querySelector('[data-a="hearPart"]'); if (b) b.innerHTML = queue.length > 1 ? `${icon('pause', 16)} <span>Stop</span>` : `${icon('play', 16)} <span>Hear this part</span>`;
  };
  const quiet = () => { queue = []; turn = 0; clearTimeout(hold); sound.pause(); if (window.speechSynthesis) speechSynthesis.cancel(); mark(); };
  const play = ids => { quiet(); queue = ids; playTurn(); };
  const playTurn = () => {
    const l = findLine(queue[turn]);
    if (!l) return quiet();
    mark();
    const row = root.querySelector(`[data-row="${l.id}"]`); if (queue.length > 1 && row) row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const mine = queue, next = () => { if (queue !== mine) return; hold = setTimeout(() => { turn++; playTurn(); }, queue.length > 1 ? (l.pause || 0) * 1000 : 0); };
    if (!l.edited) { sound.src = `audio/lesson/${l.id}.en.opus`; sound.onended = next; sound.play().catch(() => {}); return; }
    const v = window.speechSynthesis && speechSynthesis.getVoices().find(x => x.localService && x.name.includes(l.who === 'ravi' ? 'Ravi' : 'Heera'));
    if (!v) { toast('This computer has no voice for a changed line'); hold = setTimeout(next, 900); return; }
    const u = new SpeechSynthesisUtterance(l.text); u.voice = v; u.lang = v.lang; u.onend = next; speechSynthesis.speak(u);
  };
  let newLines = 0;
  const putLine = (list, at, l) => { list.splice(at, 0, l); quiet(); render(); };

  // Preview as student (components/Preview.tsx): the lesson now follows the textbook's pages.
  const lesson = () => PAGES.map(p => {
    const parts = data.shownOn(p);
    return `<div class="pg-preview is-new"><span>Page ${p.book} of 78</span><button class="small" data-go="viewer.${p.n}">${icon('eye', 14)} Original</button></div>
      ${modeOf(p.n) === 'skip' ? '<p class="hint">Nothing to study on this page.</p>' : parts.map(x => (x.kind === 'heading' ? `<h3>${words(x, T.level)}</h3>` : x.kind === 'figure' && x.img ? `<figure><img src="book/${x.img}.jpg" alt="" ${hideBroken}><p>${words(x, T.level)}</p></figure>` : `<p>${words(x, T.level)}</p>`)).join('')}`;
  }).join('');
  const previewTab = () => `<div class="pv"><div class="pv-controls"><div class="seg"><button aria-pressed="true">Reader</button><button aria-pressed="false" data-a="same">Screen-reader mode</button><button aria-pressed="false" data-a="same">Low-bandwidth mode</button></div>
      <div class="seg"><button aria-pressed="${T.level === 'standard'}" data-a="level" data-v="standard">Standard</button><button aria-pressed="${T.level === 'simple'}" data-a="level" data-v="simple">Simple</button></div></div>
    <p class="pv-note">A close preview of the content. The student app has its own layout and controls.</p>
    <div class="pv-frame phone"><div class="pv-nav">${['Lesson', 'Study guide', 'Glossary', 'Quiz', 'Flashcards', 'Questions'].map((l, i) => `<button aria-pressed="${i === 0}" data-a="same">${l}</button>`).join('')}</div><div class="pv-screen"><div class="reader"><h3>Exploring Magnets</h3>${lesson()}</div></div></div></div>`;

  const TABS = [['pages', 'Pages'], ['text', 'Chapter Text'], ['glossary', 'Glossary'], ['mindmap', 'Mind map'], ['summary', 'Study guide'], ['quiz', 'Quiz'], ['flashcards', 'Flashcards'], ['qa', 'Q&amp;A'], ['tables', 'Tables'], ['audio', 'Audio'], ['lesson', 'Audio lesson'], ['preview', 'Preview as Student']];
  const BODY = { pages: pagesTab, text: textTab, glossary: glossaryTab, mindmap: mapTab, summary: summaryTab, quiz: quizTab, flashcards: cardsTab, qa: qaTab, tables: tablesTab, audio: audioTab, lesson: lessonTab, preview: previewTab };

  const reviewPanel = tab => {
    const inStep = !hasDraft() && T.status !== 'drafting';
    const centre = T.status === 'drafting' ? making() : inStep ? sourcesStep() : BODY[tab]();
    return `<section class="panel panel-review"><header class="ch-review-head"><h2 class="panel-title">Review &amp; Editor</h2>
      ${hasDraft() ? `<div class="ch-state"><div class="ch-save"><span class="chip ok ch-saved">✓ All changes saved</span>${readOnly() ? `<span class="chip ok">${CHIP[T.status][0]} • Read-only</span>` : '<span class="muted">You are editing this chapter.</span>'}</div>${readOnly() ? `<button class="ch-edit-again" data-a="editAgain">${icon('pen', 18)} Edit and publish a new version</button>` : ''}</div>
        <nav class="ch-tabs">${TABS.map(([id, l]) => `<button aria-pressed="${tab === id}" data-go="chapter.${id}" class="${['pages', 'lesson'].includes(id) ? 'is-new' : ''}">${l}</button>`).join('')}</nav>` : ''}</header>
      <div class="ch-review-body" data-keep="body-${tab}">${centre}</div></section>`;
  };

  const action = () => {
    const open = openFlags().length;
    if (T.status === 'in_review') return `<div class="stack"><div><p class="muted">Approving marks every checked sentence as verified. Learners only ever see approved text.</p>${open ? `<p class="notice">Fix or resolve ${open} item(s) first.</p>` : ''}<p>You approve as Priya Menon.</p><button class="primary ch-main" data-a="approve" ${open ? 'disabled' : ''}>${icon('check', 18)} Approve</button></div></div>`;
    if (T.status === 'approved') return `<div class="stack"><div><h3>Approved by Priya Menon</h3><p class="muted">Building adds audio and search data and packs the chapter. Nothing is shared yet.</p><p class="is-new">${tag()} The pack also holds the 18 page pictures, so students can open them offline.</p><button class="primary ch-main" data-a="build">${icon('tools', 18)} Build Pack</button></div></div>`;
    if (T.status === 'building') return `<div class="stack"><h2>Building the pack</h2><div class="progress"><span style="width:${T.building}%"></span></div><p>${T.building < 60 ? 'Recording audio' : 'Packing the page pictures'} · ${T.building}%</p></div>`;
    if (T.status === 'built') return `<div class="stack"><div><h3>The pack is built</h3><p class="muted">Publishing makes this version available to every learner in the class.</p>
      <div class="field"><label>What changed? (shown to learners)</label><textarea data-note>${esc(T.note)}</textarea></div>
      <div class="is-new pg-publish"><span class="fx-label">Publish to ${tag()}</span><label class="check"><input type="checkbox" checked disabled> Class 6 – A Science · 32 students</label><label class="check"><input type="checkbox" data-a="both" ${T.both ? 'checked' : ''}> Also Class 6 – B Science · 30 students</label><label class="check"><input type="checkbox" data-a="notify" ${T.notify ? 'checked' : ''}> Tell students with a notification</label></div>
      <button class="primary ch-main" data-a="publish">${icon('upload', 18)} Publish${T.both ? ' to 62 students' : ''}</button></div></div>`;
    if (T.status === 'published') return `<div class="stack"><div><h3>✓ Published</h3><p>Version 1 is live for this class.</p><div class="is-new"><div class="progress"><span style="width:${T.delivered / 32 * 100}%"></span></div><p><b>${T.delivered} of 32</b> students have it ${tag()}</p></div><button data-a="editAgain">Edit and publish a new version</button>${embedded ? '<p class="mock-only"><button data-a="student">Mockup only: see it on a student’s phone</button></p>' : ''}</div></div>`;
    return '<p class="muted">Approving marks every checked sentence as verified. Learners only ever see approved text.</p>';
  };
  const outputsPanel = tab => {
    const after = list => list.includes(T.status);
    const list = [[hasFile(), 'Source added'], [hasDraft(), 'Draft generated'], [hasDraft() && !openFlags().length, `Blocking flags resolved${hasDraft() ? ` (${openFlags().length} left)` : ''}`], [hasDraft(), 'Mind map has no errors'], [after(['approved', 'building', 'built', 'published']), 'Approved by a teacher'], [after(['built', 'published']), 'Pack built'], [published(), 'Published to the class']];
    const done = list.filter(x => x[0]).length, pct = Math.round(done / list.length * 100);
    const title = T.status === 'in_review' ? 'Review &amp; Approve' : ['approved', 'building'].includes(T.status) ? 'Build package' : T.status === 'built' ? 'Publish' : published() ? 'Published' : 'Workflow';
    return `<aside class="panel panel-outputs"><div class="panel-head"><h2 class="panel-title">${title}</h2><button class="small ghost pane-hide" data-a="same">⟩</button></div>
      <section class="ch-card ch-action">${action()}</section>
      <section class="ch-card ch-checklist"><div class="ch-card-head"><h3>Publish checklist</h3><span class="muted">${done} of ${list.length} completed</span></div><div class="ch-check-body"><ul>${list.map(([ok, l]) => `<li class="${ok ? 'ok' : 'todo'}"><span class="mark">${ok ? icon('tick', 11) : ''}</span><span>${l}</span></li>`).join('')}</ul><div class="ch-ring" style="background:conic-gradient(var(--primary) ${pct}%, var(--border) 0)"><span>${pct}%</span></div></div></section>
      ${hasDraft() ? `<section class="ch-card"><h3>Output State</h3><ul class="ch-outputs">${[['pages', 'Pages', true], ['text', 'Chapter text'], ['glossary', 'Glossary'], ['mindmap', 'Mind map'], ['quiz', 'Quiz'], ['flashcards', 'Flashcards'], ['lesson', 'Audio lesson', true], ['preview', 'Preview']].map(([id, l, isNew]) => `<li class="${isNew ? 'is-new' : ''}"><button aria-pressed="${tab === id}" data-go="chapter.${id}">${l}${id === 'preview' ? '' : id === 'lesson' ? `<span class="chip ${{ none: '', making: 'sel', review: 'warn', approved: 'ok' }[T.lesson]}">${{ none: 'Not made', making: 'Writing', review: 'Needs review', approved: 'Approved' }[T.lesson]}</span>` : `<span class="chip ${openFlags().length && id === 'pages' ? 'warn' : 'ok'}">${openFlags().length && id === 'pages' ? 'Needs review' : 'Generated'}</span>`}</button></li>`).join('')}</ul></section>` : ''}</aside>`;
  };

  const chapter = tab => {
    if (!BODY[tab]) tab = 'pages';
    return shell(`<div class="page chapter-page">
      <header class="ch-head"><div><h1>Exploring Magnets</h1><p>Class 6 – A · Science <span class="is-new">• Curiosity, chapter 4</span></p></div><div class="ch-actions">${T.status === 'drafting' ? '<span class="chip sel">Drafting: AI pipeline running</span>' : chip(T.status === 'none' ? 'created' : T.status)}${hasDraft() ? `<div class="ch-restart"><button data-a="same">${icon('refresh', 16)} Restart</button><small>Teachers only</small></div>` : ''}</div></header>
      ${steps()}
      <div class="ws" data-active="review" data-wide="true" style="grid-template-columns:minmax(0,22fr) 12px minmax(0,52fr) 12px minmax(0,26fr)">${sourcesPanel()}<div class="splitter"><span class="splitter-grip"></span></div>${reviewPanel(tab)}<div class="splitter"><span class="splitter-grip"></span></div>${outputsPanel(tab)}</div></div>`,
      [['Classes', 'classes'], ['Class 6 – A', 'class.6a'], ['Science', 'subject.6a-sci'], ['Exploring Magnets']]);
  };

  // The uploaded file (components/SourceViewer.tsx), unchanged.
  const viewer = n => {
    const page = Math.min(18, Math.max(1, n || 1));
    return chapter(T.from.split('.')[1]) + modal('xl', 'TestBook.pdf', '18 pages • Left and right arrows turn the page; plus and minus zoom',
      `<div class="sv"><div class="sv-bar"><button class="small" data-go="viewer.${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹</button><label class="sv-page"><input value="${page}" readonly><span>of 18</span></label><button class="small" data-go="viewer.${page + 1}" ${page >= 18 ? 'disabled' : ''}>›</button><span class="sv-gap"></span><button class="small" data-a="zoom" data-v="-25">−</button><button class="small sv-zoom" data-a="zoom" data-v="0">${T.zoom}%</button><button class="small" data-a="zoom" data-v="25">+</button></div>
        <div class="sv-body"><nav class="sv-thumbs" data-keep="thumbs">${PAGES.map(p => `<button class="${p.n === page ? 'on' : ''}" data-go="viewer.${p.n}"><img src="${bookImg(p.n)}" alt="" width="90" ${hideBroken}><span>${p.n}</span></button>`).join('')}</nav>
          <div class="sv-main"><img src="${bookImg(page)}" alt="Page ${page} of TestBook.pdf" style="width:${T.zoom}%" ${hideBroken}></div></div></div>`, '', T.from);
  };

  const publishedPage = () => shell(`<div class="page"><header class="page-head"><div><h1>What learners see now: Exploring Magnets</h1><p class="row"><span class="chip ok">Version 1</span> Learners have version 1.</p></div><div class="row"><button data-a="same">${icon('printer', 18)} Print handout</button><button data-go="chapter.pages">${icon('pen', 18)} Open the current draft</button></div></header>
    <section class="card">${previewTab()}</section></div>`, [['Classes', 'classes'], ['Class 6 – A', 'class.6a'], ['Science', 'subject.6a-sci'], ['What learners see now']]);

  // ---------- class insights: the questions tab, with a new chat view ----------
  const allQuestions = () => [
    ...shared.threads.map(t => ({ id: t.id, mine: true, ch: t.ch, page: t.page, q: t.q, at: t.at, reply: t.reply || '', shared: t.shared })),
    ...T.others.filter(q => q.ch !== 'magnets' || published() || shared.pub !== 'none')
  ];
  const chapterName = ch => (ch === 'magnets' ? 'Exploring Magnets' : 'Food from sunlight');
  const where = q => `${chapterName(q.ch)}${q.page ? ` · page ${60 + q.page}` : ''}`;
  const replyTools = q => `<textarea data-reply="${q.id}" aria-label="Your reply" placeholder="Your reply">${esc(T.draft)}</textarea>
    <div class="row"><button class="small" data-a="suggest" data-v="${q.id}">Draft a reply with AI</button><button class="primary small" data-a="send" data-v="${q.id}">Send reply</button></div>`;
  const questions = () => {
    const list = allQuestions().sort((a, b) => Number(!!a.reply) - Number(!!b.reply));
    if (T.chatView === 'list') {
      return list.map(q => `<section class="ins-group"><h3>${where(q)}</h3><ul class="plain"><li class="card"><p><strong>${esc(q.q)}</strong></p><p class="row fine"><span class="chip ${q.reply ? 'ok' : 'warn'}">${q.reply ? 'Replied' : 'Waiting for a reply'}</span><span class="muted">${q.at}</span></p>${q.reply ? `<p class="muted">Your reply: ${esc(q.reply)}</p>` : ''}${q.reply ? '' : T.chat === q.id ? replyTools(q) : `<button class="small" data-a="openChat" data-v="${q.id}">Reply</button>`}</li></ul></section>`).join('');
    }
    const q = list.find(x => x.id === T.chat) || list[0];
    if (!q) return '<p class="muted">No questions yet.</p>';
    return `<div class="tc-chat"><ul class="ld-list" data-keep="qlist">${list.map(x => `<li><button aria-current="${x.id === q.id}" data-a="openChat" data-v="${x.id}"><span class="ld-text"><span class="ld-title">${esc(x.q)}</span><span class="ld-sub">${where(x)}</span></span><span class="chip ${x.reply ? 'ok' : 'warn'}">${x.reply ? 'Replied' : 'New'}</span></button></li>`).join('')}</ul>
      <div class="tc-room"><header><b>Student · no name</b><small>${where(q)}</small>${q.page ? `<button class="small" data-go="viewer.${q.page}">${icon('eye', 16)} Original page</button>` : ''}</header>
        <div class="tc-msgs"><p class="tc-msg in">${esc(q.q)}<small>${q.at}</small></p>${q.reply ? `<p class="tc-msg out">${esc(q.reply)}<small>Sent ✓</small></p><p class="tc-after"><button class="small" data-a="addQa" data-v="${q.id}" ${q.shared ? 'disabled' : ''}>${q.shared ? 'Added to the chapter for everyone ✓' : 'Add to Q&amp;A for everyone'}</button></p>` : ''}</div>
        ${q.reply ? '' : `<div class="tc-compose">${replyTools(q)}</div>`}</div></div>`;
  };
  const insights = () => shell(`<div class="page ins-page">
    <header class="ins-head"><div><h1>Class insights</h1><p>Class 6 – A Science · Based on learners who share progress</p></div><div class="ins-tools"><span class="ins-period">${icon('calendar', 18)}<select><option>Last 14 days</option></select></span><button data-a="same">${icon('download', 18)}Export report</button><button data-a="same">${icon('settings', 18)}Settings</button>${waiting() ? `<button data-a="same">${icon('bell', 18)}${waiting()} active alerts</button>` : ''}</div></header>
    <div class="ins-floor">${icon('lock', 18)}<p><strong>Student privacy protected</strong> · Groups smaller than 5 learners are never shown, so no child can be picked out.</p></div>
    <ul class="ins-stats">${[[27, 'Active learners', 'In the last 14 days'], [waiting(), 'Questions waiting', `${allQuestions().length} sent to you · ${allQuestions().length - waiting()} answered`, waiting() > 0], [1, 'Confusing sentences', 'In 1 chapter'], [0, 'Groups needing help', 'No group is stuck right now']].map(([n, l, s, alert]) => `<li><p class="ins-stat-title"><b>${n}</b> ${l}</p>${alert ? `<span class="ins-badge red">${icon('alert', 15)}Alert</span>` : '<span></span>'}<p class="ins-stat-sub">${s}</p></li>`).join('')}</ul>
    <div role="tablist" class="tabs">${['Who needs help', 'What is confusing', 'What did they ask', 'Quiz difficulty', 'Student progress'].map((l, i) => `<button role="tab" aria-selected="${i === 2}" data-a="same">${l}${i === 2 && waiting() ? `<span class="chip small-chip">${waiting()}</span>` : ''}</button>`).join('')}</div>
    <section class="ins-panel"><div class="ins-panel-head"><div><h2>Questions from learners</h2><p>${waiting()} waiting for a reply.</p></div>
      <div class="seg is-new"><button aria-pressed="${T.chatView === 'list'}" data-a="chatView" data-v="list">List</button><button aria-pressed="${T.chatView === 'chat'}" data-a="chatView" data-v="chat">Chat ${tag()}</button></div></div>
      ${questions()}</section></div>`, [['Classes', 'classes'], ['Class 6 – A', 'class.6a'], ['Science', 'subject.6a-sci'], ['Class insights']]);

  // ---------- render and routing ----------
  const root = document.getElementById('root');
  const kept = {};
  let timer;
  const render = () => {
    root.querySelectorAll('[data-keep]').forEach(el => { kept[el.dataset.keep] = el.scrollTop; });
    const [name, arg] = T.screen.split('.');
    const view = { dashboard, classes, newclass: newClass, class: () => classPage(arg), students: () => studentsPage(arg), student: () => studentProfile(arg), newstudent: () => newStudent(arg), newsubject: () => newSubject(arg), subject: () => subjectPage(arg), addchapter: () => addChapter(arg), chapter: () => chapter(arg), viewer: () => viewer(+arg), published: publishedPage, insights };
    root.innerHTML = (view[name] || dashboard)();
    root.querySelectorAll('[data-keep]').forEach(el => { el.scrollTop = kept[el.dataset.keep] || 0; });
    mark();
    // The page or card being looked at stays in view inside its own list.
    root.querySelectorAll('.ld-list [aria-current="true"], .sv-thumbs .on').forEach(current => {
      const list = current.closest('.ld-list, .sv-thumbs'), box = list.getBoundingClientRect(), at = current.getBoundingClientRect();
      list.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
      list.scrollTop += at.top - box.top - (box.height - at.height) / 3;
    });
  };
  const go = screen => {
    if (screen.startsWith('viewer') && !T.screen.startsWith('viewer')) T.from = T.screen.startsWith('chapter') ? T.screen : 'chapter.pages';
    quiet();
    T.screen = screen;
    if (embedded) post({ type: 'route', screen });
    else if (location.hash.slice(1) !== screen) history.pushState(null, '', '#' + screen);
    render();
    animate();
  };

  // Drafting, building and delivery move on their own, like the real jobs.
  const animate = () => {
    clearInterval(timer);
    timer = setInterval(() => {
      if (T.lesson === 'making') { if (++T.lstep >= 18) { T.lesson = 'review'; T.lpart = 0; } if (T.screen !== 'chapter.lesson') return; }
      else if (T.status === 'drafting' && T.step < DONE) T.step++;
      else if (T.status === 'building') { T.building += 10; if (T.building >= 100) T.status = 'built'; }
      else if (published() && T.delivered < 21) T.delivered += 3;
      else { clearInterval(timer); return; }
      render();
    }, 450);
  };

  const toast = text => {
    document.querySelectorAll('.toasts').forEach(t => t.remove());
    const el = document.createElement('div');
    el.className = 'toasts';
    el.innerHTML = `<div class="toast toast-ok"><span class="toast-icon">✓</span><span class="toast-text">${text}</span></div>`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  };

  // what the teacher approved is what the student reads
  const edits = () => ({ parts: data.content.all.map(p => [p.id, p.sentences]), items: originals.map(([o]) => o) });

  const acts = {
    same: () => toast('Unchanged from today’s app, so not drawn here'),
    other: () => toast('This mockup prepares chapter 4 only'),
    view(v) { T.classView = v; },
    lic(v) { T.restricted = v === '1'; },
    addChapter() { T.status = 'sources_added'; go('chapter.pages'); },
    upload() { T.status = 'sources_added'; toast('Source added'); },
    generate() { T.status = 'drafting'; T.step = 0; animate(); },
    openDraft() { T.status = 'in_review'; go('chapter.pages'); },
    page(v) { T.page = +v; go('chapter.pages'); },
    pageIndex(v) { T.page = +v + 1; render(); },
    mode(v) { window.M.S.tc.modes[T.page] = v; post({ type: 'modes', modes: window.M.S.tc.modes }); },
    resolve(v) { T.resolved[v] = true; },
    level(v) { T.level = v; },
    card(v) { T.card = +v; T.back = false; render(); },
    quiz(v) { T.quiz = +v; render(); },
    term(v) { T.term = +v; render(); },
    node(v) { T.node = v; },
    lessonPart(v) { quiet(); T.lpart = +v; const b = root.querySelector('.ch-review-body'); if (b) b.scrollTop = 0; render(); },
    makeLesson() { T.lesson = 'making'; T.lstep = 0; animate(); },
    approveLesson() {
      quiet();
      const empty = LESSON.parts.findIndex(p => live(p).some(l => !l.text.trim()));
      if (empty >= 0) { T.lpart = empty; toast('One line is still empty. Write it, or remove it.'); return; }
      LESSON.parts.flatMap(live).forEach(l => { if (l.edited) l.recorded = true; });
      T.lesson = 'approved'; toast('Lesson approved');
    },
    lessonAgain() { T.lesson = 'review'; },
    lessonPhone() { quiet(); post({ type: 'lesson', parts: LESSON.parts }); },
    lineOk(v) { T.lok[v] = true; },
    addMissing(v) { const p = LESSON.parts.find(x => x.id === v); T.lok[v] = true; putLine(p.lines, p.missing.after + 1, { ...p.missing.line }); toast('Line added'); },
    lineGone(v) { quiet(); findLine(v).gone = true; },
    lineBack(v) { delete findLine(v).gone; },
    lineBelow(v) {
      const p = LESSON.parts.find(x => linesIn(x).some(l => l.id === v)), list = p.lines.some(l => l.id === v) ? p.lines : p.again, i = list.findIndex(l => l.id === v), id = `new${++newLines}`;
      putLine(list, i + 1, { id, who: list[i].who === 'priya' ? 'ravi' : 'priya', kind: 'explain', text: '', from: [], edited: true, fresh: true });
      root.querySelector(`[data-line="${id}"]`).focus();
    },
    record(v) {
      const l = findLine(v); quiet();
      if (!l.text.trim()) { toast('Write what is said first'); return; }
      const b = root.querySelector(`[data-row="${v}"]`); b.classList.add('busy');
      setTimeout(() => { if (l.edited) l.recorded = true; toast('Recorded again'); render(); }, 900);
    },
    hear(v) { if (queue[turn] === v) quiet(); else play([v]); },
    hearPart(v) { if (queue.length > 1) quiet(); else play(LESSON.parts.find(p => p.id === v).lines.filter(l => !l.gone && l.text.trim()).map(l => l.id)); },
    flip() { T.back = !T.back; },
    correct(v) { data.study.quiz[T.quiz].correctOptionId = v; },
    approve() { T.status = 'approved'; },
    build() { T.status = 'building'; T.building = 0; animate(); },
    both() { T.both = !T.both; },
    notify() { T.notify = !T.notify; },
    publish() { T.status = 'published'; T.delivered = 0; post({ type: 'publish', notify: T.notify, edits: edits() }); animate(); },
    editAgain() { T.status = 'in_review'; },
    student() { post({ type: 'student' }); },
    saveHome(v) {
      const on = root.querySelector('[name="home"]:checked').value === 'voice';
      if (v === PHONE) { shared.voiceHome = on; post({ type: 'voiceHome', on }); }
      else T.voice = on ? [...new Set([...T.voice, v])] : T.voice.filter(n => n !== v);
      go(`students.${T.screen.split('.')[1].split('-')[0]}`);
      toast(on ? `Saved. ${esc(v)}’s app now opens on Voice home` : `Saved. ${esc(v)}’s app opens on the standard home`);
    },
    seePhone(v) { acts.saveHome(v); post({ type: 'phone' }); },
    addStudent(id) {
      const name = root.querySelector('#ns-name').value.trim(), on = root.querySelector('[name="home"]:checked').value === 'voice';
      if (!name) { toast('Write the student’s name first'); return; }
      T.added.push(name); if (on) T.voice.push(name);
      go(`students.${id}`); toast(`${esc(name)} added`);
    },
    zoom(v) { T.zoom = +v ? Math.min(250, Math.max(50, T.zoom + +v)) : 100; },
    chatView(v) { T.chatView = v; },
    openChat(v) { T.chat = v; T.draft = ''; },
    suggest(v) {
      const q = allQuestions().find(x => x.id === v);
      T.chat = v;
      T.draft = q.draft || (q.ch === 'magnets' ? 'Read the page again, then try it with a magnet at home.' : 'Read the paragraph again: photosynthesis happens mostly in the leaves, because leaves hold chlorophyll.');
    },
    send(v) {
      const text = root.querySelector(`[data-reply="${v}"]`).value.trim();
      if (!text) { toast('Write a reply first'); return; }
      const own = T.others.find(x => x.id === v), mine = shared.threads.find(x => x.id === v);
      if (own) own.reply = text;
      if (mine) { mine.reply = text; post({ type: 'reply', id: v, text }); }
      T.draft = '';
      T.chat = v;
      toast('Reply sent');
    },
    addQa(v) {
      const own = T.others.find(x => x.id === v), mine = shared.threads.find(x => x.id === v);
      (own || mine).shared = true;
      if (mine) post({ type: 'addQa', id: v });
      toast('Added to the chapter’s Q&A');
    }
  };
  // These redraw or move by themselves; everything else is redrawn after the tap.
  const SELF = ['lessonPart', 'lessonPhone', 'addMissing', 'lineBelow', 'record', 'hear', 'hearPart', 'same', 'other', 'addChapter', 'openDraft', 'page', 'pageIndex', 'card', 'quiz', 'term', 'student', 'saveHome', 'seePhone', 'addStudent'];

  root.addEventListener('click', e => {
    const el = e.target.closest('[data-go],[data-a]');
    if (!el || el.disabled) return;
    if (el.tagName === 'A') e.preventDefault();
    if (el.dataset.go) { go(el.dataset.go); return; }
    acts[el.dataset.a](el.dataset.v, el);
    if (!SELF.includes(el.dataset.a)) render();
  });
  // Typing is saved as soon as the box is left ("All changes saved").
  const save = (id, raw) => {
    const text = raw.trim();
    if (!text) return;
    const part = data.content.all.find(x => x.id === id);
    if (part) { part.sentences = text.split(/(?<=[.?!])\s+/).map((t, i) => ({ id: `${id}.s0${i + 1}`, standard: t, source: t, simple: t })); return; }
    const card = data.study.flashcards[T.card], q = data.study.quiz[T.quiz], term = data.glossary.terms[T.term];
    if (id.startsWith('qo')) { q.options[+id.slice(2)].text = text; return; }
    const [item, key] = { cf: [card, 'front'], cb: [card, 'back'], qs: [q, 'stem'], qh: [q, 'hint'], qe: [q, 'explanation'], gd: [term, 'definition'], ge: [term, 'example'] }[id];
    item[key] = text;
  };
  root.addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.edit) save(d.edit, e.target.value);
    if (d.pause) findLine(d.pause).pause = +e.target.value;
    if (d.who) { findLine(d.who).who = e.target.value; findLine(d.who).recorded = false; render(); }
    if (d.line) {
      const l = findLine(d.line); l.text = l.text.trim();
      if (!l.text && l.was) e.target.value = l.text = l.was;      // a line is taken away with Remove, not by emptying it
    }
  });
  root.addEventListener('input', e => {
    if (e.target.dataset.line) {
      const l = findLine(e.target.dataset.line); if (!l.edited) l.was = l.text;
      Object.assign(l, { text: e.target.value, edited: true, recorded: false });
      const meta = e.target.closest('.ls-body').querySelector('.ls-meta'); (meta.querySelector('.ls-state') || meta.appendChild(document.createElement('span'))).outerHTML = '<span class="chip warn ls-state">Changed</span>';
    }
    if (e.target.dataset.reply !== undefined) T.draft = e.target.value;
    if (e.target.dataset.note !== undefined) T.note = e.target.value;
  });

  // ---------- presets for the screen list ----------
  const PRESETS = {
    lessonmake: { lesson: 'none' }, lesson: {}, lessondone: { lesson: 'approved', lok: { t03: true, ...Object.fromEntries(LESSON.parts.flatMap(p => p.lines).filter(l => l.flag).map(l => [l.id, true])) } },
    dashboard: {}, classes: {}, newclass: {}, class: {}, book: { status: 'in_review' }, board: { classView: 'board' }, add: { status: 'none' },
    file: { status: 'sources_added' }, making: { status: 'drafting', step: 11 }, pages: {}, text: {}, cards: {}, quiz: {}, preview: {}, viewer: {},
    approve: { resolved: { pg8: true, pg14: true } }, build: { status: 'approved', resolved: { pg8: true, pg14: true } }, publish: { status: 'built', resolved: { pg8: true, pg14: true } },
    published: { status: 'published', delivered: 21, resolved: { pg8: true, pg14: true } }, insights: { status: 'published', delivered: 21, resolved: { pg8: true, pg14: true } }
  };
  const apply = (screen, preset) => {
    if (preset) {
      data.restore();
      originals.forEach(([o, copy]) => Object.assign(o, JSON.parse(copy)));
      LESSON.parts = JSON.parse(LESSON.written);
      window.M.S.tc.modes = {};
      T = Object.assign(fresh(), JSON.parse(JSON.stringify(PRESETS[preset] || {})));
      Object.keys(kept).forEach(k => delete kept[k]);
    }
    if (embedded) window.M.S.tc.modes = Object.assign({}, shared.modes);
    T.screen = screen;
    quiet();
    render();
    animate();
  };

  if (embedded) {
    document.documentElement.classList.add('embedded');
    window.addEventListener('message', e => {
      const m = e.data || {};
      if (m.type === 'mark') { document.body.classList.toggle('show-new', m.on); return; }
      if (m.type !== 'show') return;
      shared = m.shared;
      // Arriving from the phone keeps what was done here, unless the student app already has the chapter.
      apply(m.screen, m.preset);
    });
    post({ type: 'ready' });
  } else {
    const bar = document.createElement('label');
    bar.className = 'mock-bar';
    bar.innerHTML = '<input type="checkbox" checked> Mark what is new';
    bar.addEventListener('change', e => document.body.classList.toggle('show-new', e.target.checked));
    document.body.appendChild(bar);
    window.addEventListener('popstate', () => { T.screen = location.hash.slice(1) || 'dashboard'; render(); });
    apply(location.hash.slice(1) || 'dashboard');
  }
})();
