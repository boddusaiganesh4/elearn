/**
 * Chapter covers, shared by the teacher's website and the student app. Each subject has its own set of drawings and
 * colours. A chapter is given one at random when its first file is uploaded, keeps it, and is shown with that one
 * everywhere. No drawing is picked from the chapter's title, so a random pick is never wrong for a chapter.
 * Light comes from the top left in every drawing: a base, a darker plane on the right, a light edge on the left.
 * Every drawing is original.
 */
const p = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const c = (x: number, y: number, r: number, fill: string, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`;
const line = (d: string, stroke: string, w: number, more = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
const box = (x: number, y: number, w: number, h: number, r: number, fill: string, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const svg = (body: string) => `<svg viewBox="0 0 240 240" aria-hidden="true" focusable="false">${body}</svg>`;

const petal = (turn: number, light: string, dark: string) => `<g transform="rotate(${turn} 120 190)">${p('M120 58q46 62 0 134-46-72 0-134z', light)}${p('M120 58q46 62 0 134 14-70 0-134z', dark)}</g>`;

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
  peaks: svg(p('M4 206l84-150 88 150z', '#27b0a6') + p('M88 56l88 150h-78q20-74-10-150z', '#12807c') + p('M88 56l30 51-18 12-14-14-16 16-14-8z', '#fff') + p('M92 206l70-114 74 114z', '#6fd9c6') + p('M162 92l74 114h-64q18-56-10-114z', '#27a095') + p('M162 92l24 37-16 8-12-12-14 12-8-4z', '#fff') + c(196, 46, 21, '#ffd257')),
  lotus: svg(`<ellipse cx="120" cy="200" rx="104" ry="20" fill="#2fa38c"/><ellipse cx="146" cy="203" rx="76" ry="15" fill="#1c7d6c"/>`
    + petal(-66, '#ff9ecb', '#ea6fab') + petal(66, '#f486ba', '#d95a99') + petal(-36, '#ffb9da', '#f58cc0') + petal(36, '#ffa9d1', '#ec78b3') + petal(0, '#ffdcee', '#ffb4d8') + c(120, 186, 14, '#ffd257') + line('M92 118q8-20 20-32', '#fff', 6, 'opacity=".8"')),
  leaf: svg(c(160, 78, 56, '#ffd257') + p('M160 134a56 56 0 0 0 44-90 64 64 0 0 1-60 86q8 4 16 4z', '#f0a31a') + p('M30 206Q14 84 176 66q12 142-116 140-12 0-18-4z', '#8fe07a') + p('M30 206Q84 122 176 66q12 142-116 140-12 0-18-4z', '#4fb65a')
    + line('M20 222Q74 134 152 90', '#e9ffdd', 8) + line('M76 152l-8-40M104 126l-6-34M84 144l44 4M112 118l36 0', '#e9ffdd', 5, 'opacity=".85"')),
  notes: svg('<g transform="rotate(-7 120 120)">' + p('M52 34h128q14 0 14 14v148q0 14-14 14H52z', '#fff') + p('M150 34h30q14 0 14 14v148q0 14-14 14h-58q40-70 28-176z', '#d6e2f4') + p('M52 34h26v176H52q-10 0-10-10V44q0-10 10-10z', '#19b3c4') + line('M34 62h26M34 98h26M34 134h26M34 170h26', '#0b5563', 8) + line('M98 78h70M98 104h70M98 130h44', '#7f95b8', 7) + '</g>'
    + '<g transform="rotate(38 176 172)">' + p('M166 96h24v88h-24z', '#ffc83d') + p('M180 96h10v88h-10z', '#e59a17') + p('M166 184h24l-12 26z', '#ffe9c9') + p('M173 200h10l-5 11z', '#4a3208') + p('M166 84h24v16h-24z', '#ff8b7a') + '</g>'),

  // new drawings, so that each subject has enough of its own
  atom: svg([0, 60, 120].map((a) => `<ellipse cx="120" cy="120" rx="104" ry="40" transform="rotate(${a} 120 120)" fill="none" stroke="#e9fbf4" stroke-width="9"/>`).join('')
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
  monument: svg(p('M26 196h188v22H26z', '#fff1d6') + p('M44 178h152v20H44z', '#f1d6a2') + [56, 93, 130, 167].map((x) => box(x, 104, 18, 76, 3, '#fff') + box(x + 11, 104, 7, 76, 2, '#f1d6a2')).join('')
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
};

export type ArtName = keyof typeof ART;
/** A drawing as SVG text. `key` keeps the globe's cut-out id unique when the same drawing is on a page twice. */
export const art = (name: ArtName, key = ''): string => (key ? ART[name].replaceAll('v-globe', `globe-${key}`) : ART[name]);

export interface CoverSet {
  art: ArtName[];
  /** sky, sea, glow */
  shades: [string, string, string][];
  /** Light text and edges on the sky. */
  light: string;
}

export const SETS = {
  science: { art: ['flask', 'lens', 'atom', 'microscope', 'bulb', 'telescope'], light: '#a9f0d4', shades: [['#0b7d63', '#04382d', '#ffd257'], ['#10699c', '#062c47', '#ffd257'], ['#557f1e', '#1f3506', '#ffe08a']] },
  biology: { art: ['leaf', 'sapling', 'microscope', 'butterfly', 'apple', 'lens'], light: '#a8e6ff', shades: [['#0c6f8f', '#04303f', '#ffd257'], ['#0b7d63', '#04382d', '#ffd257'], ['#4a7a26', '#1d3607', '#ffe08a']] },
  maths: { art: ['solids', 'dots', 'protractor', 'dice', 'ruler', 'compass'], light: '#c3d4ff', shades: [['#2b5be0', '#0c1d5e', '#ff9d6b'], ['#4648c9', '#17175a', '#ffb38a'], ['#1669b8', '#072b52', '#ffc98d']] },
  social: { art: ['globe', 'map', 'ship', 'peaks', 'monument', 'scroll'], light: '#ffd6ad', shades: [['#b04c0b', '#4b1d03', '#7fe0ef'], ['#8f5a14', '#3d2405', '#9fe9e0'], ['#a8362a', '#47100b', '#ffd6ad']] },
  english: { art: ['book', 'tortoise', 'boats', 'quill', 'bubbles', 'notes'], light: '#ffc9d8', shades: [['#bf2c59', '#520a27', '#ffd36b'], ['#a83277', '#480f33', '#ffd36b'], ['#b9432c', '#56160b', '#ffe08a']] },
  language: { art: ['lotus', 'lamp', 'book', 'tortoise', 'boats', 'quill'], light: '#dccbff', shades: [['#6d3fc4', '#28105a', '#ffc2dd'], ['#8a3aa8', '#391147', '#ffc2dd'], ['#4f46c4', '#1c175a', '#ffd6e8']] },
  general: { art: ['book', 'notes', 'bulb', 'laptop', 'globe', 'dots'], light: '#b9ceff', shades: [['#1f4fd8', '#0b1d5c', '#ffd257'], ['#4648c9', '#17175a', '#ffd257'], ['#0f6e8c', '#06303f', '#ffd257']] },
} satisfies Record<string, CoverSet>;

export type Group = keyof typeof SETS;

const RULES: [RegExp, Group][] = [
  [/math|algebra|geometr|arithmetic/i, 'maths'], [/social|histor|geograph|civic|politic|econom/i, 'social'], [/biolog|botan|zoolog/i, 'biology'],
  [/computer/i, 'general'], [/scien|physic|chemi|environment|evs/i, 'science'],
  [/hindi|telugu|tamil|kannada|marathi|urdu|sanskrit|bengali|malayalam|gujarati|punjabi|odia/i, 'language'], [/english|language|literature/i, 'english'],
];
export const groupOf = (subject: string): Group => RULES.find(([re]) => re.test(subject))?.[1] ?? 'general';

/** A cover as it is stored and sent: "science/atom/1" (set, drawing, shade). */
export type CoverId = string;
export interface Cover {
  id: CoverId;
  art: ArtName;
  sky: string;
  sea: string;
  light: string;
  glow: string;
}

export const allCovers = (group: Group): CoverId[] => SETS[group].art.flatMap((a) => SETS[group].shades.map((_, i) => `${group}/${a}/${i}`));

/** The colours and drawing of a saved cover, or null for a name that is not in the sets (from a newer version, say). */
export function coverFrom(id: string | undefined | null): Cover | null {
  const [group, name, shade] = (id ?? '').split('/');
  const set: CoverSet | undefined = Object.prototype.hasOwnProperty.call(SETS, group) ? SETS[group as Group] : undefined;
  const colours = set?.shades[Number(shade)];
  if (!set || !colours || !set.art.includes(name as ArtName)) return null;
  const [sky, sea, glow] = colours;
  return { id: id!, art: name as ArtName, sky, sea, glow, light: set.light };
}

const drawingIn = (id: CoverId) => id.split('/')[1];

/**
 * A random cover from the subject's set. `taken` holds the covers the other chapters of this class already have, oldest
 * first: the drawings used least come first, and never the drawing of the chapter just before if it can be helped.
 */
export function pickCover(subject: string, taken: CoverId[] = [], random: () => number = Math.random): CoverId {
  const group = groupOf(subject);
  const every = allCovers(group);
  const free = every.filter((id) => !taken.includes(id));
  const pool = free.length ? free : every;
  const uses = (id: CoverId) => taken.filter((t) => t.startsWith(`${group}/${drawingIn(id)}/`)).length;
  const least = Math.min(...pool.map(uses));
  const best = pool.filter((id) => uses(id) === least);
  const before = taken.length ? drawingIn(taken[taken.length - 1]) : '';
  const apart = best.filter((id) => drawingIn(id) !== before);
  const from = apart.length ? apart : best;
  return from[Math.floor(random() * from.length)];
}

/**
 * For a chapter published before covers were saved: the same one every time, worked out from its id, so the website and
 * the phone agree without the chapter being published again.
 */
export function fallbackCover(subject: string, chapterId: string): CoverId {
  const every = allCovers(groupOf(subject));
  let hash = 2166136261;
  for (let i = 0; i < chapterId.length; i++) hash = Math.imul(hash ^ chapterId.charCodeAt(i), 16777619);
  return every[(hash >>> 0) % every.length];
}

/** A drawing for a textbook chapter that is not published yet, so has no cover. */
export function waitingArt(subject: string, index: number): ArtName {
  const set: CoverSet = SETS[groupOf(subject)];
  return set.art[index % set.art.length];
}

/** The cover to show for a chapter: its saved one, else the one worked out from its id. */
export const coverFor = (saved: string | undefined | null, subject: string, chapterId: string): Cover =>
  coverFrom(saved) ?? coverFrom(fallbackCover(subject, chapterId))!;
