// The school admin's pages: people and site messages.
(function () {
  const V = window.V;
  const { B, icon, esc, face, ST, ACT, ON, seg, pick, finder, empty, pager } = V;
  const { CLASSES, PEOPLE, INBOX, mail } = B;
  const ROLES = ['Teacher', 'Reviewer', 'Student', 'Admin'];

  const P = ST.people = { view: 'all', find: '', role: '', cls: '', status: '', sort: 'name', down: false, page: 1, size: 10, picked: new Set(), log: 'all' };
  const inView = p => P.view === 'staff' ? p.role !== 'Student' : P.view === 'students' ? p.role === 'Student' : P.view === 'waiting' ? p.status === 'To verify' : true;
  const order = { name: (a, b) => a.name.localeCompare(b.name), role: (a, b) => a.role.localeCompare(b.role), last: (a, b) => a.last.localeCompare(b.last), made: (a, b) => a.made - b.made };
  const shown = () => PEOPLE.filter(p => inView(p) && (!P.find || `${p.name} ${p.email}`.toLowerCase().includes(P.find.toLowerCase())) && (!P.role || p.role === P.role) && (!P.cls || p.classes.includes(P.cls)) && (!P.status || p.status === P.status))
    .sort((a, b) => order[P.sort](a, b) * (P.down ? -1 : 1));
  const tone = s => s === 'Active' ? 'ok' : s === 'To verify' ? 'warn' : 'bad';
  function table() {
    const list = shown();
    if (!list.length) return empty('lens', P.view === 'waiting' ? 'Nobody is waiting' : 'No one matches', P.view === 'waiting' ? 'New staff sign-ups show up here.' : 'Try another word, or clear the filters.', P.view === 'waiting' ? '' : '<button class="btn" data-act="pclear">Clear filters</button>');
    P.page = Math.min(P.page, Math.ceil(list.length / P.size));
    const page = list.slice((P.page - 1) * P.size, P.page * P.size);
    const th = (by, w, cls = '') => `<th class="${cls}" aria-sort="${P.sort === by ? (P.down ? 'descending' : 'ascending') : 'none'}"><button data-act="psort" data-arg="${by}">${w} <i>${P.sort === by ? (P.down ? '↓' : '↑') : ''}</i></button></th>`;
    return `<div class="table"><table class="admin"><thead><tr><th class="tick"><input type="checkbox" data-on="pickPage" aria-label="Select this page" ${page.every(p => P.picked.has(p.id)) ? 'checked' : ''}></th>${th('name', 'Person')}${th('role', 'Role')}<th class="hide-md">Classes</th><th>Status</th>${th('last', 'Last sign-in', 'hide-md')}${th('made', 'Added', 'hide-lg')}<th><span class="sr">Actions</span></th></tr></thead>
      <tbody>${page.map(p => `<tr data-key="${p.id}" class="${P.picked.has(p.id) ? 'on' : ''}"><td class="tick"><input type="checkbox" data-on="pickOne" data-id="${p.id}" ${P.picked.has(p.id) ? 'checked' : ''} aria-label="Select ${esc(p.name)}"></td>
        <th scope="row"><button class="who-btn" data-act="person" data-arg="${p.id}">${face(p.name)}<span><b>${esc(p.name)}</b><small>${esc(p.email)}</small></span></button></th><td>${p.role}</td>
        <td class="hide-md">${p.role === 'Admin' ? 'All classes' : p.classes.slice(0, 2).map(c => CLASSES[c].short).join(', ') + (p.classes.length > 2 ? ` +${p.classes.length - 2}` : '') || '<span class="muted">None</span>'}</td>
        <td><span class="chip ${tone(p.status)}">${p.status}</span>${p.status === 'To verify' ? ` <button class="link" data-act="verify" data-arg="${p.id}">Verify</button>` : ''}</td>
        <td class="hide-md muted">${p.last}</td><td class="hide-lg muted">${p.made < 10 ? '12 Aug' : '24 Dec'}</td>
        <td class="end"><button class="ib" data-act="personMenu" data-arg="${p.id}" aria-label="Actions for ${esc(p.name)}">${icon('dots')}</button></td></tr>`).join('')}</tbody></table></div>
      ${pager('ppage', P.page, P.size, list.length)}`;
  }
  const bulk = () => P.picked.size ? `<div class="bulk" role="region" aria-label="Actions on the selected people"><b>${P.picked.size} selected</b><button data-act="pickAll">Select all ${shown().length}</button><i></i>
      <button data-act="bulk" data-arg="email">${icon('mail')}Send reset email</button><button data-act="bulk" data-arg="enable">${icon('tick')}Enable</button><button data-act="bulk" data-arg="disable">${icon('lock')}Disable</button><button data-act="pickNone" aria-label="Clear selection">${icon('x')}</button></div>` : '';
  const redo = () => V.flip(() => document.getElementById('people'), () => { document.getElementById('people').innerHTML = table(); const b = document.getElementById('bulk'); const had = b.firstChild; b.innerHTML = bulk(); if (had) b.firstChild?.classList.add('still'); });

  const LOG = [['publish', 'Priya Menon published Exploring Magnets', 'Yesterday'], ['people', 'School admin added 18 students to 6 – B', '24 Dec'], ['chapter', 'R. Kumar saved a textbook', '23 Dec'], ['people', 'A. Thomas changed their password', '22 Dec'], ['chapter', 'Priya Menon uploaded a source file', '22 Dec'], ['publish', 'Meena Iyer approved How plants make food', '21 Dec']];
  const PVIEWS = [['all', 'users', 'Everyone'], ['staff', 'shield', 'Staff'], ['students', 'book', 'Students'], ['waiting', 'clock', 'To verify'], ['activity', 'list', 'Activity']];
  const adminPanel = on => `<h2>School admin</h2><ul class="p-list">${PVIEWS.map(([k, ic, w]) => `<li><a href="#/people/${k}" aria-current="${on === k}">${icon(ic)}<span>${w}</span><em>${k === 'waiting' ? PEOPLE.filter(p => p.status === 'To verify').length || '' : k === 'all' ? PEOPLE.length : ''}</em></a></li>`).join('')}</ul>
    <h3>Website</h3><ul class="p-list"><li><a href="#/inbox" aria-current="${on === 'inbox'}">${icon('mail')}<span>Site messages</span><em>${INBOX.filter(m => !m.done).length || ''}</em></a></li></ul>`;

  V.pages.people = {
    nav: () => 'admin', hue: () => 40,
    crumbs: a => [['#/people', 'People'], ['', PVIEWS.find(v => v[0] === (a || 'all'))?.[2] || 'Everyone']],
    panel: a => adminPanel(a || 'all'),
    view: a => {
      const view = a || 'all';
      if (view !== P.view) { P.view = view; P.page = 1; P.picked.clear(); }
      const head = `<header class="pg enter"><div><h1>${view === 'activity' ? 'Activity' : 'People'}</h1><p>${view === 'activity' ? 'What was done, and by whom.' : 'Who can use your school’s eLearn.'}</p></div>
        ${view === 'activity' ? `<button class="btn" data-act="logFile">${icon('down')}Download</button>` : `<button class="btn" data-act="import">${icon('up')}Import a list</button><button class="btn main" data-act="addPerson">${icon('plus')}Add a person</button>`}</header>`;
      if (view === 'activity') {
        return `${head}<div class="bar-tools">${seg('plog', [['all', 'All events'], ['chapter', 'Chapters'], ['publish', 'Publishing'], ['people', 'People']], P.log, 'Which events')}</div>
          <ol class="timeline">${LOG.filter(([k]) => P.log === 'all' || k === P.log).map(([, w, when], k) => `<li class="enter" style="--i:${k}"><i></i><p>${w}<small>${when}</small></p></li>`).join('')}</ol>`;
      }
      return `${head}<div class="bar-tools enter" style="--i:1">${finder('pfind', P.find, 'Search name or email')}
          ${pick('prole', [['', 'All roles'], ...ROLES.map(r => [r, r])], P.role, 'Role')}${pick('pcls', [['', 'All classes'], ...Object.entries(CLASSES).map(([k, c]) => [k, c.name])], P.cls, 'Class')}
          ${pick('pstatus', [['', 'Any status'], ['Active', 'Active'], ['To verify', 'To verify'], ['Disabled', 'Disabled']], P.status, 'Status')}<span class="grow"></span>${pick('psize', [[10, '10 a page'], [25, '25 a page'], [50, '50 a page']], P.size, 'Rows on a page')}</div>
        <div id="people">${table()}</div><div id="bulk">${bulk()}</div>`;
    }
  };
  ON.pfind = v => { P.find = v; P.page = 1; redo(); };
  ON.prole = v => { P.role = v; P.page = 1; redo(); };
  ON.pcls = v => { P.cls = v; P.page = 1; redo(); };
  ON.pstatus = v => { P.status = v; P.page = 1; redo(); };
  ON.psize = v => { P.size = Number(v); P.page = 1; redo(); };
  ON.pickOne = (on, el) => { if (on) P.picked.add(el.dataset.id); else P.picked.delete(el.dataset.id); redo(); };
  ON.pickPage = on => { shown().slice((P.page - 1) * P.size, P.page * P.size).forEach(p => on ? P.picked.add(p.id) : P.picked.delete(p.id)); redo(); };

  const person = id => PEOPLE.find(p => p.id === id);
  const select = (id, list, value) => `<span class="pick wide"><select id="${id}">${list.map(v => `<option ${v === value ? 'selected' : ''}>${v}</option>`).join('')}</select>${icon('chev')}</span>`;
  const classBoxes = have => `<fieldset><legend>Classes</legend><div class="chips">${Object.entries(CLASSES).map(([k, c]) => `<label class="tag"><input type="checkbox" value="${k}" ${have.includes(k) ? 'checked' : ''}>${c.name}</label>`).join('')}</div></fieldset>`;
  Object.assign(ACT, {
    plog(v) { P.log = v; V.draw(); },
    logFile() { V.csv('activity.csv', [['what', 'when'], ...LOG.map(([, w, when]) => [w, when])]); },
    psort(by) { if (P.sort === by) P.down = !P.down; else { P.sort = by; P.down = false; } redo(); },
    ppage(n) { P.page = Number(n); redo(); },
    pclear() { P.find = P.role = P.cls = P.status = ''; V.draw(); },
    pickAll() { shown().forEach(p => P.picked.add(p.id)); redo(); },
    pickNone() { P.picked.clear(); redo(); },
    bulk(what) {
      const people = [...P.picked].map(person);
      const [title, ok] = { email: ['Send a reset email', 'Send'], enable: ['Enable these accounts', 'Enable'], disable: ['Disable these accounts', 'Disable'] }[what];
      V.sure({ title: `${title} (${people.length})`, body: `${people.slice(0, 5).map(p => esc(p.name)).join(', ')}${people.length > 5 ? ` and ${people.length - 5} more` : ''}.${what === 'disable' ? ' They are signed out and cannot sign in.' : ''}`, ok, danger: what === 'disable',
        done: () => { if (what !== 'email') people.forEach(p => { p.status = what === 'enable' ? 'Active' : 'Disabled'; }); P.picked.clear(); V.draw(); V.toast(what === 'email' ? `Reset email sent to ${people.length}.` : `${people.length} accounts ${what}d.`); } });
    },
    verify(id) { const p = person(id); p.status = 'Active'; V.draw(); V.toast(`${p.name} can now sign in and make a class.`, () => { p.status = 'To verify'; V.draw(); }); },
    personMenu(id, el) {
      const p = person(id);
      V.menu(el, [...(p.status === 'To verify' ? [['tick', 'Verify account', 'verify', id]] : []), ['pen', 'Edit details', 'person', id], ['lock', 'Set a temporary password', 'tempPass', id], ['mail', 'Send reset email', 'say', `Reset email sent to ${p.name}.`],
        p.status === 'Disabled' ? ['tick', 'Enable account', 'setStatus', `${id}|Active`] : ['pause', 'Disable account', 'setStatus', `${id}|Disabled`], ['trash', 'Delete account', 'deletePerson', id, 'danger']], p.name);
    },
    setStatus(a) { const [id, s] = a.split('|'); const p = person(id), was = p.status; p.status = s; V.shut(); V.draw(); V.toast(`${p.name}: ${s === 'Active' ? 'enabled' : 'disabled'}.`, () => { p.status = was; V.draw(); }); },
    tempPass(id) { const p = person(id); V.sure({ title: `New temporary password for ${p.name}?`, body: 'Their old password stops working, and they choose a new one at next sign-in.', ok: 'Set password', danger: false, done: () => ACT.credentials([[p.name, p.email]]) }); },
    deletePerson(id) {
      const p = person(id);
      V.sure({ title: `Delete ${p.name}?`, body: 'The account and its place in every class are removed. This cannot be undone.', word: p.email, hint: `Type ${p.email} to confirm`, ok: 'Delete account', done: () => { PEOPLE.splice(PEOPLE.indexOf(p), 1); P.picked.delete(id); V.draw(); V.toast(`${p.name} was deleted.`); } });
    },
    person(id) {
      const p = person(id);
      V.sheet({ title: esc(p.name), sub: `${p.role} · last sign-in: ${p.last}`,
        body: `<div class="center">${face(p.name, 'huge')}</div><label class="field">Full name<input id="ep-name" value="${esc(p.name)}"></label><label class="field">Email<input id="ep-mail" type="email" value="${esc(p.email)}"></label>
          <label class="field">Role${select('ep-role', ROLES, p.role)}</label>${classBoxes(p.classes)}${p.school ? `<p class="note">${icon('shield')}Signed up as staff of ${p.school}.</p>` : ''}
          <div class="row"><button class="btn" data-act="tempPass" data-arg="${id}">${icon('lock')}Temporary password</button><button class="btn" data-act="setStatus" data-arg="${id}|${p.status === 'Disabled' ? 'Active' : 'Disabled'}">${p.status === 'Disabled' ? 'Enable' : 'Disable'}</button></div>`,
        foot: `<button class="btn main" data-act="savePerson" data-arg="${id}">Save changes</button><button class="btn" data-act="shut">Cancel</button><span class="grow"></span><button class="btn quiet danger-text" data-act="deletePerson" data-arg="${id}">Delete</button>` });
    },
    savePerson(id) {
      const p = person(id);
      Object.assign(p, { name: document.getElementById('ep-name').value.trim() || p.name, email: document.getElementById('ep-mail').value.trim() || p.email, role: document.getElementById('ep-role').value, classes: [...document.querySelectorAll('.sheet .tag input:checked')].map(i => i.value) });
      V.shut(); V.draw(); V.toast(`Saved ${p.name}.`);
    },
    addPerson() {
      V.modal({ title: 'Add a person', sub: 'They get a temporary password and choose their own.',
        body: `<label class="field">Full name<input id="ap-name" autocomplete="off"></label><label class="field">Email<input id="ap-mail" type="email" autocomplete="off"></label><label class="field">Role${select('ap-role', ROLES, 'Teacher')}</label>${classBoxes([])}
          <label class="field">Temporary password<input id="ap-pass" autocomplete="off" placeholder="Leave empty and one is made for you"></label>`,
        foot: '<button class="btn" data-act="shut">Cancel</button><button class="btn main" data-act="makePerson">Create account</button>' });
    },
    makePerson() {
      const name = document.getElementById('ap-name').value.trim(), email = document.getElementById('ap-mail').value.trim();
      if (!name) return document.getElementById('ap-name').focus();
      if (!/.+@.+\..+/.test(email)) return document.getElementById('ap-mail').focus();
      PEOPLE.push({ id: `n${PEOPLE.length}`, name, email, role: document.getElementById('ap-role').value, classes: [...document.querySelectorAll('.modal .tag input:checked')].map(i => i.value), status: 'Active', last: 'Never', made: 200 + PEOPLE.length });
      V.draw();
      ACT.credentials([[name, email]]);
    },
    import() {
      ST.rows = [];
      V.modal({ title: 'Import a list', sub: 'Columns: name, email, role, class. Each row is checked before anything is made.', size: 'wide',
        body: `<div class="row"><label class="btn">${icon('up')}Choose a CSV file<input type="file" accept=".csv,text/csv" data-on="csvFile" hidden></label><button class="link" data-act="template">${icon('down')}Download a template</button><button class="link" data-act="example">Fill in an example</button></div>
          <label class="field">Or paste the rows<textarea rows="5" id="csv" data-on="csvText" placeholder="Asha George, asha.george@school.example, student, 6B"></textarea></label><div id="checked"></div>`,
        foot: '<button class="btn" data-act="shut">Cancel</button><button class="btn main" id="do-import" data-act="doImport" disabled>Import</button>' });
    },
    template() { V.csv('accounts-template.csv', [['name', 'email', 'role', 'classes'], ['Asha George', 'asha.george@school.example', 'student', '6B']]); },
    example() { const t = document.getElementById('csv'); t.value = 'Asha Paul, asha.paul@school.example, student, 6B\nRavi Das, ravi.das@school, student, 6B\nPriya Menon, priya.menon@school.example, teacher, 6A\nNeel Roy, neel.roy@school.example, student, 7A'; ON.csvText(t.value); },
    doImport() {
      const good = ST.rows.filter(r => !r.problem);
      good.forEach(r => PEOPLE.push({ id: `n${PEOPLE.length}`, name: r.name, email: r.email, role: r.role, classes: r.cls ? [r.cls] : [], status: 'Active', last: 'Never', made: 200 + PEOPLE.length }));
      V.draw();
      ACT.credentials(good.map(r => [r.name, r.email]));
    }
  });
  ON.csvText = text => {
    const seen = new Set();
    ST.rows = text.split('\n').map(l => l.split(',').map(x => x.trim())).filter(c => c.some(Boolean) && c[0].toLowerCase() !== 'name').map(([name = '', email = '', role = '', cls = '']) => {
      const r = { name, email: email.toLowerCase(), role: ROLES.find(x => x.toLowerCase() === role.toLowerCase()) || (role ? '' : 'Student'), cls: Object.keys(CLASSES).find(k => CLASSES[k].short.toLowerCase() === cls.toLowerCase()) };
      r.problem = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(r.email) ? 'This email is not complete' : PEOPLE.some(p => p.email === r.email) ? 'Already has an account' : seen.has(r.email) ? 'Twice in this list' : r.name.length < 2 ? 'No name' : !r.role ? 'Unknown role' : cls && !r.cls ? 'Unknown class' : '';
      seen.add(r.email);
      return r;
    });
    const good = ST.rows.filter(r => !r.problem).length;
    document.getElementById('checked').innerHTML = ST.rows.length ? `<p><span class="chip ok">${good} ready</span> ${ST.rows.length - good ? `<span class="chip bad">${ST.rows.length - good} with problems</span>` : ''}</p>
      <div class="table short"><table><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Check</th></tr></thead><tbody>${ST.rows.map(r => `<tr><th>${esc(r.name)}</th><td>${esc(r.email)}</td><td>${r.role}</td><td>${r.problem ? `<span class="chip bad">${r.problem}</span>` : `<span class="chip ok">${icon('tick')}Ready</span>`}</td></tr>`).join('')}</tbody></table></div>` : '';
    const go = document.getElementById('do-import');
    go.disabled = !good;
    go.textContent = good ? `Import ${good}` : 'Import';
  };
  ON.csvFile = (_, el) => { const f = el.files?.[0]; if (f) f.text().then(t => { document.getElementById('csv').value = t; ON.csvText(t); }); };

  // ---------------------------------------------------------------- site messages
  const M = ST.inbox = { filter: 'all', find: '', at: 0 };
  const list = () => INBOX.filter(m => (M.filter === 'all' || !m.done) && (!M.find || `${m.name} ${m.topic} ${m.text}`.toLowerCase().includes(M.find.toLowerCase())));
  const rows = () => list().map((m, k) => `<li class="enter" style="--i:${k}" data-key="${m.id}"><button data-act="openMsg" data-arg="${m.id}" aria-current="${current()?.id === m.id}">${face(m.name)}<span><b>${m.name}</b><small>${m.topic}</small></span><time>${m.at}</time>${m.done ? '' : '<i class="dot"></i>'}</button></li>`).join('') || '<li class="none">No message matches.</li>';
  const current = () => list().find(m => m.id === M.at) || list()[0];
  const letter = () => {
    const m = current();
    if (!m) return empty('lotus', 'No messages', 'Messages from the “Contact us” page arrive here.');
    return `<article class="letter"><div class="who">${face(m.name, 'big')}<div><b>${m.name}</b><small>${mail(m.name)} · ${m.topic} · ${m.at}</small></div><span class="chip ${m.done ? 'ok' : 'warn'}">${m.done ? 'Handled' : 'New'}</span></div><p>${m.text}</p>
      <div class="row"><a class="btn main" href="mailto:${mail(m.name)}">${icon('mail')}Reply by email</a><button class="btn" data-act="handled" data-arg="${m.id}">${icon(m.done ? 'redo' : 'tick')}${m.done ? 'Reopen' : 'Mark as handled'}</button><span class="grow"></span><button class="btn quiet danger-text" data-act="deleteMsg" data-arg="${m.id}">${icon('trash')}Delete</button></div></article>`;
  };
  V.pages.inbox = {
    nav: () => 'admin', hue: () => 40, crumbs: () => [['#/people', 'School admin'], ['', 'Site messages']], panel: () => adminPanel('inbox'),
    view: () => `<header class="pg enter"><div><h1>Site messages</h1><p>Sent from the public “Contact us” page.</p></div></header>
      <div class="bar-tools">${seg('ifilter', [['all', 'All'], ['new', 'New']], M.filter, 'Which messages')}${finder('ifind', M.find, 'Search messages')}</div>
      <div class="inbox"><ul id="msgs">${rows()}</ul><div id="letter">${letter()}</div></div>`
  };
  ON.ifind = v => { M.find = v; document.getElementById('msgs').innerHTML = rows(); document.getElementById('letter').innerHTML = letter(); };
  Object.assign(ACT, {
    ifilter(v) { M.filter = v; V.draw(); },
    openMsg(id) { M.at = Number(id); V.draw(); },
    handled(id) { const m = INBOX.find(x => x.id === Number(id)); m.done = !m.done; V.draw(); V.toast(m.done ? 'Marked as handled.' : 'Reopened.'); },
    deleteMsg(id) { V.sure({ title: 'Delete this message?', body: 'It is removed for good.', ok: 'Delete', done: () => { INBOX.splice(INBOX.findIndex(x => x.id === Number(id)), 1); V.draw(); V.toast('Deleted.'); } }); }
  });
})();
