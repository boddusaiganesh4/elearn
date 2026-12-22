// English version of the chapter, and the switch between chapter languages.
// The English sentences are the teacher's source text. "Simple" English, the quiz, cards, map and answers
// were written for this mockup; in the real app the content pipeline would make them.
(function () {
  const CH = window.CH;
  const links = {};
  const add = (obj, en) => {
    const hi = {};
    Object.keys(en).forEach(k => { hi[k] = obj[k]; });
    (links.all = links.all || []).push([obj, { en, hi }]);
  };
  const CO2 = '[[carbon-dioxide|carbon dioxide]]';
  const PS = '[[photosynthesis|photosynthesis]]';
  const O2 = '[[oxygen|oxygen]]';

  // ---------- reading text ----------
  add(CH.content.title, { target: 'Food from sunlight' });
  const sentences = {
    'p001.s01': ['How plants make food', 'How plants get their food'],
    'p002.s01': [`Plants make their own food using sunlight, water and ${CO2}.`, `Plants use sunlight, water and ${CO2} to make their own food.`],
    'p002.s02': [`This process is called ${PS}.`, `We call this ${PS}.`],
    'p003.s01': ['[[photosynthesis|Photosynthesis]] happens mostly in the leaves.', `Most ${PS} takes place in the leaves.`],
    'p003.s02': ['Leaves contain [[chlorophyll|chlorophyll]], a green substance that captures sunlight.', 'Leaves have a green material called [[chlorophyll|chlorophyll]]. It catches sunlight.'],
    'p004.s01': ['The overall reaction is shown below.', 'The whole reaction is shown below.'],
    'p005.s01': [`A leaf takes in ${CO2} and gives out ${O2}.`, `A leaf takes in ${CO2} and lets out ${O2}.`]
  };
  CH.content.paragraphs.forEach(p => p.sentences.forEach(s => add(s, { standard: sentences[s.id][0], simple: sentences[s.id][1] })));

  // ---------- key words ----------
  const terms = {
    photosynthesis: ['Photosynthesis', 'The process by which plants use sunlight, water and carbon dioxide to make their own food.', 'During the day, plants in a garden make their food in the sunlight.'],
    chlorophyll: ['Chlorophyll', 'A green substance in leaves that takes in sunlight.', 'The green leaves of a tree contain chlorophyll.'],
    'carbon-dioxide': ['Carbon dioxide', 'A gas that plants take in through their leaves to make food.', 'Plants take carbon dioxide from the air.'],
    oxygen: ['Oxygen', 'A gas that plants give out from their leaves while they make food.', 'Trees and plants give us oxygen to breathe.']
  };
  CH.glossary.terms.forEach(t => add(t, { localized: terms[t.id][0], definition: terms[t.id][1], example: terms[t.id][2] }));

  // ---------- quiz ----------
  const quiz = {
    q1: {
      stem: 'What is the process by which plants make their own food called?',
      hint: 'Look at the part of the chapter about sunlight, water and carbon dioxide.',
      explanation: 'Plants make their own food using sunlight, water and carbon dioxide. This process is called photosynthesis.',
      options: {
        a: ['Photosynthesis'],
        b: ['Chlorophyll', 'You chose the green substance in leaves. The question asks for the name of the process.'],
        c: ['Oxygen', 'Oxygen is a gas the leaf gives out. It is not the name of the process.'],
        d: ['Carbon dioxide', 'Carbon dioxide is one thing plants use. The question asks for the name of the whole process.']
      }
    },
    q2: {
      stem: 'What do plants use to make their food?',
      hint: 'Read the first line about how plants make food. It names three things.',
      explanation: 'The chapter says plants make their own food using sunlight, water and carbon dioxide.',
      options: {
        a: ['Only water and oxygen', 'Water is right, but oxygen comes out of the leaf. Something is also missing.'],
        b: ['Sunlight, water and carbon dioxide'],
        c: ['Only sunlight and oxygen', 'Oxygen is given out. It is not used to make the food.'],
        d: ['Only chlorophyll and water', 'Chlorophyll is already inside the leaf. The question asks what the plant takes in.']
      }
    },
    q3: {
      stem: 'In which part of a plant does photosynthesis mainly happen?',
      hint: 'Look at where the chapter says this process happens.',
      explanation: 'Photosynthesis happens mostly in the leaves.',
      options: {
        a: ['In the leaves'],
        b: ['In the roots', 'The chapter does not talk about roots here. Look again for where it happens.'],
        c: ['In the flowers', 'The chapter does not talk about flowers. Read the line about the leaves.']
      }
    },
    q4: {
      stem: 'What does chlorophyll, the green substance in leaves, do?',
      hint: 'Look at the second thing the chapter says about chlorophyll.',
      explanation: 'Leaves contain chlorophyll, a green substance that captures sunlight.',
      options: {
        a: ['It takes in oxygen', 'This mixes up chlorophyll with the gases. Chlorophyll works with light.'],
        b: ['It gives out water', 'The chapter does not say water is given out.'],
        c: ['It captures sunlight'],
        d: ['It gives out carbon dioxide', 'Carbon dioxide goes into the leaf, and chlorophyll does a different job.']
      }
    },
    q5: {
      stem: 'Which gas does a leaf take in, and which gas does it give out?',
      hint: 'Look at the order of the two gases in the line about the leaf.',
      explanation: 'A leaf takes in carbon dioxide and gives out oxygen.',
      options: {
        a: ['It takes in oxygen and gives out carbon dioxide', 'The two gases are the wrong way round.'],
        b: ['It takes in carbon dioxide and gives out oxygen'],
        c: ['It takes in both gases', 'A leaf takes in one gas and gives out the other.'],
        d: ['It gives out both gases', 'The leaf does not give out both. One of them goes in.']
      }
    },
    q6: {
      stem: 'What would happen to photosynthesis if leaves had no chlorophyll?',
      hint: 'Think about what chlorophyll does with sunlight.',
      explanation: 'Chlorophyll captures sunlight, and photosynthesis needs sunlight. Without chlorophyll the plant could not capture it.',
      options: {
        a: ['The plant could not capture sunlight'],
        b: ['The plant would make food faster', 'Without chlorophyll, making food cannot speed up.'],
        c: ['The plant would make food without sunlight', 'Sunlight is needed to make food.']
      }
    }
  };
  CH.study.quiz.forEach(q => {
    const en = quiz[q.id];
    add(q, { stem: en.stem, hint: en.hint, explanation: en.explanation });
    q.options.forEach(o => add(o, en.options[o.id][1] ? { text: en.options[o.id][0], ifChosen: en.options[o.id][1] } : { text: en.options[o.id][0] }));
  });

  // ---------- flashcards, summary, table ----------
  const cards = {
    'term-photosynthesis': ['Photosynthesis', terms.photosynthesis[1]],
    'term-chlorophyll': ['Chlorophyll', terms.chlorophyll[1]],
    'term-carbon-dioxide': ['Carbon dioxide', terms['carbon-dioxide'][1]],
    'term-oxygen': ['Oxygen', terms.oxygen[1]],
    'how-plants-make-food': ['How do plants make their food?', 'Plants make their own food using sunlight, water and carbon dioxide.'],
    'where-photosynthesis-occurs': ['In which part of a plant does photosynthesis mainly happen?', 'Photosynthesis happens mostly in the leaves.'],
    'role-of-chlorophyll': ['What does chlorophyll do in a leaf?', 'Chlorophyll is a green substance that captures sunlight.'],
    'leaf-gas-exchange': ['While making food, which gas does a leaf take in and which does it give out?', 'A leaf takes in carbon dioxide and gives out oxygen.']
  };
  CH.study.flashcards.forEach(c => add(c, { front: cards[c.id][0], back: cards[c.id][1] }));
  add(CH.study.summary, { text: `Plants make their own food using sunlight, water and ${CO2}. This is called ${PS}. It happens mostly in the leaves. Leaves contain [[chlorophyll|chlorophyll]], a green substance that captures sunlight. While this happens, a leaf takes in ${CO2} and gives out ${O2}.` });
  add(CH.study.comparisonTables[0], { title: 'Gas exchange in a leaf', columns: ['Gas', 'What the leaf does'], rows: [['Carbon dioxide', 'Takes it in'], ['Oxygen', 'Gives it out']] });

  // ---------- mind map ----------
  const map = {
    root: ['Food from sunlight'],
    c1: ['How food is made'], c2: ['What the leaves do'], c3: ['Gas exchange'], c4: ['The full reaction'],
    'c1-1': ['Photosynthesis', terms.photosynthesis[1], 'Plants make food from sunlight, water and carbon dioxide.'],
    'c2-1': ['Chlorophyll', terms.chlorophyll[1], 'Leaves contain chlorophyll, which captures sunlight.'],
    'c3-1': ['Carbon dioxide', terms['carbon-dioxide'][1], 'A leaf takes in carbon dioxide.'],
    'c3-2': ['Oxygen', terms.oxygen[1], 'A leaf gives out oxygen.'],
    'c4-1': ['Showing the reaction', 'The reaction that shows how a plant makes food, from start to end.', 'The overall reaction is shown below.']
  };
  CH.mindmap.nodes.forEach(n => {
    const [label, definition, example] = map[n.id];
    add(n, definition ? { label, definition, example } : { label });
  });

  // ---------- tutor answers ----------
  const qa = {
    'how-plants-make-food': ['How do plants make their food?', `Plants make their own food using sunlight, water and ${CO2}.`],
    'what-is-photosynthesis': ['What is photosynthesis?', `[[photosynthesis|Photosynthesis]] is how plants use sunlight, water and ${CO2} to make their own food.`],
    'ingredients-for-photosynthesis': ['What do plants need to make food?', `Plants need sunlight, water and ${CO2} to make food.`],
    'where-photosynthesis-occurs': ['Where does photosynthesis mainly happen?', '[[photosynthesis|Photosynthesis]] happens mostly in the leaves.'],
    'what-is-chlorophyll': ['What is chlorophyll?', '[[chlorophyll|Chlorophyll]] is a green substance in leaves that captures sunlight.'],
    'function-of-chlorophyll': ['What does chlorophyll do?', '[[chlorophyll|Chlorophyll]] captures sunlight.'],
    'where-chlorophyll-is-found': ['Where is chlorophyll found?', '[[chlorophyll|Chlorophyll]] is found in the leaves.'],
    'color-of-chlorophyll': ['What colour is chlorophyll?', '[[chlorophyll|Chlorophyll]] is a green substance.'],
    'gas-taken-in-by-leaf': ['Which gas does a leaf take in?', `A leaf takes in ${CO2}.`],
    'gas-released-by-leaf': ['Which gas does a leaf give out?', `A leaf gives out ${O2}.`],
    'leaf-gas-exchange': ['What gases does a leaf take in and give out?', `A leaf takes in ${CO2} and gives out ${O2}.`],
    'do-plants-make-own-food': ['Do plants make their own food?', `Yes. Plants make their own food using sunlight, water and ${CO2}.`]
  };
  CH.qa.items.forEach(i => add(i, { questions: [qa[i.id][0]], answer: qa[i.id][1] }));

  // ---------- small texts the mockup adds ----------
  window.EXTRA = {
    en: {
      steps: ['Six parts carbon dioxide', 'and six parts water,', 'with the help of sunlight,', 'make glucose and oxygen.'],
      worked: ['The leaf takes carbon dioxide from the air.', 'Water from the roots reaches the leaf.', 'Chlorophyll catches the sunlight.', 'Food is made and oxygen comes out.'],
      sample: 'Plants make their own food. This is a sample of the chapter text.',
      green: 'Which green substance is in leaves?',
      follow: ['Which gas does a leaf give out?', 'What is chlorophyll?'],
      testQ: 'Your turn: which gas does a leaf take in for photosynthesis?'
    },
    hi: {
      steps: ['छह भाग कार्बन डाइऑक्साइड', 'और छह भाग पानी,', 'धूप की मदद से', 'ग्लूकोज़ और ऑक्सीजन बनाते हैं।'],
      worked: ['पत्ती हवा से कार्बन डाइऑक्साइड लेती है।', 'जड़ों से आया पानी पत्ती तक पहुँचता है।', 'क्लोरोफिल धूप को पकड़ता है।', 'भोजन बनता है और ऑक्सीजन बाहर निकलती है।'],
      sample: 'पौधे अपना भोजन स्वयं बनाते हैं। यह पाठ का नमूना है।',
      green: 'पत्तियों में कौन सा हरा पदार्थ होता है?',
      follow: ['पत्ती कौन सी गैस छोड़ती है?', 'क्लोरोफिल क्या है?'],
      testQ: 'अब आपकी बारी: प्रकाश संश्लेषण के लिए पत्ती कौन सी गैस अंदर लेती है?'
    }
  };

  window.LANGS = [
    { code: 'en', name: 'English', native: 'English', size: '161 KB' },
    { code: 'hi', name: 'Hindi', native: 'हिन्दी', size: '214 KB' },
    { code: 'te', name: 'Telugu', native: 'తెలుగు', off: true },
    { code: 'ta', name: 'Tamil', native: 'தமிழ்', off: true }
  ];
  window.setChapterLanguage = code => links.all.forEach(([obj, v]) => Object.assign(obj, v[code]));
  window.setChapterLanguage('en');
})();
