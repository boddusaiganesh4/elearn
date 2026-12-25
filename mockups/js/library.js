// What the student has: classes → subjects → textbooks → chapters, and the switch between chapters.
// CH always holds the open chapter; S holds its progress. Other chapters wait in S.saved.
(function () {
  const M = window.M;
  const { CH, S, plain } = M;

  const FOOD = {
    content: CH.content, glossary: CH.glossary, study: CH.study, mindmap: CH.mindmap, qa: CH.qa,
    figures: {}, extra: window.EXTRA, langs: window.LANGS,
    match: [
      [['क्लोरोफिल', 'chlorophyll', 'हरा', 'green'], 'what-is-chlorophyll'],
      [['ऑक्सीजन', 'oxygen', 'गैस', 'gas', 'कार्बन'], 'leaf-gas-exchange'],
      [['कहाँ', 'where', 'पत्ति'], 'where-photosynthesis-occurs'],
      [['प्रकाश संश्लेषण', 'photosynthesis'], 'what-is-photosynthesis'],
      [['भोजन', 'food', 'खाना', 'समझा', 'explain', 'example', 'उदाहरण'], 'how-plants-make-food']
    ],
    testPid: 'p005', offlinePid: 'p003', toPractise: ['chlorophyll', 'oxygen'], weak: ['p003', 'p005'], eq: true,
    size: '161 KB', audioDir: ''
  };
  const DATA = { food: FOOD, magnets: window.MAGNETS };

  const locked = titles => titles.map((title, i) => ({ n: i, title }));
  const CURIOSITY = ['The Wonderful World of Science', 'Diversity in the Living World', 'Mindful Eating: A Path to a Healthy Body', 'Exploring Magnets',
    'Measurement of Length and Motion', 'Materials Around Us', 'Temperature and its Measurement', 'A Journey through States of Water',
    'Methods of Separation in Everyday Life', 'Living Creatures: Exploring their Characteristics', 'Nature’s Treasures', 'Beyond Earth']
    .map((title, i) => ({ n: i + 1, title, done: i < 3, id: i === 3 ? 'magnets' : undefined }));
  const book = (id, title, sub, chapters = [], tone = 1) => ({ id, title, sub, chapters, tone });

  const CLASSES = [
    { id: 'c6', name: 'Class 6 – A', icon: 'classes', tone: 1, teacher: 'Priya Menon', note: 'Class teacher', subjects: [
      { id: 'sci', name: 'Science', icon: 'atom', tone: 2, teacher: 'Priya Menon', books: [book('curiosity', 'Curiosity', 'Textbook of Science · Grade 6', CURIOSITY, 2), book('activity', 'Activity notes', 'Written by your teacher', locked([]), 5)] },
      { id: 'mat', name: 'Mathematics', icon: 'calculator', tone: 1, teacher: 'R. Kumar', books: [book('ganita', 'Ganita Prakash', 'Textbook of Mathematics · Grade 6')] },
      { id: 'eng', name: 'English', icon: 'pen', tone: 4, teacher: 'A. Thomas', books: [book('poorvi', 'Poorvi', 'Textbook of English · Grade 6', [], 4)] },
      { id: 'hin', name: 'Hindi', icon: 'text', tone: 6, teacher: 'S. Verma', books: [book('malhar', 'Malhar', 'Textbook of Hindi · Grade 6', [], 6)] },
      { id: 'soc', name: 'Social Science', icon: 'globe', tone: 3, teacher: 'M. Das', books: [book('society', 'Exploring Society', 'Textbook of Social Science · Grade 6', [], 3)] }
    ] },
    { id: 'club', name: 'Science Club', icon: 'dna', tone: 4, teacher: 'Priya Menon', note: 'Club teacher', subjects: [
      { id: 'bio', name: 'Biology', icon: 'dna', tone: 2, teacher: 'Priya Menon', books: [book('plants', 'All about plants', 'Written by your teacher', [{ n: 1, title: 'Food from sunlight', id: 'food' }, { n: 2, title: 'How plants make food', done: true }], 2)] }
    ] }
  ];

  const classBy = id => CLASSES.find(c => c.id === id) || CLASSES[0];
  const subjectBy = ref => { const [c, s] = (ref || '').split('.'); const cls = classBy(c); return { cls, sub: cls.subjects.find(x => x.id === s) || cls.subjects[0] }; };
  const bookBy = id => {
    for (const cls of CLASSES) for (const sub of cls.subjects) { const b = sub.books.find(x => x.id === id); if (b) return { cls, sub, book: b }; }
    return bookBy('curiosity');
  };
  // Where a chapter lives, for the path shown above it.
  const whereIs = chid => {
    for (const cls of CLASSES) for (const sub of cls.subjects) for (const b of sub.books) { const ch = b.chapters.find(x => x.id === chid); if (ch) return { cls, sub, book: b, ch }; }
  };

  // ---------- one open chapter at a time ----------
  const KEYS = ['ch2', 'ch2Pct', 'audio2', 'update', 'step', 'cards', 'quiz', 'review', 'map', 'words', 'wordFilter', 'wordSearch', 'chat', 'askStyle', 'asking', 'quoted',
    'last', 'part', 'attach', 'player','example', 'listenQuiz', 'returnTo', 'flashPara', 'sel', 'soonOpen', 'lang', 'ladder'];
  const chapterFresh = id => {
    const f = M.fresh();
    const out = Object.fromEntries(KEYS.map(k => [k, f[k]]));
    return id === 'food' ? out : Object.assign(out, { ch2: 'none', audio2: false, words: [] });
  };
  // The progress of any chapter, open or not.
  const peek = id => (id === S.chapter ? S : S.saved[id] || chapterFresh(id));
  const patch = (id, changes) => Object.assign(id === S.chapter ? S : (S.saved[id] = S.saved[id] || chapterFresh(id)), changes);
  const load = id => {
    Object.assign(CH, DATA[id]);
    if (id === 'food') window.setChapterLanguage(S.lang);
  };
  const useChapter = id => {
    if (!DATA[id] || id === S.chapter) return;
    M.audio.stop();
    S.saved[S.chapter] = Object.fromEntries(KEYS.map(k => [k, S[k]]));
    Object.assign(S, S.saved[id] || chapterFresh(id));
    S.chapter = id;
    load(id);
  };
  const openChapter = id => {
    useChapter(id);
    if (S.ch2 !== 'none') studying(id);
  };
  // Home shows the chapter being studied. Only looking at one that is not on the phone does not move it, and it stays "New".
  const studying = id => {
    S.recent = id;
    if (id === 'magnets' && S.pub === 'new') S.pub = 'seen';
  };
  const paraTextOf = (chid, pid) => (DATA[chid].content.all || DATA[chid].content.paragraphs).find(p => p.id === pid).sentences.map(s => plain(s.standard)).join(' ');
  const titleOf = chid => DATA[chid].content.title.target;
  load('food');

  Object.assign(M, { DATA, CLASSES, classBy, subjectBy, bookBy, whereIs, peek, patch, chapterFresh, load, useChapter, openChapter, studying, paraTextOf, titleOf });
})();
