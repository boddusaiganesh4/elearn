// Class 6 Science, chapter 4 "Exploring Magnets": what "the AI" made from each of the 18 pages of the teacher's PDF.
// Every explanation, question and card was written for this mockup (the book is © NCERT and its text is not copied).
// The pictures are cropped from the PDF into book/ by render-book.py and are not committed.
// In the real app the content pipeline would make all of this.
(function () {
  const w = (id, word) => `[[${id}|${word}]]`;
  // A sentence is [standard, simple]; simple may be left out.
  const h = text => ({ kind: 'heading', list: [[text]] });
  const t = (...list) => ({ kind: 'text', list });
  const a = (...list) => ({ kind: 'activity', list });
  const f = (img, ...list) => ({ kind: 'figure', img, list });
  const d = (svgName, ...list) => ({ kind: 'diagram', svgName, list });

  // Each page: how it is shown (explain | summary | skip), the full explanation and the short version.
  const page = (n, title, mode, full, short, note) => ({ n, book: 60 + n, title, mode, full, short, note });
  const PAGES = [
    page(1, 'A story to start', 'summary', [
      h('Why learn about magnets?'),
      f('reshma', ['Reshma lives in a seaside town in Kerala and loves writing stories.', 'Reshma likes writing stories.'], ['She is writing one for her grandmother’s sixtieth birthday.', 'This one is for her grandmother.']),
      f('ship', ['In her story, sailors carrying spices are caught in a storm.', 'Sailors are caught in a storm.'], ['Clouds hide the stars, so they cannot tell which way to sail.', 'They cannot see the stars to find their way.']),
      f('compass-old', ['Reshma found that travellers used a magnetic compass to find directions.', 'A compass shows directions.'], ['That made her curious about magnets.', 'So she wanted to learn about magnets.'])
    ], [
      f('compass-old', ['A story: sailors lose their way in a storm, and a magnetic compass can help them.', 'A compass helps lost sailors.'], ['This chapter shows how magnets and compasses work.'])
    ], 'The story is told in two lines.'),

    page(2, 'Magnets around us, and their shapes', 'explain', [
      h('Magnets around us'),
      f('items', ['Look at these everyday things: a pin holder, a duster, a phone cover, a pencil box, a cupboard and a fridge door.', 'Look at these things we use.'], [`Each one has a ${w('magnet', 'magnet')} in it.`]),
      t([`Long ago people found rocks that pull iron, called ${w('lodestone', 'lodestones')}.`, `Long ago people found stones that pull iron. They are ${w('lodestone', 'lodestones')}.`], ['Later they learnt to make magnets from iron.'], [`The magnets we use today are made by people, so they are called ${w('artificial', 'artificial magnets')}.`, 'Today people make magnets.']),
      f('shapes', ['Magnets are made in different shapes.'], ['From the left: a bar magnet, a U-shaped magnet and a ring magnet.'])
    ], [
      f('shapes', ['Many everyday things use magnets.'], ['Magnets can be natural or made by people, and have many shapes.'])
    ]),

    page(3, 'Try it: what does a magnet pull?', 'explain', [
      h('4.1 Magnetic and non-magnetic materials'),
      a(['Collect objects made of different materials, and a magnet.'], ['First guess which ones will stick, then bring the magnet near each one.', 'Guess first. Then test with the magnet.']),
      f('objects', ['These are the kind of objects to try: wood, screws, an eraser, clips, wire, a key, a sharpener and pins.', 'Try things like these.'], ['The hand at the end holds a magnet to a paper clip.']),
      t(['Write each object, its material, your guess and what really happened.', 'Write what you guessed and what you saw.'])
    ], [
      f('objects', ['An activity: bring a magnet near everyday objects and see which ones stick.'])
    ], 'The empty table is left out. Make it in your notebook.'),

    page(4, 'Magnetic materials and poles', 'explain', [
      t([`A material that a magnet pulls is a ${w('magnetic', 'magnetic material')}.`, 'If a magnet pulls it, it is magnetic.'], ['Iron, nickel and cobalt are magnetic materials.'], [`A material that a magnet does not pull is a ${w('non-magnetic', 'non-magnetic material')}.`, 'Wood, rubber, plastic and glass are not pulled.']),
      h('4.2 Poles of a magnet'),
      a(['Spread iron filings, which are tiny bits of iron, on paper.'], ['Put a bar magnet on them and tap the paper.']),
      f('filings', ['See the two bushy ends.'], ['Most filings stick near the ends of the magnet, and very few in the middle.', 'Most bits stick to the two ends.'])
    ], [
      f('filings', ['Iron, nickel and cobalt are magnetic; wood and plastic are not.'], ['Iron filings stick mostly to the ends of a magnet.'])
    ]),

    page(5, 'North and South, and finding directions', 'explain', [
      t([`The two ends of a magnet are its ${w('pole', 'poles')}: the North pole and the South pole.`, `The two ends are called ${w('pole', 'poles')}.`], ['You can never have only one pole.', 'A magnet always has two poles.'], ['If you break a magnet, even the smallest piece has both poles.', 'Break it, and each piece still has two poles.']),
      h('4.3 Finding directions'),
      a(['Hang a bar magnet by a thread tied at its middle, so it stays level.'], ['Turn it gently, let it stop and mark where its ends point.', 'Let it stop. Mark where it points.']),
      f('hanging', ['The magnet hangs below a table, held by a thread.'], ['The paper on the floor is for marking the direction.']),
      t(['The Sun rises in the East and sets in the West, which helps you name the direction.', 'The Sun helps you know East and West.'])
    ], [
      f('hanging', ['A magnet always has a North pole and a South pole.'], ['Hang one by a thread to see which way it settles.'])
    ]),

    page(6, 'The compass', 'explain', [
      t(['A magnet that can swing freely always stops along the north-south direction.', 'A hanging magnet stops pointing north and south.'], ['The end pointing north is its North pole.'], ['This happens because the Earth behaves like a giant magnet.', 'The Earth acts like a very big magnet.'], ['A plain iron bar can stop in any direction, so this also tests whether a bar is a magnet.', 'A plain iron bar can stop any way.']),
      f('compass', [`A ${w('compass', 'magnetic compass')} is a small round box with a needle magnet balanced on a pin.`, `A ${w('compass', 'compass')} has a needle that is a magnet.`], ['The needle turns freely, and its red end points north.']),
      a(['Wait for the needle to stop, then turn the box until N on the dial is under the red end.'])
    ], [
      f('compass', ['A freely hanging magnet points north-south because the Earth acts like a magnet.'], ['A compass uses this.'])
    ]),

    page(7, 'Make your own compass', 'explain', [
      h('Make your own compass'),
      t(['You need an iron sewing needle, a bar magnet, a cork and a glass bowl of water.']),
      f('stroke', ['Stroke the needle with one pole of the magnet, always in the same direction.', 'Rub the needle one way with the magnet.'], ['Lift the magnet at the far end, go back and repeat 30 to 40 times.', 'Do it 30 to 40 times.']),
      f('cork', ['Push the needle through a cork and float it on the water.'], ['When it stops turning, it points north-south.']),
      t([`Long ago Indian sailors used a magnetised iron fish floating in oil, called ${w('matsya', 'matsya-yantra')}.`, `Old Indian sailors used a magnet fish called ${w('matsya', 'matsya-yantra')}.`])
    ], [
      f('cork', ['Activity: stroke a needle with a magnet and float it on a cork.'], ['It then works as a compass.'])
    ]),

    page(8, 'Attraction and repulsion', 'explain', [
      h('4.4 Attraction and repulsion'),
      a(['Rest bar magnet A on a few round pencils, so that it can roll.'], ['Bring each end of magnet B near one end of magnet A, without touching.']),
      f('pencils', ['In the two photos, magnet B is turned the other way round.'], ['Watch which way magnet A rolls each time.']),
      t([`Unlike poles, North and South, pull each other: this is ${w('attraction', 'attraction')}.`, `North and South pull. This is ${w('attraction', 'attraction')}.`], [`Like poles, North and North or South and South, push each other away: this is ${w('repulsion', 'repulsion')}.`, `North and North push away. This is ${w('repulsion', 'repulsion')}.`]),
      d('forces', ['A simple way to remember it: unlike poles attract and like poles repel.'])
    ], [
      f('pencils', ['Unlike poles attract and like poles repel.'])
    ]),

    page(9, 'Testing for a magnet', 'explain', [
      t(['Try an iron bar in place of one magnet: both poles pull it.'], ['So a pull does not prove that something is a magnet.'], ['Only a push away, which is repulsion, proves it.', 'Only a push shows it is a magnet.']),
      a(['Keep a compass flat and let the needle stop.'], ['Bring the North pole of a bar magnet near the needle’s North end, then try the South pole.']),
      f('deflect', ['In the top picture the North pole is near the compass, and in the bottom one the South pole.'], ['The needle turns a different way each time.'])
    ], [
      f('deflect', ['Only repulsion proves that something is a magnet.'], ['A magnet also turns a compass needle.'])
    ]),

    page(10, 'Does it work through things?', 'explain', [
      t(['With North near the needle’s North end, the needle moves away.', 'North near North: it moves away.'], ['With South near it, the needle moves closer.', 'South near North: it comes closer.']),
      a(['Without moving the magnet or compass, stand a piece of wood between them.'], ['Then try cardboard, plastic and glass.']),
      f('wood', ['The magnet is on the left, the wood stands in the middle and the compass is on the right.'], ['Look whether the needle still turns.'])
    ], [
      f('wood', ['Put wood, cardboard, plastic or glass between a magnet and a compass and watch the needle.'])
    ]),

    page(11, 'Through things, and a garland', 'explain', [
      t(['The needle turns almost as before.'], ['So a magnet can act through materials that are not magnetic.', 'A magnet works through wood, plastic and glass.']),
      h('4.5 Fun with magnets'),
      t(['A magnet can move some things without touching them.']),
      f('garland', ['A magnetic garland: each pin hangs on to the next one under the magnet.'])
    ], [
      f('garland', ['A magnet acts through wood, cardboard, plastic and glass.'])
    ], 'The empty table is left out.'),

    page(12, 'Games with magnets', 'explain', [
      f('maze', ['Move a magnet under the tray to lead the steel balls out of the maze.']),
      f('water', ['A magnet outside the glass can drag a steel clip up, and nothing gets wet.', 'Pull a clip out of water without getting wet.']),
      f('cars', ['These toy cars carry magnets with like poles facing each other.'], ['So they run apart instead of coming together.', 'They push each other away.']),
      t(['Some magnets show their poles as N and S, some put a white dot on North, and some paint North red and South blue.'])
    ], [
      f('cars', ['Magnets make games: a maze, a clip in water and toy cars.'])
    ]),

    page(13, 'Keeping magnets safe', 'explain', [
      h('Keeping magnets safe'),
      t(['Store bar magnets in pairs, with unlike poles on the same side.', 'Keep two magnets together, North next to South.'], ['Put wood between them and a piece of soft iron across each end.']),
      f('safe', ['From top to bottom: magnet, wood, magnet, with iron at both ends.']),
      t(['Do not heat, drop or hammer a magnet, and keep it away from phones and remote controls.', 'Do not heat or drop magnets. Keep them away from phones.'])
    ], [
      f('safe', ['Store magnets in pairs with wood and soft iron, and treat them gently.'])
    ], 'The list of keywords is left out: you find the words under Words.'),

    page(14, 'Key points', 'summary', [
      h('Key points'),
      t(['A magnet has a North pole and a South pole, and they always come in pairs.'], ['A magnet pulls magnetic materials and not non-magnetic ones.'], ['A freely hanging magnet and a compass needle settle north-south.'], ['Like poles repel and unlike poles attract.'])
    ], [
      t(['The key points of this page are in your Summary.'], ['Its questions are in your Quiz.'])
    ], 'The questions are moved into the Quiz.'),

    page(15, 'Practice: clips and metal bars', 'summary', [
      h('Think it through'),
      f('uclips', ['Where on this magnet will the most clips stick: at A, B or C?'], ['Think about where the poles are.']),
      t(['You have three bars: two magnets and one plain iron. How can you find the two magnets?'], ['A magnet has no marks. How can a marked magnet show you its poles?'])
    ], [
      f('uclips', ['Practice questions about clips, three metal bars and unmarked poles.'], ['They are in your Quiz.'])
    ], 'Questions are moved into the Quiz.'),

    page(16, 'Practice: rings and shapes', 'summary', [
      f('rings', ['Two ring magnets sit on a stick, and the top one floats.'], ['What does that tell you about the faces near each other?']),
      f('three', ['Three bar magnets form a shape, and one end is marked N.'], ['Work out the other ends, remembering that unlike poles attract.']),
      t(['To try at home: see which of your magnets lifts the most pins.'])
    ], [
      f('rings', ['Puzzles with ring magnets and three bar magnets.'], ['They are in your Quiz.'])
    ], 'Questions are moved into the Quiz.'),

    page(17, 'Project: a hopping frog', 'summary', [
      h('Make a hopping frog'),
      t(['Glue ring magnets along a scale, turning them North, South, North, South.'], ['Fix one ring magnet under a paper frog on a thin plastic strip.']),
      f('frog', ['Slide the strip over the scale and the frog hops.']),
      t(['You can also find out about Maglev trains and how doctors use magnets.'])
    ], [
      f('frog', ['An extra project: a paper frog that hops over ring magnets.'])
    ], 'This is an extra project, so it is shortened.'),

    page(18, 'Many shapes, always two poles', 'explain', [
      h('Shapes of magnets'),
      t(['People make magnets in many shapes: bar, disc, cylinder, ring and ball.'], ['Whatever the shape, the poles always come in pairs.', 'Every shape has two poles.']),
      f('kinds', ['In each drawing, red shows the North side and blue shows the South side.'])
    ], [
      f('kinds', ['Magnets have many shapes, and every one has two poles.'])
    ])
  ];

  // Number the parts and sentences.
  let n = 0;
  const all = [];
  const number = (p, list) => list.map(b => {
    const id = 'm' + String(++n).padStart(3, '0');
    const part = { id, kind: b.kind, img: b.img, svgName: b.svgName, pdf: p.n, page: p.book, sentences: b.list.map(([standard, simple], i) => ({ id: `${id}.s0${i + 1}`, standard, source: standard, simple: simple || standard })) };
    part.original = part.sentences;
    all.push(part);
    return part;
  });
  PAGES.forEach(p => { p.full = number(p, p.full); p.short = number(p, p.short); });
  const modeOf = no => (window.M && window.M.S.tc.modes[no]) || PAGES[no - 1].mode;
  const shownOn = p => ({ explain: p.full, summary: p.short, skip: [] })[modeOf(p.n)];
  // The part of a page that holds certain words, so cards and questions can point at it.
  const at = (no, words) => (PAGES[no - 1].full.find(x => x.sentences.some(s => s.standard.replace(/\[\[[a-z0-9-]+\|([^\]]*)\]\]/g, '$1').includes(words))) || PAGES[no - 1].full[0]).id;

  // ---------- the one simple drawing made to help ----------
  const bar = (x, y, l, r) => `<rect x="${x}" y="${y}" width="55" height="34" rx="6" fill="${l === 'N' ? '#d9534f' : '#3b7dd8'}"/><rect x="${x + 55}" y="${y}" width="55" height="34" rx="6" fill="${r === 'N' ? '#d9534f' : '#3b7dd8'}"/><g fill="#fff" font-weight="700" font-size="18" text-anchor="middle"><text x="${x + 27}" y="${y + 23}">${l}</text><text x="${x + 82}" y="${y + 23}">${r}</text></g>`;
  const label = (x, y, text) => `<text x="${x}" y="${y}" fill="currentColor" font-size="15" text-anchor="middle">${text}</text>`;
  const figures = {
    forces: `<svg viewBox="0 0 360 150" width="100%" role="img" aria-label="Unlike poles attract, like poles repel">${bar(20, 12, 'S', 'N')}${bar(230, 12, 'S', 'N')}<path d="M140 29h30m-9-8 9 8-9 8M220 29h-30m9-8-9 8 9 8" fill="none" stroke="currentColor" stroke-width="3"/>${label(180, 66, 'Attract')}
      ${bar(50, 86, 'S', 'N')}${bar(200, 86, 'N', 'S')}<path d="M38 103H10m9-8-9 8 9 8M322 103h28m-9-8 9 8-9 8" fill="none" stroke="currentColor" stroke-width="3"/>${label(180, 140, 'Repel')}</svg>`
  };

  // ---------- key words ----------
  const term = (id, name, definition, example, no, words) => ({ id, en: name.toLowerCase(), localized: name, definition, example, paragraphIds: [at(no, words)], pdf: no, page: 60 + no });
  const terms = [
    term('magnet', 'Magnet', 'An object that pulls iron and some other metals towards it.', 'The lid of a pencil box stays shut because of a small magnet.', 2, 'Each one has a magnet'),
    term('lodestone', 'Lodestone', 'A rock that is a natural magnet.', 'People long ago used lodestone to find directions.', 2, 'lodestones'),
    term('artificial', 'Artificial magnet', 'A magnet made by people.', 'The magnet in your school laboratory is an artificial magnet.', 2, 'artificial'),
    term('magnetic', 'Magnetic material', 'A material that a magnet pulls, such as iron, nickel or cobalt.', 'An iron nail jumps to a magnet.', 4, 'magnetic material'),
    term('non-magnetic', 'Non-magnetic material', 'A material that a magnet does not pull, such as wood or plastic.', 'A plastic ruler stays where it is.', 4, 'non-magnetic material'),
    term('pole', 'Pole', 'One of the two ends of a magnet, where its pull is strongest.', 'Most iron filings stick to the poles.', 5, 'North pole and the South pole'),
    term('compass', 'Magnetic compass', 'A tool with a magnet needle that shows the north-south direction.', 'A trekker checks a compass in the forest.', 6, 'magnetic compass'),
    term('matsya', 'Matsya-yantra', 'A magnetised iron fish in oil, used by Indian sailors to find directions.', 'The fish turned to point the same way every time.', 7, 'matsya-yantra'),
    term('attraction', 'Attraction', 'The pull between unlike poles, or between a magnet and iron.', 'The North pole of one magnet pulls the South pole of another.', 8, 'this is attraction'),
    term('repulsion', 'Repulsion', 'The push between like poles.', 'Two North poles push each other away.', 8, 'this is repulsion')
  ];

  // ---------- quiz: the whole chapter ----------
  const q = (id, no, words, stem, options, correct, explanation, hint, difficulty = 'easy') => ({
    id, type: 'mcq', stem, explanation, hint, difficulty, pdf: no, page: 60 + no, paragraphIds: [at(no, words)], correctOptionId: correct,
    options: options.map(([text, ifChosen], i) => ({ id: 'abcd'[i], text, ifChosen }))
  });
  const quiz = [
    q('q1', 4, 'magnetic material', 'Which of these will a magnet pull?', [['An iron nail'], ['A plastic spoon', 'Plastic is non-magnetic. Think of the three magnetic materials.'], ['A wooden ruler', 'Wood is non-magnetic. Look for a metal the chapter names.'], ['A glass marble', 'Glass is non-magnetic. Try again.']], 'a', 'Iron, nickel and cobalt are magnetic, so the iron nail is pulled.', 'Which of these is made of a magnetic material?'),
    q('q7', 2, 'lodestones', 'What is a natural magnet made of rock called?', [['Lodestone'], ['Ring magnet', 'A ring magnet is a shape of magnet made by people.'], ['Compass', 'A compass is a tool that uses a magnet.'], ['Iron filing', 'A filing is a tiny bit of iron.']], 'a', 'Lodestones are rocks that are natural magnets.', 'It was found long ago.'),
    q('q2', 4, 'Most filings', 'Where do most iron filings stick on a bar magnet?', [['In the middle', 'Very few stick in the middle. Look at the photo of the filings.'], ['At the two ends'], ['Only on one end', 'Both ends pull. A magnet has two poles.'], ['Evenly all over', 'They do not spread evenly.']], 'b', 'The pull is strongest at the two ends, the poles.', 'Think about where the poles are.'),
    q('q3', 5, 'break a magnet', 'You break a bar magnet into two pieces. What do you get?', [['One North piece and one South piece', 'A pole can never be on its own.'], ['Two pieces with no poles', 'The pieces are still magnets.'], ['Two magnets, each with a North and a South pole'], ['One magnet and one plain piece', 'Both pieces stay magnets.']], 'c', 'Poles always come in pairs, so each piece has both.', 'Can a single pole exist?', 'medium'),
    q('q4', 6, 'north-south direction', 'A magnet hung freely by a thread stops along which direction?', [['East-west', 'Check which way a compass needle points.'], ['North-south'], ['Any direction', 'That happens with a plain iron bar, not with a magnet.'], ['Straight up and down', 'It stays level and turns sideways.']], 'b', 'A freely hanging magnet settles north-south.', 'A compass is built on this idea.'),
    q('q8', 6, 'giant magnet', 'Why does a hanging magnet point north-south?', [['Because of the wind', 'It happens indoors too, with no wind.'], ['Because the thread pulls it', 'The thread only holds it up.'], ['Because the Earth acts like a giant magnet'], ['Because the Sun pulls it', 'The Sun has nothing to do with it here.']], 'c', 'The Earth behaves like a giant magnet and turns the hanging magnet.', 'Think of what is very big and acts like a magnet.'),
    q('q9', 7, 'Stroke the needle', 'How can you turn an iron needle into a magnet?', [['Heat it', 'Heating harms magnets.'], ['Stroke it many times in one direction with one pole'], ['Rub it back and forth with a cloth', 'A cloth has no magnet.'], ['Drop it in water', 'Water does not make magnets.']], 'b', 'Stroking it 30 to 40 times in the same direction makes it a magnet.', 'Look at the picture of the hand and the needle.', 'medium'),
    q('q10', 8, 'Unlike poles', 'What happens when a North pole is brought near a South pole?', [['They pull each other'], ['They push each other away', 'Like poles push. These two are unlike.'], ['Nothing happens', 'Magnets close together always affect each other.']], 'a', 'Unlike poles attract.', 'Are these like or unlike poles?'),
    q('q5', 8, 'Like poles', 'What happens when two North poles are brought close?', [['They pull each other', 'Unlike poles pull. These two are alike.'], ['Nothing happens', 'Magnets close together always affect each other.'], ['They push each other away']], 'c', 'Like poles repel.', 'Are these like or unlike poles?'),
    q('q6', 9, 'Only a push away', 'Which test shows for sure that a metal bar is a magnet?', [['A magnet pulls it', 'Plain iron is pulled too, so this does not prove it.'], ['It is pushed away by one end of a magnet'], ['It is shiny', 'Shine has nothing to do with magnetism.'], ['It is heavy', 'Weight does not tell us this.']], 'b', 'Only repulsion proves it. An iron bar is pulled by both poles.', 'What can a plain iron bar never do?', 'medium'),
    q('q11', 11, 'not magnetic', 'A glass sheet is put between a magnet and a compass. What happens?', [['The needle stops moving', 'Glass does not block a magnet.'], ['The needle still turns almost as before'], ['The glass becomes a magnet', 'Glass is non-magnetic.']], 'b', 'A magnet acts through non-magnetic materials.', 'Remember the wood, cardboard and glass activity.'),
    q('q12', 13, 'unlike poles on the same side', 'Which is the right way to store two bar magnets?', [['Drop them in a box together', 'Dropping weakens magnets.'], ['Keep them beside a phone', 'Magnets should be kept away from phones.'], ['In a pair with unlike poles side by side and wood between'], ['Near a stove to keep them dry', 'Heat harms magnets.']], 'c', 'Pairs with unlike poles on the same side, wood between, and soft iron across the ends.', 'Page 73 shows a drawing of it.'),
    q('q13', 15, 'most clips', 'A bar magnet is rolled over steel clips. A and C are its ends and B is the middle. Which is most likely?', [['A 10, B 2, C 10'], ['A 10, B 10, C 2', 'Both ends are poles, so C pulls as well as A.'], ['A 2, B 10, C 10', 'The middle pulls the least.'], ['10 at every place', 'The pull is not equal everywhere.']], 'a', 'The poles at the two ends pull most; the middle pulls very little.', 'Where are the poles?', 'medium'),
    q('q14', 15, 'three bars', 'Two of three bars are magnets and one is plain iron. How do you find the iron one?', [['Weigh them', 'They can weigh the same.'], ['It is the one that never pushes any end of the others away'], ['It is the one that gets pulled', 'Magnets get pulled too.']], 'b', 'Only magnets can repel. The plain iron bar is only ever pulled.', 'Which can repel: iron or a magnet?', 'hard'),
    q('q15', 16, 'top one floats', 'One ring magnet floats above another on a stick. Why?', [['Like poles are facing each other'], ['Unlike poles are facing each other', 'Unlike poles would pull them together.'], ['The top one is not a magnet', 'A plain ring would not float.']], 'a', 'Like poles repel, so the top ring is pushed up and stays floating.', 'Floating means something is pushing it.', 'medium'),
    q('q16', 18, 'always come in pairs', 'How many poles does a disc magnet have?', [['None', 'Every magnet has poles.'], ['One', 'A single pole cannot exist.'], ['Two, a North and a South'], ['Many, one on each side', 'Poles come as one North and one South here.']], 'c', 'Whatever its shape, a magnet has a North pole and a South pole.', 'Does shape change the poles?')
  ];

  // ---------- flashcards: the whole chapter ----------
  const word = id => { const x = terms.find(y => y.id === id); return { id: 'term-' + id, termId: id, front: x.localized, back: x.definition, paragraphIds: x.paragraphIds, pdf: x.pdf, page: x.page }; };
  const card = (id, no, words, front, back) => ({ id, front, back, paragraphIds: [at(no, words)], pdf: no, page: 60 + no });
  const flashcards = [
    word('magnet'), word('lodestone'), word('artificial'), word('magnetic'),
    card('three', 4, 'nickel and cobalt', 'Name three magnetic materials.', 'Iron, nickel and cobalt.'),
    word('non-magnetic'),
    card('filings', 4, 'Most filings', 'Where do most iron filings stick on a magnet?', 'At its two ends, the poles.'),
    word('pole'),
    card('pairs', 5, 'only one pole', 'Can a magnet have only a North pole?', 'No. Poles always come in pairs, even after the magnet breaks.'),
    card('settle', 6, 'north-south direction', 'Which way does a freely hanging magnet settle?', 'Along the north-south direction.'),
    card('earth', 6, 'giant magnet', 'Why does it settle that way?', 'The Earth behaves like a giant magnet.'),
    word('compass'),
    card('make', 7, 'Stroke the needle', 'How do you make a needle into a magnet?', 'Stroke it with one pole, in the same direction, 30 to 40 times.'),
    word('matsya'), word('attraction'), word('repulsion'),
    card('proof', 9, 'Only a push away', 'What proves that a bar is a magnet?', 'Repulsion: a magnet can push it away.'),
    card('through', 11, 'not magnetic', 'Does a magnet work through cardboard?', 'Yes. It acts through non-magnetic materials.'),
    card('store', 13, 'unlike poles on the same side', 'How do you store two bar magnets?', 'In a pair, unlike poles side by side, wood between, soft iron across the ends.'),
    card('harm', 13, 'Do not heat', 'What can harm a magnet?', 'Heating, dropping or hammering it.'),
    card('shapes', 18, 'many shapes', 'Name some shapes of magnets.', 'Bar, U-shaped, ring, disc, cylinder and ball.')
  ];

  const summaryText = `A ${w('magnet', 'magnet')} can be a natural ${w('lodestone', 'lodestone')} or made by people, in many shapes. It pulls ${w('magnetic', 'magnetic materials')} such as iron, nickel and cobalt, but not wood, plastic or glass. Its pull is strongest at its two ${w('pole', 'poles')}, North and South, which always come in pairs. A freely hanging magnet settles north-south, which is how a ${w('compass', 'compass')} works. Like poles repel and unlike poles attract, and only repulsion proves that something is a magnet. A magnet acts through non-magnetic things. Keep magnets in pairs and do not heat or drop them.`;

  // ---------- mind map ----------
  const node = (id, parentId, depth, label, no, words, definition, termId, examImportant) => ({ id, parentId, depth, label, paragraphIds: no ? [at(no, words)] : [], definition, termId, examImportant });
  const nodes = [
    node('root', null, 0, 'Magnets'),
    node('c1', 'root', 1, 'Materials', 4, 'magnetic material'),
    node('c1-1', 'c1', 2, 'Magnetic', 4, 'nickel and cobalt', 'Pulled by a magnet: iron, nickel, cobalt.', 'magnetic', true),
    node('c1-2', 'c1', 2, 'Non-magnetic', 4, 'non-magnetic material', 'Not pulled: wood, plastic, glass, rubber.', 'non-magnetic'),
    node('c2', 'root', 1, 'Poles', 5, 'North pole and the South pole'),
    node('c2-1', 'c2', 2, 'North and South', 5, 'North pole and the South pole', 'The two ends, where the pull is strongest.', 'pole', true),
    node('c2-2', 'c2', 2, 'Always in pairs', 5, 'only one pole', 'A broken magnet still has both poles.', null, true),
    node('c3', 'root', 1, 'Directions', 6, 'north-south'),
    node('c3-1', 'c3', 2, 'Hanging magnet', 5, 'Hang a bar magnet', 'It settles north-south.'),
    node('c3-2', 'c3', 2, 'Compass', 6, 'magnetic compass', 'A needle magnet that turns over a dial.', 'compass', true),
    node('c3-3', 'c3', 2, 'Make a compass', 7, 'Stroke the needle', 'Stroke a needle, float it on a cork.'),
    node('c4', 'root', 1, 'Pull and push', 8, 'Unlike poles'),
    node('c4-1', 'c4', 2, 'Attraction', 8, 'this is attraction', 'Unlike poles pull each other.', 'attraction', true),
    node('c4-2', 'c4', 2, 'Repulsion', 8, 'this is repulsion', 'Like poles push each other away.', 'repulsion', true),
    node('c4-3', 'c4', 2, 'Through things', 11, 'not magnetic', 'Works through wood, card, plastic, glass.'),
    node('c5', 'root', 1, 'Using magnets', 2, 'Each one has a magnet'),
    node('c5-1', 'c5', 2, 'Shapes', 18, 'many shapes', 'Bar, U, ring, disc, cylinder, ball.'),
    node('c5-2', 'c5', 2, 'Games', 12, 'maze', 'Maze, clip in water, toy cars.'),
    node('c5-3', 'c5', 2, 'Care', 13, 'Do not heat', 'Pairs with wood; no heat or drops.')
  ];

  // ---------- tutor ----------
  const ask = (id, question, answer, no, words) => ({ id, questions: [question], answer, paragraphIds: [at(no, words)] });
  const qa = [
    ask('what-is-magnet', 'What is a magnet?', `A ${w('magnet', 'magnet')} is an object that pulls iron and some other metals towards it.`, 2, 'Each one has a magnet'),
    ask('poles', 'What are the poles of a magnet?', `The two ends of a magnet are its ${w('pole', 'poles')}, North and South. The pull is strongest there, and they always come in pairs.`, 5, 'North pole and the South pole'),
    ask('magnetic', 'Which materials does a magnet pull?', `A magnet pulls iron, nickel and cobalt. These are ${w('magnetic', 'magnetic materials')}.`, 4, 'nickel and cobalt'),
    ask('non-magnetic', 'What are non-magnetic materials?', 'Materials a magnet does not pull, such as wood, plastic, rubber and glass.', 4, 'non-magnetic material'),
    ask('make', 'How can I make a compass?', 'Stroke an iron needle with one pole of a magnet, in one direction, 30 to 40 times. Push it through a cork and float it on water.', 7, 'Stroke the needle'),
    ask('compass', 'How does a compass work?', `A ${w('compass', 'compass')} needle is a small magnet that turns freely. The Earth acts like a giant magnet, so the needle settles north-south.`, 6, 'magnetic compass'),
    ask('matsya', 'What was the matsya-yantra?', `The ${w('matsya', 'matsya-yantra')} was a magnetised iron fish kept in oil. Indian sailors used it to find directions.`, 7, 'matsya-yantra'),
    ask('repel', 'Why do two North poles push apart?', `Like poles always push each other away. This is called ${w('repulsion', 'repulsion')}.`, 8, 'this is repulsion'),
    ask('attract', 'When do magnets pull each other?', `When unlike poles face each other, a North and a South. This is ${w('attraction', 'attraction')}.`, 8, 'this is attraction'),
    ask('through', 'Does a magnet work through wood?', 'Yes. A magnet can act through wood, cardboard, plastic and glass.', 11, 'not magnetic'),
    ask('care', 'How do I keep magnets safe?', 'Store them in pairs with unlike poles side by side and wood between them. Do not heat, drop or hammer them.', 13, 'Do not heat'),
    ask('shapes', 'What shapes can magnets be?', 'Bar, U-shaped, ring, disc, cylinder and ball. Every shape has two poles.', 18, 'many shapes')
  ];
  // Words in a question that lead to a prepared answer, checked in this order.
  const match = [
    [['non-magnetic', 'not pull'], 'non-magnetic'], [['make a compass', 'make compass', 'needle into'], 'make'], [['matsya', 'fish'], 'matsya'],
    [['material', 'iron', 'nickel', 'cobalt'], 'magnetic'], [['repel', 'repuls', 'push'], 'repel'], [['attract', 'unlike', 'pull each'], 'attract'],
    [['compass', 'direction', 'north-south'], 'compass'], [['through', 'wood', 'glass', 'cardboard'], 'through'],
    [['safe', 'store', 'care'], 'care'], [['shape'], 'shapes'], [['pole', 'break', 'broken'], 'poles'], [['magnet'], 'what-is-magnet']
  ];

  const onPage = x => modeOf(x.pdf) !== 'skip';
  const forces = at(8, 'Unlike poles');

  window.MAGNETS = {
    content: {
      title: { source: 'Exploring Magnets', target: 'Exploring Magnets' }, chapterId: 'ch4-magnets', sourceLanguage: 'en', targetLanguage: 'en',
      pages: PAGES, all,
      get paragraphs() { return PAGES.flatMap(shownOn); }
    },
    modeOf, shownOn,
    // Puts back the generated text after the teacher's edits.
    restore() { all.forEach(x => { x.sentences = x.original; }); },
    glossary: { terms },
    study: {
      get quiz() { return quiz.filter(onPage); },
      get flashcards() { return flashcards.filter(onPage); },
      summary: { text: summaryText, paragraphIds: [at(2, 'lodestones'), at(4, 'magnetic material'), at(5, 'only one pole'), at(6, 'giant magnet'), at(8, 'this is repulsion'), at(13, 'Do not heat')] },
      comparisonTables: [{ id: 't1', title: 'Pulled or not?', columns: ['Magnetic', 'Non-magnetic'], rows: [['Iron nail', 'Wooden ruler'], ['Nickel', 'Plastic bottle'], ['Cobalt', 'Glass marble']], paragraphIds: [at(4, 'nickel and cobalt')] }]
    },
    mindmap: { nodes },
    qa: { items: qa },
    figures, match,
    // Things the AI was unsure about, which the teacher must look at before publishing.
    checks: [
      ['pg8', 'Page 68 pictures', 'The two photos look alike. Check the words say what is different.'],
      ['q13', 'A question from the exercises', 'This was made from an exercise in the book. Check the answer.'],
      ['pg14', 'Shortened pages', 'Pages 74 to 77 are shortened because they hold questions and a project. Change any you want in full.']
    ],
    langs: [{ code: 'en', name: 'English', native: 'English', size: '5.8 MB' }, { code: 'hi', name: 'Hindi', native: 'हिन्दी', off: true }, { code: 'te', name: 'Telugu', native: 'తెలుగు', off: true }, { code: 'ta', name: 'Tamil', native: 'தமிழ்', off: true }],
    extra: {
      en: {
        steps: [],
        worked: ['Bring one end of a magnet near the bar.', 'Then bring the other end near the same spot.', 'If both ends pull it, it may be plain iron.', 'If one end pushes it away, the bar is a magnet.'],
        workedTitle: 'Is this bar a magnet?',
        sample: 'Unlike poles attract. This is a sample of the chapter text.',
        green: 'How can I make a compass?',
        follow: ['How does a compass work?', 'Which materials does a magnet pull?'],
        testQ: 'Your turn: what happens when a North pole meets a South pole?',
        classQ: 'Is steel magnetic?', classA: 'Most steel is mainly iron, so a magnet pulls it. Some stainless steel is not pulled. Try your spoons.',
        voiceQ: 'What are the poles of a magnet?',
        draft: 'Read page 69 again. Only a push away proves that both things are magnets.'
      }
    },
    testPid: forces, offlinePid: forces, toPractise: ['pole', 'repulsion'], weak: [at(5, 'only one pole'), forces], eq: false,
    size: '5.8 MB', audioDir: 'm/'
  };
})();
