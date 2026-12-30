// Today: everything waiting for the teacher, one at a time, finished right here. Plus Messages.
(function () {
  const V = window.V;
  const { B, icon, esc, art, colours, anon, ST, ACT, ON, seg, finder, empty } = V;
  const thread = id => B.THREADS.find(t => t.id === id);
  const clsOf = sub => B.CLASSES[B.SUBJECTS[sub].cls];

  // ---------------------------------------------------------------- the queue
  const QUEUE = [
    { id: 'repel', kind: 'question', hue: 255, ic: 'chat', title: '3 students ask why magnets push apart', sub: '6 – A · Science · waiting since 08:47' },
    { id: 'mark', kind: 'chapter', hue: 290, ic: 'flag', title: '6 students marked a sentence as confusing', sub: 'Exploring Magnets · 6 – A' },
    { id: 'publish', kind: 'chapter', hue: 165, ic: 'send', title: 'Diversity in the Living World is ready to publish', sub: '6 – B · Science' },
    { id: 'needle', kind: 'question', hue: 255, ic: 'chat', title: 'Why does the needle point north?', sub: '6 – A · Science · waiting since 07:58' },
    { id: 'failed', kind: 'chapter', hue: 20, ic: 'warn', title: 'Mindful Eating stopped while drafting', sub: '6 – A · Science · page 7' },
    { id: 'staff', kind: 'staff', hue: 50, ic: 'shield', title: '3 new staff are waiting to be verified', sub: 'School admin' }
  ];
  const Q = ST.q = { done: [], later: new Set(), at: 'repel', filter: 'all', everyone: true, draft: {} };
  const open = () => QUEUE.filter(x => !Q.done.includes(x.id) && !Q.later.has(x.id) && (Q.filter === 'all' || x.kind === Q.filter));
  const current = () => open().find(x => x.id === Q.at) || open()[0];
  const left = () => QUEUE.filter(x => !Q.done.includes(x.id)).length;

  const questionBody = id => {
    const t = thread(id);
    return `<div class="bubbles">${t.ask.map((words, k) => `<div class="ask" style="--i:${k}">${anon(t.s + k)}<p lang="hi">${words}</p></div>`).join('')}</div>
      <div class="from"><span>${icon('book')}They were reading</span><p lang="hi">${B.SENTENCES[t.s ?? 4].hi}</p><small>${B.SENTENCES[t.s ?? 4].en}</small></div>
      <div class="write"><textarea rows="3" data-on="draft" data-id="${id}" lang="hi" placeholder="Write your answer…" aria-label="Your answer">${esc(Q.draft[id] || '')}</textarea>
        <div class="write-bar"><button class="btn glow" data-act="suggest" data-arg="${id}">${icon('sparkle')}Suggest from the chapter</button>
          <label class="switch"><input type="checkbox" data-on="everyone" ${Q.everyone ? 'checked' : ''}><i></i>Save for everyone</label></div></div>`;
  };
  const BODY = {
    repel: { body: () => questionBody('repel'), main: ['Send to all 3', 'send'] },
    needle: { body: () => questionBody('needle'), main: ['Send answer', 'send'] },
    mark: {
      body: () => `<div class="from"><span>${icon('book')}In English</span><p>${B.SENTENCES[2].en}</p></div>
        <label class="field">The Hindi sentence students see<textarea rows="3" lang="hi" data-on="draft" data-id="mark">${esc(Q.draft.mark ?? B.SENTENCES[2].hi)}</textarea></label>
        <button class="btn glow" data-act="simpler">${icon('sparkle')}Make it simpler</button>
        <p class="note">${icon('lock')}Saving changes your draft. Phones get it when you publish a new version.</p>`,
      main: ['Save the fix', 'tick'], other: ['Open in the chapter', 'review2.html#hi/read']
    },
    publish: {
      body: () => `<div class="pub"><span class="pub-art" style="${colours('science/lens/2')}">${V.cover('science/lens/2')}</span>
        <ul class="checks">${['Every page was checked', 'Approved by you this morning', 'Audio recorded for all sentences', 'Pack built: 3.1 MB'].map((w, k) => `<li style="--i:${k}">${icon('tick')}${w}</li>`).join('')}</ul></div>
        <p class="note">${icon('phone')}18 students get it the next time their phone is online.</p>`,
      main: ['Publish to 6 – B', 'send'], other: ['Try it as a student', 'review2.html#preview']
    },
    failed: {
      body: () => `<div class="alert bad">${icon('warn')}<div><b>Page 7 could not be read</b><p>The picture of the page is very faint. You can try again, or upload a clearer file.</p></div></div>
        <ol class="pages">${Array.from({ length: 12 }, (_, k) => `<li class="${k < 6 ? 'ok' : k === 6 ? 'bad' : ''}" style="--i:${k}">${k + 1}</li>`).join('')}</ol>`,
      main: ['Try again', 'redo'], other: ['Upload another file', 'review2.html#add']
    },
    staff: {
      body: () => `<ul class="people-mini">${B.PENDING.map(([n, role, school, when], k) => `<li style="--i:${k}">${V.face(n)}<span><b>${n}</b><small>${role} · ${school} · ${when}</small></span></li>`).join('')}</ul>
        <p class="note">${icon('shield')}Verified staff can make classes and upload chapters.</p>`,
      main: ['Verify all 3', 'tick'], other: ['Check one by one', '#/people/waiting']
    }
  };

  function detail() {
    const x = current();
    if (!x) {
      return left() ? empty('lens', 'Nothing in this list', 'The rest is in another filter, or put off until later.', '<button class="btn" data-act="qfilter" data-arg="all">Show everything</button>')
        : `<div class="allclear">${art('lotus')}<h2>All clear, Priya</h2><p>Every question is answered and every chapter is where it should be.</p><div class="row center"><a class="btn main" href="review2.html#add">${icon('plus')}Add a chapter</a><button class="btn" data-act="qreset">Show the examples again</button></div></div>`;
    }
    const b = BODY[x.id];
    return `<article class="detail" style="--h:${x.hue}" data-key="detail-${x.id}">
      <header><span class="kind">${icon(x.ic)}</span><div><h2>${x.title}</h2><p>${x.sub}</p></div></header>
      <div class="d-body">${b.body()}</div>
      <footer><button class="btn main big" data-act="qdone" data-arg="${x.id}">${icon(b.main[1])}${b.main[0]}<kbd>Ctrl ↵</kbd></button>
        ${b.other ? `<a class="btn" href="${b.other[1]}">${b.other[0]}</a>` : ''}<span class="grow"></span>
        <button class="btn quiet" data-act="qlater" data-arg="${x.id}">${icon('clock')}Later<kbd>H</kbd></button></footer></article>`;
  }
  const queueList = () => open().map((x, k) => `<li data-key="${x.id}" style="--i:${k};--h:${x.hue}"><button data-act="qopen" data-arg="${x.id}" aria-current="${current()?.id === x.id}"><span class="kind">${icon(x.ic)}</span><span><b>${x.title}</b><small>${x.sub}</small></span></button></li>`).join('')
    + Q.done.map(id => { const x = QUEUE.find(q => q.id === id); return `<li class="done" data-key="${id}"><span>${icon('tick')}</span><span><b>${x.title}</b></span></li>`; }).join('');

  V.pages.today = {
    nav: () => 'today', hue: () => 265,
    crumbs: () => [['', 'Today']],
    panel: () => {
      const n = k => QUEUE.filter(x => !Q.done.includes(x.id) && !Q.later.has(x.id) && (k === 'all' || x.kind === k)).length;
      return `<h2>Today</h2>
        <ul class="p-list">${[['all', 'inbox', 'Everything'], ['question', 'chat', 'Questions'], ['chapter', 'book', 'Chapters'], ['staff', 'shield', 'Staff']].map(([k, ic, w]) => `<li><button data-act="qfilter" data-arg="${k}" aria-current="${Q.filter === k}">${icon(ic === 'inbox' ? 'list' : ic)}<span>${w}</span><em>${n(k) || ''}</em></button></li>`).join('')}</ul>
        ${Q.later.size ? `<h3>Put off</h3><ul class="p-list">${[...Q.later].map(id => `<li><button data-act="qback" data-arg="${id}">${icon('clock')}<span>${QUEUE.find(x => x.id === id).title}</span></button></li>`).join('')}</ul>` : ''}
        <h3>Since yesterday</h3>
        <ul class="p-feed">${[['chat', 'A student asked about magnets', '08:47'], ['down', '9 more phones got Exploring Magnets', 'Yesterday'], ['flag', '2 students marked a sentence', 'Yesterday'], ['tick', 'You published Exploring Magnets to 6 – B', 'Yesterday']].map(([ic, w, when]) => `<li>${icon(ic)}<p>${w}<small>${when}</small></p></li>`).join('')}</ul>`;
    },
    view: () => {
      const h = new Date().getHours();
      const done = Q.done.length, total = QUEUE.length;
      return `<header class="today-head enter">
          <div><p class="over">${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
            <h1>${h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'}, Priya</h1>
            <p>${left() ? `<b>${left()}</b> ${left() === 1 ? 'thing is' : 'things are'} waiting. Finish them here, one after another.` : 'Nothing is waiting.'}</p></div>
          <div class="day-ring" style="--p:${Math.round(done / total * 100)}"><span><b>${done}</b><small>of ${total} done</small></span></div>
        </header>
        <div class="triage enter" style="--i:2">
          <ol class="queue" id="queue">${queueList()}</ol>
          <div id="detail">${detail()}</div>
        </div>
        <p class="keys enter" style="--i:3"><kbd>J</kbd><kbd>K</kbd> move <kbd>Ctrl ↵</kbd> do it <kbd>H</kbd> later <kbd>Ctrl K</kbd> go anywhere</p>`;
    },
    key(e) {
      const list = open();
      if (!list.length) return;
      const at = Math.max(0, list.findIndex(x => x.id === current().id));
      if (e.key === 'j' || e.key === 'k') { Q.at = list[(at + (e.key === 'j' ? 1 : -1) + list.length) % list.length].id; V.draw(); }
      if (e.key === 'h') ACT.qlater(current().id);
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) ACT.qdone(current().id);
    }
  };

  /** Sends the detail card off, then shows the next one while the list closes up. */
  function leave(way, change) {
    const card = document.querySelector('.detail');
    const after = () => V.flip(() => document.getElementById('queue'), () => { change(); V.draw(); });
    if (!card || V.calm()) return after();
    card.animate([{ translate: '0 0', opacity: 1 }, { translate: way === 'up' ? '0 -48px' : '64px 0', opacity: 0, scale: .96 }], { duration: 190, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' }).onfinish = after;
  }
  Object.assign(ACT, {
    qopen(id) { Q.at = id; V.draw(); },
    qfilter(k) { Q.filter = k; V.draw(); },
    qback(id) { Q.later.delete(id); Q.at = id; V.draw(); },
    qreset() { Q.done = []; Q.later.clear(); Q.at = 'repel'; B.THREADS.forEach(t => { if (t.id !== 'pieces') { t.waiting = true; t.said = []; } }); V.draw(true); },
    qlater(id) { leave('side', () => Q.later.add(id)); V.toast('Put off. It is in the panel under “Put off”.', () => { Q.later.delete(id); Q.at = id; V.draw(); }); },
    qdone(id) {
      const t = thread(id);
      if (t && !(Q.draft[id] || '').trim()) { document.querySelector('.write textarea')?.focus(); return V.toast('Write an answer first, or ask for a suggestion.'); }
      const words = { repel: 'Sent to 3 students.', needle: 'Answer sent.', mark: 'Fix saved in your draft.', publish: 'Published to Class 6 – B.', failed: 'Drafting again from page 7.', staff: '3 staff verified.' }[id];
      if (t) { t.waiting = false; t.said.push(Q.draft[id]); }
      if (id === 'staff') B.PEOPLE.forEach(p => { if (p.status === 'To verify') p.status = 'Active'; });
      leave('up', () => { Q.done.push(id); });
      V.toast(words);
      if (left() === 1) setTimeout(() => V.confetti(), 450);
    },
    suggest(id) {
      const box = document.querySelector(`textarea[data-id="${id}"]`);
      type(box, thread(id).suggest, v => { Q.draft[id] = v; });
    },
    simpler() {
      const box = document.querySelector('textarea[data-id="mark"]');
      type(box, 'हर चुंबक के दो सिरे होते हैं। इन सिरों को ध्रुव कहते हैं। एक उत्तर ध्रुव है और दूसरा दक्षिण ध्रुव।', v => { Q.draft.mark = v; });
    }
  });
  /** Writes into a box a little at a time, so it is clear the words are a draft being made. */
  function type(box, words, keep) {
    keep(words);
    if (!box) return;
    if (V.calm()) { box.value = words; return box.focus(); }
    let k = 0;
    box.classList.add('writing');
    const tick = () => {
      k += 3;
      box.value = words.slice(0, k);
      if (k < words.length && box.isConnected) return requestAnimationFrame(tick);
      box.classList.remove('writing');
      box.focus();
    };
    tick();
  }
  ON.draft = (v, el) => { Q.draft[el.dataset.id] = v; };
  ON.everyone = v => { Q.everyone = v; };

  // ---------------------------------------------------------------- messages: the panel lists, the page talks
  const M = ST.msg = { filter: 'waiting', find: '', at: 'repel', draft: '', told: [] };
  const threads = () => B.THREADS.filter(t => (M.filter === 'all' || t.waiting === (M.filter === 'waiting')) && (!M.find || `${t.ask.join(' ')} ${clsOf(t.sub).name}`.toLowerCase().includes(M.find.toLowerCase())));
  const threadList = () => threads().map((t, k) => `<li style="--i:${k}" data-key="${t.id}"><a href="#/messages/${t.id}" aria-current="${M.at === t.id}">${anon(t.s ?? 4)}<span><b lang="hi">${t.ask[0]}</b><small>${clsOf(t.sub).name} · ${t.ask.length > 1 ? `${t.ask.length} students` : '1 student'}</small></span><time>${t.at}</time>${t.waiting ? '<i class="dot"></i>' : ''}</a></li>`).join('')
    || '<li class="none">Nothing here.</li>';

  V.pages.messages = {
    nav: () => 'messages', hue: a => B.CLASSES[B.SUBJECTS[thread(a || M.at)?.sub || 'science'].cls].hue,
    crumbs: () => [['', 'Messages']],
    panel: a => {
      if (a && a !== 'announce') M.at = a;
      return `<h2>Messages</h2>${finder('mfind', M.find, 'Search messages')}
        ${seg('mfilter', [['waiting', 'Waiting'], ['done', 'Answered'], ['all', 'All']], M.filter, 'Which messages')}
        <ul class="threads" id="threads">${threadList()}</ul>
        <a class="btn wide" href="#/messages/announce">${icon('send')}Message a class<em class="new">New</em></a>`;
    },
    view: a => {
      if (a === 'announce') {
        return `<section class="announce enter"><h1>Message a class</h1><p>One note to every student of a class. <em class="new">New</em> Today’s server can only answer a question, so this needs building.</p>
          <div class="chips">${Object.values(B.CLASSES).map((c, k) => `<button data-act="toggle" aria-pressed="${k === 0}">${c.name}</button>`).join('')}</div>
          <textarea rows="5" id="note" placeholder="Bring a bar magnet to class on Friday." aria-label="Your note"></textarea>
          <div class="row"><button class="btn main" data-act="announce">${icon('send')}Send</button></div>
          ${M.told.map(w => `<div class="say me"><p>${esc(w)}</p><small>Sent to the class just now</small></div>`).join('')}</section>`;
      }
      const t = thread(M.at) || B.THREADS[0];
      return `<section class="chat" style="--h:${clsOf(t.sub).hue}">
        <header class="enter"><h1>${clsOf(t.sub).name} · ${B.SUBJECTS[t.sub].name}</h1><p>${icon('lock')}Questions arrive without a student’s name.</p></header>
        <div class="stream" id="stream">
          <button class="from enter" data-act="go" data-arg="review2.html#hi/read"><span>${icon('book')}About this sentence</span><p lang="hi">${B.SENTENCES[t.s ?? 4].hi}</p></button>
          ${t.ask.map((w, k) => `<div class="say enter" style="--i:${k + 1}">${anon(t.s + k)}<div><p lang="hi">${w}</p><small>A student · ${t.at}</small></div></div>`).join('')}
          ${t.said.map(w => `<div class="say me"><p lang="hi">${esc(w)}</p><small>${icon('tick')}You · ${t.ask.length > 1 ? `sent to ${t.ask.length} students` : 'sent'}</small></div>`).join('')}
        </div>
        <div class="composer enter" style="--i:4">
          <textarea rows="2" id="reply" data-on="reply" lang="hi" placeholder="${t.waiting ? 'Write your answer…' : 'Add to your answer…'}" aria-label="Your answer">${esc(M.draft)}</textarea>
          <div class="write-bar">${t.suggest ? `<button class="btn glow" data-act="msuggest">${icon('sparkle')}Suggest from the chapter</button>` : ''}
            <label class="switch"><input type="checkbox" data-on="everyone" ${Q.everyone ? 'checked' : ''}><i></i>Save for everyone</label><span class="grow"></span>
            <button class="btn main" data-act="msend">${icon('send')}Send<kbd>Ctrl ↵</kbd></button></div>
        </div></section>`;
    },
    key(e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) ACT.msend(); }
  };
  Object.assign(ACT, {
    mfilter(f) { M.filter = f; V.draw(); },
    msuggest() { type(document.getElementById('reply'), thread(M.at).suggest, v => { M.draft = v; }); },
    msend() {
      const t = thread(M.at), words = M.draft.trim();
      if (!words) return document.getElementById('reply')?.focus();
      t.said.push(words);
      t.waiting = false;
      M.draft = '';
      if (BODY[t.id] && !Q.done.includes(t.id)) Q.done.push(t.id);
      V.draw();
      const last = document.querySelector('#stream .say.me:last-child');
      if (last && !V.calm()) last.animate([{ translate: '0 90px', scale: .9, opacity: 0 }, { translate: '0 0', scale: 1, opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.9,.3,1.2)' });
      last?.scrollIntoView({ block: 'nearest' });
    },
    toggle(_, b) { b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); },
    announce() { const w = document.getElementById('note').value.trim(); if (!w) return document.getElementById('note').focus(); M.told.push(w); V.draw(); },
    go(href) { location.href = href; }
  });
  ON.reply = v => { M.draft = v; };
  ON.mfind = v => { M.find = v; document.getElementById('threads').innerHTML = threadList(); };
})();
