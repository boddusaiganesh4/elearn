// What the voice bubble can open: subjects, their chapters, a drawn object for each, and what a student may say.
// "Exploring Magnets" plays the chapter's own recordings. The other chapters are short samples written for this mockup,
// read by the computer's own voice. Titles are from the textbooks' contents lists, from memory.
(function () {
  const p = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const c = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const line = (d, stroke, w, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const svg = body => `<svg viewBox="0 0 240 240" aria-hidden="true">${body}</svg>`;

  // Light comes from the top left in every drawing: a base, a darker plane on the right, a light edge on the left.
  const ART = {
    flask: svg(p('M94 26h52v62l54 100q12 26-18 30H58q-30-4-18-30L94 88z', '#e9fbf4') + p('M62 146h116l22 42q12 26-18 30H58q-30-4-18-30z', '#ffc83d') + p('M150 146h28l22 42q12 26-18 30h-46q34-22 14-72z', '#f09a1a')
      + `<ellipse cx="120" cy="146" rx="58" ry="10" fill="#ffe08a"/>` + p('M82 16h76q10 0 10 10t-10 10H82q-10 0-10-10t10-10z', '#fff') + c(92, 178, 10, '#fff2c4') + c(128, 192, 7, '#fff2c4') + c(112, 122, 8, '#ffe08a') + c(132, 100, 5, '#ffe08a') + line('M92 100l-36 72', '#fff', 7, 'opacity=".9"')),
    lens: svg(line('M156 156l56 56', '#7a3b12', 32) + line('M154 152l52 52', '#e8793a', 20) + c(100, 100, 82, '#ffc83d') + p('M100 182a82 82 0 0 0 62-136 92 92 0 0 1-86 132q12 4 24 4z', '#ea9a14') + c(100, 100, 64, '#d5f6f0') + p('M100 164a64 64 0 0 0 50-104 80 80 0 0 1-70 100q10 4 20 4z', '#9fe0d8')
      + p('M100 138q-34-4-34-42 38-2 40 34 2-46 42-44 0 46-42 52v22h-6z', '#159a6c') + line('M54 92a48 48 0 0 1 28-36', '#fff', 9)),
    butterfly: svg(p('M116 116Q92 34 40 34q-38 10-20 58 14 34 96 34z', '#ff8b3d') + p('M124 116q24-82 76-82 38 10 20 58-14 34-96 34z', '#f4681c') + p('M116 126q-78 0-78 48 6 38 42 30 32-12 36-78z', '#ffc83d') + p('M124 126q78 0 78 48-6 38-42 30-32-12-36-78z', '#f0a31a')
      + c(52, 70, 15, '#fff3d6') + c(188, 70, 15, '#ffe2b0') + c(74, 172, 11, '#c9400d') + c(166, 172, 11, '#a93208') + p('M112 84q8-14 16 0l3 92q-11 22-22 0z', '#40210f') + c(120, 76, 13, '#40210f') + line('M114 66q-8-28-28-34M126 66q8-28 28-34', '#40210f', 5)),
    apple: svg(p('M120 78c-22-20-84-18-88 46-2 54 36 98 62 98 12 0 16-6 26-6s14 6 26 6c26 0 64-44 62-98-4-64-66-66-88-46z', '#e8392f') + p('M168 64c24 32 26 108-46 152 10 0 14 6 24 6 26 0 64-44 62-98-2-36-20-54-40-60z', '#b41f22') + line('M120 80q-2-34 14-54', '#5b3417', 10) + p('M130 50q14-36 60-32-8 42-60 32z', '#8fdc5c') + p('M130 50q30-8 60-32-8 42-60 32z', '#5fb737') + line('M58 116q2-28 24-34', '#ff9d8f', 11)),
    magnet: svg(p('M34 26h54v92a32 32 0 0 0 64 0V26h54v92a86 86 0 0 1-172 0z', '#ee3f36') + p('M178 26h28v92a86 86 0 0 1-104 84q76-16 76-90z', '#b8202a') + p('M34 26h54v44H34zM152 26h54v44h-54z', '#f2f5fa') + p('M180 26h26v44h-26zM70 26h18v44H70z', '#bcc6d6') + line('M50 84v36q2 34 26 52', '#ff938a', 10) + line('M104 40h8M100 22l8 6M136 40h-8M140 22l-8 6', '#ffe08a', 6)),
    ruler: svg(`<g transform="rotate(-32 120 120)">` + p('M6 82h228q6 0 6 6v64q0 6-6 6H6q-6 0-6-6V88q0-6 6-6z', '#ffc83d') + p('M0 136h240v16q0 6-6 6H6q-6 0-6-6z', '#e59a17') + line([18, 42, 66, 90, 114, 138, 162, 186, 210].map((x, i) => `M${x} 86v${i % 2 ? 16 : 30}`).join(''), '#5d3a05', 5) + line('M10 90h220', '#ffe9a8', 4) + '</g>'),
    solids: svg(p('M96 60l76 40v88l-76 40-76-40v-88z', '#ff8f5e') + p('M96 60l76 40-76 40-76-40z', '#ffc4a3') + p('M172 100v88l-76 40v-88z', '#dd5c2a') + c(174, 74, 50, '#ffe08a') + p('M174 124a50 50 0 0 0 36-84 62 62 0 0 1-56 80q10 4 20 4z', '#f0ad2c') + `<ellipse cx="156" cy="54" rx="15" ry="9" transform="rotate(-38 156 54)" fill="#fff8e2"/>`),
    dots: svg([[120, 46], [92, 94], [148, 94], [64, 142], [120, 142], [176, 142], [36, 190], [92, 190], [148, 190], [204, 190]].map(([x, y], i) => c(x, y, 24, i % 3 === 0 ? '#ffd257' : i % 3 === 1 ? '#ff9d6b' : '#fff') + p(`M${x} ${y + 24}a24 24 0 0 0 17-41 30 30 0 0 1-27 39q5 2 10 2z`, i % 3 === 0 ? '#e8a61d' : i % 3 === 1 ? '#e36a33' : '#c9d6f7')).join('')),
    protractor: svg(p('M14 176a106 106 0 0 1 212 0v14H14z', '#fff1c9') + p('M190 98a106 106 0 0 1 36 78v14H120z', '#ffd98a') + p('M78 176a42 42 0 0 1 84 0z', '#2b5be0') + line(Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (i + 1) / 12, r = i % 3 === 2 ? 78 : 88; return `M${(120 - Math.cos(a) * 98).toFixed(1)} ${(176 - Math.sin(a) * 98).toFixed(1)}L${(120 - Math.cos(a) * r).toFixed(1)} ${(176 - Math.sin(a) * r).toFixed(1)}`; }).join(''), '#6d4a10', 5) + line('M120 176L186 62M120 176h100', '#ff6b35', 9) + c(120, 176, 9, '#ff6b35')),
    dice: svg(p('M112 34l86 44v92l-86 46-86-46V78z', '#fff') + p('M112 34l86 44-86 44-86-44z', '#fff6ea') + p('M198 78v92l-86 46v-94z', '#c9d6f7') + `<ellipse cx="112" cy="78" rx="15" ry="8" fill="#ff6b35"/>` + [[50, 114], [88, 134], [50, 158], [88, 178]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="11" fill="#1d3fae"/>`).join('') + [[134, 180], [155, 146], [176, 112]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="11" fill="#1d3fae"/>`).join('')),
    book: svg(p('M12 70l108 26 108-26v124l-108 28L12 194z', '#ffc83d') + p('M120 96l108-26v124l-108 28z', '#e59a17') + p('M24 48q60-10 96 26v132q-36-32-96-24z', '#fff') + p('M216 48q-60-10-96 26v132q36-32 96-24z', '#ffe1e9') + line('M44 80q30 0 56 18M44 106q30 0 56 18M44 132q30 0 56 18', '#d9728f', 6) + line('M196 80q-30 0-56 18M196 106q-30 0-56 18', '#c2557a', 6)),
    tortoise: svg(p('M190 118q36-24 44 8 2 26-40 30z', '#a6e07a') + p('M46 158h38v34q-20 12-36 0zM150 158h38v34q-18 12-36 0z', '#7cc354') + p('M26 162q-4-104 90-108 92 4 88 108z', '#1fa58a') + p('M150 64q56 22 54 98h-42q14-52-12-98z', '#117765') + p('M92 76h46l22 34-22 34H92l-22-34z', '#8fe6cb') + line('M20 164h188', '#ffd257', 15) + c(214, 122, 6, '#24320f') + line('M48 122q8-26 28-40', '#b4f5e1', 7)),
    boats: svg(p('M14 142h114l-24 46H40z', '#fff') + p('M71 78l40 64H31z', '#fff7fa') + p('M71 78l40 64H71z', '#ffc3d3') + p('M71 142h57l-24 46H71z', '#ffdce6') + p('M112 118h114l-24 46h-64z', '#ffe08a') + p('M169 54l40 64h-80z', '#fff0bd') + p('M169 54l40 64h-40z', '#f3b63a') + p('M169 118h57l-24 46h-33z', '#ffcb52')),
    sapling: svg(line('M120 150q-4-54 4-96', '#3f8f3a', 11) + p('M122 104q-70 6-80-54 72-10 80 54z', '#9deb8b') + p('M122 104q-28-46-80-54 72-10 80 54z', '#6fce66') + p('M124 74q2-58 76-56-2 60-76 56z', '#c6f7a4') + p('M124 74q34-40 76-56-2 60-76 56z', '#7fd66b') + p('M62 146h116l-14 76H76z', '#ffc83d') + p('M140 146h38l-14 76h-36z', '#e08f16') + p('M54 134h132q6 0 6 6v14H48v-14q0-6 6-6z', '#ffe08a')),
    globe: svg('<clipPath id="v-globe"><circle cx="120" cy="120" r="98"/></clipPath>' + c(120, 120, 98, '#38b6e8') + p('M52 60q34-34 72-36-4 26-30 30t-14 30-34 26-20 12q2-40 26-62zM88 122q40-8 46 22t-20 40-14 30q-22-10-20-40t8-52zM150 84q26-22 52-14 18 30 16 60-32 12-46-8t-22-38z', '#a8e36f', 'clip-path="url(#v-globe)"') + p('M120 218a98 98 0 0 0 66-170 116 116 0 0 1-100 164q16 6 34 6z', '#0a4a6e', 'opacity=".34"') + line('M46 96a80 80 0 0 1 32-44', '#dff6ff', 9)),
    map: svg(p('M12 98l70-24 76 24 70-24v120l-70 24-76-24-70 24z', '#fff1d6') + p('M82 74l76 24v120l-76-24z', '#f1d6a2') + line('M30 176q30-30 56-10t50 6 66-44', '#ff8a3d', 7, 'stroke-dasharray="2 15"') + p('M136 14c-38 0-56 28-50 58 6 28 34 44 50 80 16-36 44-52 50-80 6-30-12-58-50-58z', '#19b3c4') + p('M136 14c38 0 56 28 50 58-6 28-34 44-50 80-2-40 46-80 0-138z', '#0c7e92') + c(136, 66, 21, '#fff')),
    ship: svg(p('M22 158h196l-32 54H56z', '#19b3c4') + p('M150 158h68l-32 54h-60q26-20 24-54z', '#0c7e92') + line('M118 22v136', '#6b3b14', 9) + p('M108 34v110H30q62-34 78-110z', '#fff') + p('M130 24q76 44 78 120h-78z', '#ffe9c9') + p('M160 48q46 44 48 96h-42q8-54-6-96z', '#ffc98d') + p('M118 14h42l-12 11 12 11h-42z', '#ffd257')),
    peaks: svg(p('M4 206l84-150 88 150z', '#27b0a6') + p('M88 56l88 150h-78q20-74-10-150z', '#12807c') + p('M88 56l30 51-18 12-14-14-16 16-14-8z', '#fff') + p('M92 206l70-114 74 114z', '#6fd9c6') + p('M162 92l74 114h-64q18-56-10-114z', '#27a095') + p('M162 92l24 37-16 8-12-12-14 12-8-4z', '#fff') + c(196, 46, 21, '#ffd257'))
  };

  const ch = (title, art, lines, qa) => ({ title, art, lines, qa });
  const SUBJECTS = [
    { name: 'Science', book: 'Curiosity', art: 'flask', sky: '#0b7d63', alt: '#14707f', sea: '#04382d', light: '#a9f0d4', accent: '#ffd257', chapters: [
      ch('The Wonderful World of Science', 'lens', ['Science begins with a question.', 'You look closely, you make a guess, and then you test it.', 'If the test surprises you, you ask a better question.'],
        ['How does science begin?', ['begin', 'start', 'question', 'science'], 'Science begins with a question. You look closely, make a guess, and test it.']),
      ch('Diversity in the Living World', 'butterfly', ['Look around a garden and count the kinds of living things.', 'Some plants are tall trees, and some are soft grass.', 'We sort living things into groups by what is alike in them.'],
        ['Why do we group living things?', ['group', 'sort', 'living', 'kinds'], 'We group living things by what is alike in them, so they are easier to study.']),
      ch('Mindful Eating', 'apple', ['Food gives your body energy, and helps it grow and stay well.', 'No single food has everything, so we eat many kinds.', 'A plate with grains, pulses, vegetables and fruit is a good start.'],
        ['Why should I eat many kinds of food?', ['food', 'eat', 'energy', 'plate'], 'No single food has everything your body needs, so eating many kinds keeps you well.']),
      Object.assign(ch('Exploring Magnets', 'magnet'), { real: 'magnets' }),
      Object.assign(ch('Measurement of Length and Motion', 'ruler', ['People once measured with hands and feet.', 'Hands are different sizes, so the answers did not match.', 'Now everyone uses the same units, such as the metre.'],
        ['Why do we use the metre?', ['metre', 'unit', 'measure'], 'Hands and feet are different sizes. The metre is the same for everyone, so answers match.']), { away: true })
    ] },
    { name: 'Mathematics', book: 'Ganita Prakash', art: 'solids', sky: '#2b5be0', alt: '#4648c9', sea: '#0c1d5e', light: '#c3d4ff', accent: '#ff9d6b', chapters: [
      ch('Patterns in Mathematics', 'dots', ['A pattern is something that follows a rule.', 'One, three, six, ten. Each time, we add one more than before.', 'These are called triangular numbers, because their dots make triangles.'],
        ['What are triangular numbers?', ['triang', 'pattern', 'dots'], 'They are numbers whose dots make triangles: one, three, six, ten, and so on.']),
      ch('Lines and Angles', 'protractor', ['A line goes on for ever in both directions.', 'When two rays start at the same point, they make an angle.', 'A square corner is an angle of ninety degrees.'],
        ['What is an angle?', ['angle', 'degree', 'ray', 'corner'], 'An angle is made when two rays start at the same point. A square corner is ninety degrees.']),
      ch('Number Play', 'dice', ['Numbers can be played with like toys.', 'Take a number, turn it around, and add the two together.', 'Often you get a number that reads the same both ways.'],
        ['What is a palindrome?', ['palindrome', 'same both', 'turn'], 'It is a number that reads the same from both ends, such as one two one.'])
    ] },
    { name: 'English', book: 'Poorvi', art: 'book', sky: '#bf2c59', alt: '#a83277', sea: '#520a27', light: '#ffc9d8', accent: '#ffd36b', chapters: [
      ch('Fables and Folk Tales', 'tortoise', ['A fable is a short story that teaches something.', 'The animals in it speak and think like people.', 'At the end you find the lesson, called the moral.'],
        ['What is a moral?', ['moral', 'lesson', 'fable'], 'The moral is the lesson that a story teaches, usually at the end.']),
      ch('Friendship', 'boats', ['A good friend listens before giving advice.', 'Friends may disagree and still care about each other.', 'Small kindnesses are what we remember longest.'],
        ['What makes a good friend?', ['friend', 'kind', 'listen'], 'The chapter says a good friend listens before giving advice.']),
      ch('Nurturing Nature', 'sapling', ['A seed needs soil, water, light and patience.', 'When you plant a tree, you give shade to someone you may never meet.', 'Looking after nature begins with one small thing each day.'],
        ['What does a seed need?', ['seed', 'plant', 'tree', 'need'], 'A seed needs soil, water, light and patience.'])
    ] },
    { name: 'Social Science', book: 'Exploring Society', art: 'globe', sky: '#b04c0b', alt: '#99581a', sea: '#4b1d03', light: '#ffd6ad', accent: '#7fe0ef', chapters: [
      ch('Locating Places on the Earth', 'map', ['A map is a drawing of a place, seen from above.', 'The scale tells you how far apart things really are.', 'Lines of latitude and longitude give every place an address.'],
        ['What is a scale?', ['scale', 'far', 'map'], 'The scale on a map tells you how far apart things really are.']),
      ch('Oceans and Continents', 'ship', ['Most of the Earth is covered by water.', 'The great stretches of land are called continents.', 'Oceans join them, and carry ships, fish and weather between them.'],
        ['What is a continent?', ['continent', 'land'], 'A continent is one of the great stretches of land on the Earth.']),
      ch('Landforms and Life', 'peaks', ['Mountains, plateaus and plains are the three main landforms.', 'Rivers begin in the mountains and spread soil over the plains.', 'How people live depends a great deal on the land.'],
        ['What are the main landforms?', ['landform', 'mountain', 'plain', 'plateau'], 'The three main landforms are mountains, plateaus and plains.'])
    ] }
  ];
  SUBJECTS.forEach((s, si) => s.chapters.forEach((x, i) => Object.assign(x, { n: i + 1, id: x.real || `s${si}c${i}` })));

  window.VOICE = { SUBJECTS, ART };
})();
