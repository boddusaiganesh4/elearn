// Drawings and icons for the app's own screens. The other drawings are the voice bubble's (js/voice-data.js):
// a subject or a chapter has the same drawing and colour everywhere. Every drawing is original.
(function () {
  const p = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
  const c = (x, y, r, fill, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
  const line = (d, stroke, w, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
  const svg = body => `<svg viewBox="0 0 240 240" aria-hidden="true">${body}</svg>`;
  const petal = (turn, light, dark) => `<g transform="rotate(${turn} 120 190)">${p('M120 58q46 62 0 134-46-72 0-134z', light)}${p('M120 58q46 62 0 134 14-70 0-134z', dark)}</g>`;

  const ART = Object.assign({}, window.VOICE.ART, {
    lotus: svg(`<ellipse cx="120" cy="200" rx="104" ry="20" fill="#2fa38c"/><ellipse cx="146" cy="203" rx="76" ry="15" fill="#1c7d6c"/>`
      + petal(-66, '#ff9ecb', '#ea6fab') + petal(66, '#f486ba', '#d95a99') + petal(-36, '#ffb9da', '#f58cc0') + petal(36, '#ffa9d1', '#ec78b3') + petal(0, '#ffdcee', '#ffb4d8') + c(120, 186, 14, '#ffd257') + line('M92 118q8-20 20-32', '#fff', 6, 'opacity=".8"')),
    leaf: svg(c(160, 78, 56, '#ffd257') + p('M160 134a56 56 0 0 0 44-90 64 64 0 0 1-60 86q8 4 16 4z', '#f0a31a') + p('M30 206Q14 84 176 66q12 142-116 140-12 0-18-4z', '#8fe07a') + p('M30 206Q84 122 176 66q12 142-116 140-12 0-18-4z', '#4fb65a')
      + line('M20 222Q74 134 152 90', '#e9ffdd', 8) + line('M76 152l-8-40M104 126l-6-34M84 144l44 4M112 118l36 0', '#e9ffdd', 5, 'opacity=".85"')),
    notes: svg('<g transform="rotate(-7 120 120)">' + p('M52 34h128q14 0 14 14v148q0 14-14 14H52z', '#fff') + p('M150 34h30q14 0 14 14v148q0 14-14 14h-58q40-70 28-176z', '#d6e2f4') + p('M52 34h26v176H52q-10 0-10-10V44q0-10 10-10z', '#19b3c4') + line('M34 62h26M34 98h26M34 134h26M34 170h26', '#0b5563', 8) + line('M98 78h70M98 104h70M98 130h44', '#7f95b8', 7) + '</g>'
      + '<g transform="rotate(38 176 172)">' + p('M166 96h24v88h-24z', '#ffc83d') + p('M180 96h10v88h-10z', '#e59a17') + p('M166 184h24l-12 26z', '#ffe9c9') + p('M173 200h10l-5 11z', '#4a3208') + p('M166 84h24v16h-24z', '#ff8b7a') + '</g>')
  });

  // Colours of each subject: the same ones the voice bubble uses, and three more for subjects it does not have.
  const from = n => { const s = window.VOICE.SUBJECTS.find(x => x.name === n); return { sky: s.sky, sea: s.sea, light: s.light, glow: s.accent, art: s.art }; };
  const LOOK = {
    sci: from('Science'), mat: from('Mathematics'), eng: from('English'), soc: from('Social Science'),
    hin: { sky: '#6d3fc4', sea: '#28105a', light: '#dccbff', glow: '#ffc2dd', art: 'lotus' },
    bio: { sky: '#0c6f8f', sea: '#04303f', light: '#a8e6ff', glow: '#ffd257', art: 'leaf' },
    app: { sky: '#1f4fd8', sea: '#0b1d5c', light: '#b9ceff', glow: '#ffd257', art: 'book' }
  };
  const CHAPTER_ART = { magnets: 'magnet', food: 'leaf', 'The Wonderful World of Science': 'lens', 'Diversity in the Living World': 'butterfly', 'Mindful Eating: A Path to a Healthy Body': 'apple', 'How plants make food': 'sapling' };

  let uid = 0;   // the globe's cut-out needs its own name each time it is drawn
  const draw = name => (ART[name] || ART.book).replace(/v-globe/g, () => 'g' + uid).replace(/^/, () => { uid++; return ''; });
  const look = id => { const l = LOOK[id] || LOOK.app; return `--sky:${l.sky};--sea:${l.sea};--light:${l.light};--glow:${l.glow}`; };
  window.LOOKS = { ART, LOOK, CHAPTER_ART, draw, look };

  Object.assign(window.ICONS, {
    more: 'M12 5.500h.010 M12 12h.010 M12 18.500h.010',
    pause: 'M8.500 5v14 M15.500 5v14',
    prev: 'M18 6l-8 6 8 6z M6 6v12',
    next: 'M6 6l8 6-8 6z M18 6v12',
    again: 'M20 11.500a8 8 0 1 0-2.400 6 M20.500 5v6.500h-6.500',
    bulb: 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.700 10.700c.700.600 1.200 1.300 1.200 2.300h5c0-1 .500-1.700 1.200-2.300A6 6 0 0 0 12 3z',
    down: 'M6 9l6 6 6-6',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7.500V12l3 2',
    sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M12 2.500v2 M12 19.500v2 M2.500 12h2 M19.500 12h2 M5.300 5.300l1.400 1.400 M17.300 17.300l1.400 1.400 M5.300 18.700l1.400-1.400 M17.300 6.700l1.400-1.400',
    moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z',
    subjects: 'M4 5h5v14H4z M9 7.500h5V19H9z M14.300 8.600l4.300-1.200 3 11-4.300 1.200z',
    phone: 'M7 3h10v18H7z M11 18h2'
  });
})();
