// Chapter covers. Each subject has its own set of drawings and colours. When a chapter is uploaded eLearn picks one at
// random, keeps it with the chapter, and every screen (website and phone) shows that same one.
// No drawing names a topic, so a random pick is never wrong for a chapter. Every drawing is original.
(function () {
  const p = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const c = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const line = (d, stroke, w, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const box = (x, y, w, h, r, fill, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
  const svg = body => `<svg viewBox="0 0 240 240" aria-hidden="true">${body}</svg>`;
  const petal = (turn, light, dark) => `<g transform="rotate(${turn} 120 190)">${p('M120 58q46 62 0 134-46-72 0-134z', light)}${p('M120 58q46 62 0 134 14-70 0-134z', dark)}</g>`;

  const ART = Object.assign({}, window.VOICE.ART, {
    // three of the app's own drawings the voice mockup does not carry
    lotus: svg(`<ellipse cx="120" cy="200" rx="104" ry="20" fill="#2fa38c"/><ellipse cx="146" cy="203" rx="76" ry="15" fill="#1c7d6c"/>`
      + petal(-66, '#ff9ecb', '#ea6fab') + petal(66, '#f486ba', '#d95a99') + petal(-36, '#ffb9da', '#f58cc0') + petal(36, '#ffa9d1', '#ec78b3') + petal(0, '#ffdcee', '#ffb4d8') + c(120, 186, 14, '#ffd257') + line('M92 118q8-20 20-32', '#fff', 6, 'opacity=".8"')),
    leaf: svg(c(160, 78, 56, '#ffd257') + p('M160 134a56 56 0 0 0 44-90 64 64 0 0 1-60 86q8 4 16 4z', '#f0a31a') + p('M30 206Q14 84 176 66q12 142-116 140-12 0-18-4z', '#8fe07a') + p('M30 206Q84 122 176 66q12 142-116 140-12 0-18-4z', '#4fb65a')
      + line('M20 222Q74 134 152 90', '#e9ffdd', 8) + line('M76 152l-8-40M104 126l-6-34M84 144l44 4M112 118l36 0', '#e9ffdd', 5, 'opacity=".85"')),
    notes: svg('<g transform="rotate(-7 120 120)">' + p('M52 34h128q14 0 14 14v148q0 14-14 14H52z', '#fff') + p('M150 34h30q14 0 14 14v148q0 14-14 14h-58q40-70 28-176z', '#d6e2f4') + p('M52 34h26v176H52q-10 0-10-10V44q0-10 10-10z', '#19b3c4') + line('M34 62h26M34 98h26M34 134h26M34 170h26', '#0b5563', 8) + line('M98 78h70M98 104h70M98 130h44', '#7f95b8', 7) + '</g>'
      + '<g transform="rotate(38 176 172)">' + p('M166 96h24v88h-24z', '#ffc83d') + p('M180 96h10v88h-10z', '#e59a17') + p('M166 184h24l-12 26z', '#ffe9c9') + p('M173 200h10l-5 11z', '#4a3208') + p('M166 84h24v16h-24z', '#ff8b7a') + '</g>'),

    // new drawings, so that each subject has enough of its own
    atom: svg([0, 60, 120].map(a => `<ellipse cx="120" cy="120" rx="104" ry="40" transform="rotate(${a} 120 120)" fill="none" stroke="#e9fbf4" stroke-width="9"/>`).join('')
      + c(120, 120, 34, '#ffc83d') + p('M120 154a34 34 0 0 0 22-60 40 40 0 0 1-36 56q6 4 14 4z', '#f09a1a') + c(108, 108, 9, '#ffe08a') + c(224, 120, 15, '#ff8b7a') + c(68, 30, 15, '#7ee2b8') + c(68, 210, 15, '#ffd257')),
    microscope: svg(p('M40 194h160q14 0 14 14v10H26v-10q0-14 14-14z', '#ffc83d') + p('M140 194h60q14 0 14 14v10h-74z', '#e59a17')
      + p('M134 52q70 28 68 96-2 34-28 48h-46q44-18 46-60 2-42-54-58z', '#e9fbf4') + p('M172 76q32 30 30 72-2 34-28 48h-18q34-20 34-60 0-34-18-60z', '#bfe3da')
      + '<g transform="rotate(-28 104 86)">' + box(84, 30, 44, 104, 9, '#38b6e8') + box(110, 30, 18, 104, 7, '#1b8fc2') + box(90, 10, 32, 24, 5, '#2b3a55') + box(94, 132, 24, 22, 4, '#2b3a55') + line('M93 42v78', '#bdeafd', 5) + '</g>'
      + box(46, 162, 108, 16, 8, '#2b3a55') + c(176, 140, 18, '#ff8b7a') + c(176, 140, 7, '#fff')),
    bulb: svg(line('M120 14V2M42 46l-16-12M198 46l16-12M26 108H8M214 108h18', '#ffe08a', 9)
      + p('M120 26a70 70 0 0 1 42 126q-12 10-12 24H90q0-14-12-24a70 70 0 0 1 42-126z', '#ffd257') + p('M120 26a70 70 0 0 1 42 126q-12 10-12 24h-22q2-18 16-32 24-24 18-60-6-40-42-58z', '#f0a31a')
      + line('M100 176v-44l-12-20 16 8 16-14 16 14 16-8-12 20v44', '#a86a08', 6) + box(86, 176, 68, 16, 6, '#e9eef8') + box(90, 194, 60, 16, 6, '#c3cde0') + p('M104 212h32q-4 16-16 16t-16-16z', '#7f8cab') + line('M70 90q6-28 30-40', '#fff6d0', 8)),
    telescope: svg(line('M116 130L70 222M116 130l48 92M116 130v92', '#7a3b12', 11)
      + '<g transform="rotate(-27 116 104)">' + box(40, 80, 146, 48, 10, '#38b6e8') + box(40, 106, 146, 22, 8, '#1b8fc2') + box(176, 70, 40, 68, 9, '#ffc83d') + box(196, 70, 20, 68, 8, '#e59a17') + box(20, 90, 26, 28, 6, '#2b3a55') + line('M52 90h110', '#bdeafd', 6) + '</g>'
      + c(116, 118, 17, '#e9fbf4') + c(116, 118, 7, '#2b3a55') + p('M52 18l6 17 17 6-17 6-6 17-6-17-17-6 17-6z', '#ffe08a') + c(108, 26, 6, '#fff') + c(214, 190, 5, '#fff')),
    compass: svg(line('M34 208q86 40 172 0', '#ffd257', 8, 'stroke-dasharray="2 18"') + line('M120 58L68 188', '#e9fbf4', 19) + line('M120 58l52 130', '#c9d6f7', 19) + line('M92 128h56', '#8d9bbd', 9)
      + p('M59 182l18 8-22 30z', '#ffc83d') + p('M58 207l8 4-11 9z', '#40210f') + p('M163 190l18-8 4 38z', '#40516f') + c(120, 56, 25, '#ff8b7a') + p('M120 81a25 25 0 0 0 18-42 30 30 0 0 1-28 40q4 2 10 2z', '#e2604f') + c(120, 56, 9, '#fff') + line('M120 30V14', '#c9d6f7', 14)),
    monument: svg(p('M26 196h188v22H26z', '#fff1d6') + p('M44 178h152v20H44z', '#f1d6a2') + [56, 93, 130, 167].map(x => box(x, 104, 18, 76, 3, '#fff') + box(x + 11, 104, 7, 76, 2, '#f1d6a2')).join('')
      + box(40, 86, 160, 20, 5, '#ffc83d') + p('M120 86h80v20h-80z', '#e59a17') + p('M56 86q0-60 64-60t64 60z', '#19b3c4') + p('M120 26q64 0 64 60h-36q6-44-28-60z', '#0c7e92') + line('M120 26V10', '#ffd257', 9) + c(120, 9, 8, '#ffd257') + line('M74 68q8-22 28-30', '#bdf0f7', 7)),
    scroll: svg(box(52, 40, 140, 160, 0, '#fff1d6') + box(150, 40, 42, 160, 0, '#f1d6a2') + box(34, 22, 176, 32, 16, '#e8a04a') + box(34, 186, 176, 32, 16, '#e8a04a') + box(140, 22, 70, 32, 16, '#c57f2b') + box(140, 186, 70, 32, 16, '#c57f2b')
      + line('M76 82h88M76 106h88M76 130h66M76 154h44', '#a8824f', 8) + c(164, 156, 21, '#e8392f') + p('M150 170l-6 26 16-9 9 14 5-27z', '#b41f22') + c(164, 156, 9, '#ff9d8f')),
    quill: svg(p('M214 16Q112 30 80 148l20 12q96-22 114-144z', '#fff') + p('M214 16Q160 82 100 160q96-22 114-144z', '#ffc3d3') + line('M206 24Q118 102 82 190', '#c2557a', 7) + line('M168 52l-6 34M134 86l-4 34M158 92l32-4M128 122l30-2', '#c2557a', 4, 'opacity=".7"')
      + p('M46 170h88l14 44q3 12-11 12H43q-14 0-11-12z', '#2b3a55') + p('M104 170h30l14 44q3 12-11 12h-30q8-30-3-56z', '#19233a') + box(60, 150, 60, 24, 7, '#c9d6f7') + line('M50 190h28', '#7f95c8', 7)),
    bubbles: svg(p('M28 34h128q14 0 14 14v70q0 14-14 14H88l-40 36 6-36H28q-14 0-14-14V48q0-14 14-14z', '#fff') + line('M44 66h94M44 92h66', '#d9728f', 8)
      + p('M108 102h106q14 0 14 14v60q0 14-14 14h-14l6 32-38-32h-60q-14 0-14-14v-60q0-14 14-14z', '#ffd257') + p('M186 102h28q14 0 14 14v60q0 14-14 14h-14l6 32-38-32h-6q30-34 24-88z', '#f0a31a') + c(130, 148, 9, '#7a4a05') + c(160, 148, 9, '#7a4a05') + c(190, 148, 9, '#7a4a05')),
    lamp: svg(c(120, 80, 62, '#ffe08a', 'opacity=".25"') + p('M120 22q42 52 0 98-42-46 0-98z', '#ffd257') + p('M120 62q20 28 0 54-20-26 0-54z', '#ff8b3d') + p('M28 134h184q-8 68-92 68T28 134z', '#e8793a') + p('M120 202q76-4 92-68h-42q-6 50-50 68z', '#b8521f')
      + `<ellipse cx="120" cy="134" rx="92" ry="17" fill="#ffc8a0"/><ellipse cx="120" cy="134" rx="62" ry="9" fill="#8a3d14"/>` + line('M120 134v-18', '#40210f', 7) + p('M84 202h72l12 22H72z', '#ffc83d') + line('M50 158q10 20 34 28', '#ffd0ae', 7)),
    laptop: svg(box(42, 36, 156, 118, 12, '#2b3a55') + box(54, 48, 132, 94, 5, '#38b6e8') + p('M132 48h54v94H86q52-30 46-94z', '#1b8fc2') + line('M72 72h44M84 92h58M84 112h36M72 130h52', '#fff', 8) + c(150, 72, 8, '#ffd257')
      + p('M14 162h212l-12 28q-3 6-10 6H36q-7 0-10-6z', '#e9eef8') + p('M128 162h98l-12 28q-3 6-10 6h-90z', '#c3cde0') + box(96, 162, 48, 9, 4, '#8d9bbd'))
  });

  // the sets: the drawings a subject can be given, and three shades of its own colour
  const SETS = {
    science: { name: 'Science', art: ['flask', 'lens', 'atom', 'microscope', 'bulb', 'telescope'], shades: [['#0b7d63', '#04382d', '#ffd257'], ['#10699c', '#062c47', '#ffd257'], ['#557f1e', '#1f3506', '#ffe08a']] },
    biology: { name: 'Biology', art: ['leaf', 'sapling', 'microscope', 'butterfly', 'apple', 'lens'], shades: [['#0c6f8f', '#04303f', '#ffd257'], ['#0b7d63', '#04382d', '#ffd257'], ['#4a7a26', '#1d3607', '#ffe08a']] },
    maths: { name: 'Mathematics', art: ['solids', 'dots', 'protractor', 'dice', 'ruler', 'compass'], shades: [['#2b5be0', '#0c1d5e', '#ff9d6b'], ['#4648c9', '#17175a', '#ffb38a'], ['#1669b8', '#072b52', '#ffc98d']] },
    social: { name: 'Social Science', art: ['globe', 'map', 'ship', 'peaks', 'monument', 'scroll'], shades: [['#b04c0b', '#4b1d03', '#7fe0ef'], ['#8f5a14', '#3d2405', '#9fe9e0'], ['#a8362a', '#47100b', '#ffd6ad']] },
    english: { name: 'English', art: ['book', 'tortoise', 'boats', 'quill', 'bubbles', 'notes'], shades: [['#bf2c59', '#520a27', '#ffd36b'], ['#a83277', '#480f33', '#ffd36b'], ['#b9432c', '#56160b', '#ffe08a']] },
    language: { name: 'Hindi, Telugu, Kannada', art: ['lotus', 'lamp', 'book', 'tortoise', 'boats', 'quill'], shades: [['#6d3fc4', '#28105a', '#ffc2dd'], ['#8a3aa8', '#391147', '#ffc2dd'], ['#4f46c4', '#1c175a', '#ffd6e8']] },
    general: { name: 'Any other subject', art: ['book', 'notes', 'bulb', 'laptop', 'globe', 'dots'], shades: [['#1f4fd8', '#0b1d5c', '#ffd257'], ['#4648c9', '#17175a', '#ffd257'], ['#0f6e8c', '#06303f', '#ffd257']] }
  };
  // the same rules as the student app (lib/look.ts), with computers no longer counted as science
  const RULES = [[/math|algebra|geometr|arithmetic/i, 'maths'], [/social|histor|geograph|civic|politic|econom/i, 'social'], [/biolog|botan|zoolog/i, 'biology'], [/computer/i, 'general'],
    [/scien|physic|chemi|environment|evs/i, 'science'], [/hindi|telugu|tamil|kannada|marathi|urdu|sanskrit|bengali|malayalam|gujarati|punjabi|odia/i, 'language'], [/english|language|literature/i, 'english']];
  const groupOf = subject => RULES.find(([re]) => re.test(subject))?.[1] || 'general';

  /** A cover from its saved name, for example "science/atom/1". */
  function get(id) {
    const [group, art, shade] = id.split('/');
    const [sky, sea, glow] = SETS[group].shades[Number(shade)];
    return { id, group, art, sky, sea, glow };
  }
  const all = group => SETS[group].art.flatMap(a => SETS[group].shades.map((_, i) => `${group}/${a}/${i}`));
  /**
   * A random cover from the subject's set. `taken` holds the covers the other chapters of this subject already have, in
   * order: the drawings used least come first, and never the same drawing as the chapter just before if it can be helped.
   */
  function pick(subject, taken = []) {
    const group = groupOf(subject);
    const free = all(group).filter(id => !taken.includes(id));
    const pool = free.length ? free : all(group);
    const uses = id => taken.filter(t => t.startsWith(`${group}/${id.split('/')[1]}/`)).length;
    const least = Math.min(...pool.map(uses));
    const best = pool.filter(id => uses(id) === least);
    const before = taken[taken.length - 1]?.split('/')[1];
    const apart = best.filter(id => id.split('/')[1] !== before);
    const from = apart.length ? apart : best;
    return from[Math.floor(Math.random() * from.length)];
  }

  let n = 0;
  /** A drawing ready to put on the page: the globe's cut-out needs an id of its own each time. */
  const draw = name => (ART[name] || ART.book).replaceAll('v-globe', `globe-${++n}`);

  window.COVERS = { ART, SETS, groupOf, get, all, pick, draw };
})();
