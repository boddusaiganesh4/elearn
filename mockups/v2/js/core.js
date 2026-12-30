// What every screen of design B shares: icons, drawings, things that open over the page, and movement.
(function () {
  const B = window.B;
  const C = window.COVERS;
  const layer = document.getElementById('layer');
  const toaster = document.getElementById('toaster');
  const I = {
    search: '<circle cx="11" cy="11" r="7"/><path d="m16.500 16.500 4 4"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', tick: '<path d="m5 12 4 4 10-10"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', back: '<path d="M19 12H5M11 6l-6 6 6 6"/>', chev: '<path d="m7 10 5 5 5-5"/>', bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .900-1 1.700M12 17h.010"/>', sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19"/>',
    moon: '<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>', dots: '<path d="M5 12h.010M12 12h.010M19 12h.010"/>', plus: '<path d="M12 5v14M5 12h14"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 19V5"/>', chat: '<path d="M4 5h16v11H10l-5 4v-4H4z"/>', users: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 20a6 6 0 0 0-2-4"/>',
    up: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>', down: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>', eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    flag: '<path d="M5 21V4h13l-2.500 4L18 12H5"/>', lock: '<path d="M6 11h12v10H6z"/><path d="M8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3"/><path d="M7 14h10v7H7z"/>', copy: '<path d="M8 8h12v12H8z"/><path d="M16 8V4H4v12h4"/>', phone: '<path d="M7 3h10v18H7z"/><path d="M11 18h2"/>',
    sparkle: '<path d="M11 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/><path d="M19 16l1 2 2 1-2 1-1 2-1-2-2-1 2-1z"/>', mail: '<path d="M3 6h18v12H3z"/><path d="m3 7 9 6 9-6"/>', send: '<path d="M21 3 3 10l8 3 3 8z"/><path d="m11 13 10-10"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', redo: '<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>', bookmark: '<path d="M6 3h12v18l-6-4-6 4z"/>',
    pen: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>', grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.010M4 12h.010M4 18h.010"/>',
    panel: '<path d="M4 4h16v16H4zM9 4v16"/>', shield: '<path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="m9 12 2 2 4-4"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.100-1.200l2-1.500-2-3.400-2.300 1a7 7 0 0 0-2.100-1.200L14.200 3h-4.400l-.300 2.700a7 7 0 0 0-2.100 1.200l-2.300-1-2 3.400 2 1.500a7 7 0 0 0 0 2.400l-2 1.500 2 3.400 2.300-1a7 7 0 0 0 2.100 1.200l.300 2.700h4.400l.300-2.700a7 7 0 0 0 2.100-1.200l2.300 1 2-3.400-2-1.500c.100-.400.100-.800.100-1.200z"/>',
    out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>', warn: '<path d="M12 4 2 20h20z"/><path d="M12 10v4M12 17h.010"/>',
    pause: '<path d="M8 5v14M16 5v14"/>', link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>'
  };
  const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[n] || ''}</svg>`;
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const art = (name, cls = '') => `<span class="art ${cls}" aria-hidden="true">${C.draw(name)}</span>`;
  const colours = id => { const c = C.get(id); return `--cv-sky:${c.sky};--cv-sea:${c.sea};--cv-glow:${c.glow}`; };
  const cover = id => art(C.get(id).art);
  const hash = s => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
  const face = (name, size = '') => `<b class="face ${size}" style="--h:${hash(name)}" aria-hidden="true">${esc(name.split(' ').map(w => w[0]).join('').slice(0, 2))}</b>`;
  /** A student who asked something, without a name. */
  const anon = k => `<b class="face anon" style="--h:${(k * 97 + 200) % 360}" aria-hidden="true">${icon('users')}</b>`;

  // ---------------------------------------------------------------- movement
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'calm';
  /** Moves things from where they were to where they are after a change (sorting, filtering, clearing). */
  function flip(box, change) {
    const before = new Map([...(box()?.querySelectorAll('[data-key]') || [])].map(el => [el.dataset.key, el.getBoundingClientRect()]));
    change();
    if (calm()) return;
    box()?.querySelectorAll('[data-key]').forEach(el => {
      const was = before.get(el.dataset.key);
      if (!was) return el.animate([{ opacity: 0, scale: .94 }, { opacity: 1, scale: 1 }], { duration: 260, easing: 'ease-out' });
      const now = el.getBoundingClientRect();
      const dx = was.left - now.left, dy = was.top - now.top;
      if (dx || dy) el.animate([{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }
  function count(box, fresh) {
    box.querySelectorAll('[data-count]').forEach(el => {
      const to = Number(el.dataset.count);
      if (!fresh || calm()) { el.textContent = to; return; }
      const start = performance.now();
      const step = now => { const k = Math.min(1, (now - start) / 600); el.textContent = Math.round(to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  function confetti(x = innerWidth / 2, y = innerHeight / 3) {
    if (calm()) return;
    const colors = ['#ffd257', '#ff8b7a', '#7ee2b8', '#8fb4ff', '#d9a8ff'];
    for (let k = 0; k < 44; k++) {
      const bit = document.createElement('i');
      bit.className = 'confetti';
      bit.style.cssText = `left:${x}px;top:${y}px;background:${colors[k % 5]}`;
      document.body.appendChild(bit);
      const a = Math.random() * Math.PI * 2, v = 90 + Math.random() * 180;
      bit.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${Math.cos(a) * v}px,${Math.sin(a) * v + 180}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }], { duration: 900 + Math.random() * 500, easing: 'cubic-bezier(.15,.7,.4,1)' }).onfinish = () => bit.remove();
    }
  }

  // ---------------------------------------------------------------- things that open over the page
  let back = null;
  function shut() {
    const el = layer.firstElementChild;
    if (!el) return;
    el.classList.add('out');
    setTimeout(() => { if (layer.firstElementChild === el) layer.innerHTML = ''; }, calm() ? 0 : 170);
    back?.focus?.();
    back = null;
  }
  function open(html) {
    back = back || document.activeElement;
    layer.innerHTML = html;
    const f = layer.querySelector('[autofocus], .m-body input:not([type=checkbox]):not([type=radio]), .m-body textarea, [role=menuitem], footer button, header button');
    f?.focus();
  }
  const closer = `<button class="ib" data-act="shut" aria-label="Close">${icon('x')}</button>`;
  const modal = ({ title, sub = '', body, foot = '', size = '' }) => open(`<div class="veil" data-veil><div class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${closer}</header><div class="m-body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</div></div>`);
  const sheet = ({ title, sub = '', body, foot = '' }) => open(`<div class="veil right" data-veil><aside class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><header><div><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${closer}</header><div class="m-body">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}</aside></div>`);
  /** items: [icon, words, action, argument, 'danger'] */
  function menu(anchor, items, title = '') {
    const r = anchor.getBoundingClientRect();
    open(`<div class="veil clear" data-veil><div class="menu" role="menu">${title ? `<p>${title}</p>` : ''}${items.map(([ic, w, act, arg = '', tone = '']) => `<button role="menuitem" class="${tone}" data-act="${act}" data-arg="${esc(arg)}">${icon(ic)}${w}</button>`).join('')}</div></div>`);
    const m = layer.querySelector('.menu');
    const left = Math.min(Math.max(8, r.left), innerWidth - m.offsetWidth - 8);
    const below = r.bottom + 6 + m.offsetHeight < innerHeight;
    m.style.cssText = `left:${left}px;top:${below ? r.bottom + 6 : Math.max(8, r.top - m.offsetHeight - 6)}px;transform-origin:${r.left - left}px ${below ? 'top' : 'bottom'}`;
  }
  function toast(message, undo) {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = `${icon('tick')}<span>${message}</span>${undo ? '<button>Undo</button>' : ''}<i></i>`;
    toaster.appendChild(t);
    const gone = () => { t.classList.add('out'); setTimeout(() => t.remove(), 200); };
    if (undo) t.querySelector('button').onclick = () => { undo(); gone(); };
    setTimeout(gone, 4200);
    while (toaster.children.length > 3) toaster.firstElementChild.remove();
  }
  /** A question before something that cannot be undone. word: what has to be typed first. */
  function sure({ title, body, ok, word = '', type = 'text', hint = '', done, danger = true }) {
    const asks = word || type === 'password';
    modal({ title, size: 'small', body: `<p>${body}</p>${asks ? `<label class="field">${hint}<input id="sure-word" type="${type}" autocomplete="off"></label>` : ''}`,
      foot: `<button class="btn" data-act="shut">Cancel</button><button class="btn ${danger ? 'danger' : 'main'}" id="sure-go" data-act="sureGo" ${asks ? 'disabled' : ''}>${ok}</button>` });
    V.sureDone = done;
    const field = document.getElementById('sure-word');
    if (field) field.oninput = () => { document.getElementById('sure-go').disabled = type === 'password' ? !field.value : field.value.trim().toUpperCase() !== word.toUpperCase(); };
  }

  // ---------------------------------------------------------------- what the buttons do
  const ACT = {
    shut,
    say(words) { shut(); toast(words); },
    sureGo() { const f = V.sureDone; shut(); f?.(); },
    copy(words) { navigator.clipboard?.writeText(words).catch(() => {}); toast('Copied'); }
  };
  const ON = {};
  document.addEventListener('click', e => {
    if (e.target.matches('[data-veil]')) return shut();
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    if (el.tagName !== 'INPUT' && el.tagName !== 'SELECT') e.preventDefault();
    if (el.closest('.menu')) { layer.innerHTML = ''; back = null; }
    ACT[el.dataset.act]?.(el.dataset.arg, el, e);
  });
  // Typing is heard as it happens; lists and tick boxes when they change.
  const typed = el => el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'file'].includes(el.type));
  for (const kind of ['input', 'change']) document.addEventListener(kind, e => {
    const el = e.target.closest?.('[data-on]');
    if (el && (kind === 'input') === typed(el)) ON[el.dataset.on]?.(el.type === 'checkbox' ? el.checked : el.value, el);
  });

  const seg = (act, list, on, label = '') => `<div class="seg" role="group" aria-label="${label}">${list.map(([v, w]) => `<button data-act="${act}" data-arg="${v}" aria-pressed="${String(on) === String(v)}">${w}</button>`).join('')}</div>`;
  const pick = (on, list, value, label) => `<label class="pick"><span class="sr">${label}</span><select data-on="${on}">${list.map(([v, w]) => `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${w}</option>`).join('')}</select>${icon('chev')}</label>`;
  const finder = (on, value, words) => `<label class="finder">${icon('search')}<input type="search" data-on="${on}" id="find-${on}" placeholder="${words}" value="${esc(value)}" autocomplete="off" aria-label="${words}"></label>`;
  const empty = (drawing, title, words, action = '') => `<div class="empty">${art(drawing)}<h3>${title}</h3><p>${words}</p>${action}</div>`;
  const pager = (act, page, size, total) => {
    const last = Math.max(1, Math.ceil(total / size));
    return `<nav class="pager" aria-label="Pages"><span>${total ? (page - 1) * size + 1 : 0}–${Math.min(total, page * size)} of ${total}</span><button class="ib" data-act="${act}" data-arg="${page - 1}" ${page <= 1 ? 'disabled' : ''} aria-label="Previous page">${icon('back')}</button><button class="ib" data-act="${act}" data-arg="${page + 1}" ${page >= last ? 'disabled' : ''} aria-label="Next page">${icon('arrow')}</button></nav>`;
  };
  /** A drawing that looks like a QR code. The real one is made by the website. */
  const qr = () => {
    const eye = (x, y) => `<path d="M${x} ${y}h7v7h-7zM${x + 1} ${y + 1}v5h5v-5zM${x + 2} ${y + 2}h3v3h-3z"/>`;
    let cells = eye(0, 0) + eye(14, 0) + eye(0, 14);
    for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
      if ((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) continue;
      if ((x * 7 + y * 13 + x * y * 3) % 7 < 3) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
    }
    return `<svg class="qr" viewBox="-1 -1 23 23" role="img" aria-label="Sample QR code">${cells}</svg>`;
  };
  const csv = (name, rows) => {
    const url = URL.createObjectURL(new Blob([rows.map(r => r.map(x => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), { href: url, download: name }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Downloaded ${name}`);
  };

  const V = { B, C, I, icon, esc, art, colours, cover, face, anon, calm, flip, count, confetti, modal, sheet, menu, toast, sure, shut, ACT, ON, seg, pick, finder, empty, pager, qr, csv, layer, pages: {}, ST: {} };
  window.V = V;
})();
