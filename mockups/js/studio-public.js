// The pages anyone can open. The welcome and sign-in screens are not redesigned: they are shown as they are today.
// The other public pages are new.
// The words are the website's own, shortened where a page was long. Nothing is sent anywhere.
(function () {
  const { ACT, icon, toast, art, colours, C, calm } = window.M;
  const brand = () => `<a class="w-brand" href="#/site">${window.SIDE.logo(40)}<span><b>eLearn <small>AI</small></b><em>The AI Classroom Platform</em></span></a>`;
  const i = n => `style="--i:${n}"`;
  const field = (label, type, id) => `<label class="f-field">${label}<input type="${type}" id="${id}" autocomplete="off"></label>`;

  // ---------------------------------------------------------------- pages that stay exactly as they are today
  // Shown as pictures of the real website: the welcome page, and sign-in with its two sister screens.
  const TODAY = {
    welcome: ['welcome', 'The welcome page', [['Features', '#/site/features'], ['Log in', '#/signin']]],
    signin: ['signin', 'The login page', [['Go to Home', '#/home']]],
    register: ['register', 'The create account page', [['Go to Home', '#/home']]],
    reset: ['reset', 'The forgot password page', [['Back to login', '#/signin']]]
  };

  // ---------------------------------------------------------------- the public website
  const NAV = [['features', 'Features', true], ['templates', 'Templates'], ['schools', 'For Schools'], ['solutions', 'Solutions', true], ['pricing', 'Pricing'], ['guides', 'Resources', true]];
  const header = now => `<header class="w-head">${brand()}<nav aria-label="Website">${NAV.map(([id, w, more]) => `<a href="#/site/${id}" ${now === id ? 'aria-current="page"' : ''}>${w}${more ? '<i aria-hidden="true"></i>' : ''}</a>`).join('')}</nav>
    <a href="#/site/contact" class="w-quiet">Contact Sales</a><a href="#/signin" class="w-quiet">Log In</a><a class="btn primary" href="#/register">Get Started Free ${icon('arrow')}</a></header>`;
  const foot = (title, links) => `<div><h4>${title}</h4>${links.map(([to, w]) => `<a href="#/site/${to}">${w}</a>`).join('')}</div>`;
  const footer = () => `<footer class="w-foot"><div>${brand()}<p>A chapter in your students’ language, then in English. Checked by a teacher, usable offline.</p></div>
    ${foot('Features', ['AI lesson drafting', 'Mind maps', 'Audio read-aloud', 'Flashcards and quizzes', 'Study tutor', 'Teacher review'].map(w => ['features', w]))}
    ${foot('Solutions', ['For teachers', 'For students', 'For school leaders'].map(w => ['solutions', w]))}
    ${foot('Resources', ['Getting started', 'Accessibility', 'Help and FAQ', 'Why it works'].map(w => ['guides', w]))}
    ${foot('More', [['templates', 'Templates'], ['schools', 'For Schools'], ['pricing', 'Pricing'], ['contact', 'Contact us'], ['delete', 'Delete your account']])}</footer>`;
  const top = (title, sub, cover = 'science/flask/0') => `<section class="w-top" style="${colours(cover)}">${art(C.get(cover).art, 'w-art')}<h1>${title}</h1><p>${sub}</p></section>`;
  const band = (title, text, to = '#/register', word = 'Get started free') => `<section class="w-band reveal"><div><h2>${title}</h2><p>${text}</p></div><a class="btn white" href="${to}">${word} ${icon('arrow')}</a></section>`;

  const FEATURES = [
    ['AI lesson drafting', 'Upload one chapter as a PDF or text and watch it being worked through, page by page.', ['Simple, standard and English levels', 'Glossary, tables and common questions', 'Every item points back to its paragraph'], 'bulb', 'science/bulb/0'],
    ['Mind maps', 'A three-level map of the chapter that opens and zooms on a small phone.', ['Edit as an outline or drag the cards', 'Jump from a card to the text or a quiz', 'A memory test hides cards to recall'], 'map', 'social/map/1'],
    ['Audio read-aloud', 'Every sentence gets its own audio, highlighted as it is read.', ['Recorded once when you publish', 'Saved on the phone for offline use', 'Only changed sentences download again'], 'bubbles', 'english/bubbles/0'],
    ['Flashcards and quizzes', 'Practice that brings a card back just before it would be forgotten.', ['Hints and explanations for wrong answers', 'A daily review across chapters', 'Spaced repetition on the phone'], 'dice', 'maths/dice/0'],
    ['Study tutor', 'Students ask in their own words. It answers from your approved chapter only.', ['Saved answers work offline', 'Says when the chapter does not cover it', 'A question can come to you instead'], 'lamp', 'language/lamp/0'],
    ['Teacher review', 'The AI drafts and you decide. Nothing goes out until someone approves it.', ['Doubtful lines come first', 'Compare with the last published version', 'Try it exactly as a student will'], 'lens', 'biology/lens/0']
  ];
  const list = (items, cls = '') => `<ul class="${cls}">${items.map(x => `<li>${icon('tick')}<span>${x}</span></li>`).join('')}</ul>`;
  const steps = items => `<ol class="w-steps">${items.map((x, k) => `<li class="reveal" ${i(k)}><b>${k + 1}</b><span>${x}</span></li>`).join('')}</ol>`;
  const tiles = items => `<ul class="w-tiles">${items.map(([t, d], k) => `<li class="reveal" ${i(k)}><h3>${t}</h3><p>${d}</p></li>`).join('')}</ul>`;

  const SITE = {
    features: () => `${top('Everything a chapter needs to be studied', 'One upload becomes a lesson a student can read, hear, explore and practise, in their own language and without internet.', 'science/atom/0')}
      <div class="w-rows">${FEATURES.map(([t, d, pts, a, c], k) => `<section class="w-row reveal ${k % 2 ? 'flip' : ''}" style="${colours(c)}"><div class="w-row-art">${art(a)}</div><div><h2>${t}</h2><p>${d}</p>${list(pts, 'w-ticks')}</div></section>`).join('')}</div>
      ${band('Try it with your own chapter', 'Create an account, then upload a PDF or start from a template.')}`,
    templates: () => `${top('Start from a ready chapter', 'Short chapters written for eLearn. Use one to see the whole journey, or change it and make it your own.', 'english/notes/0')}
      <ul class="w-cards w-pad">${[['Exploring Magnets', 'Class 6 · Science', 'Poles, attraction and repulsion, with two things to try.', 'atom', 'science/atom/0'], ['How Plants Make Food', 'Class 7 · Science', 'Leaves, chlorophyll, what goes in and what comes out.', 'leaf', 'biology/leaf/1'], ['The Water Cycle', 'Class 6 · Science', 'Evaporation, condensation, rain and why water comes back.', 'telescope', 'science/telescope/1'], ['Understanding Fractions', 'Class 7 · Mathematics', 'Parts of a whole, equivalent fractions and adding them.', 'dots', 'maths/dots/0'], ['How a Panchayat Works', 'Class 8 · Social Science', 'Gram Sabha, elections and what the village can decide.', 'monument', 'social/monument/0'], ['The Cell', 'Class 9 · Science', 'The parts of plant and animal cells and what each does.', 'microscope', 'science/microscope/2']]
        .map(([t, m, d, a, c], k) => `<li class="reveal" style="--i:${k % 3};${colours(c)}"><div><span>${art(a)}</span><small>${m}</small><h3>${t}</h3><p>${d}</p><div class="row left"><a class="btn primary" href="#/register">Use this</a><button data-act="say" data-arg="Downloads the chapter text.">${icon('down')}Text</button></div></div></li>`).join('')}</ul>
      ${band('Have your own chapter?', 'Upload the PDF after you sign in.')}`,
    schools: () => `${top('eLearn AI for your school', 'One website for your staff, a light app for your students, and your data on a server you control.', 'social/monument/0')}
      <section class="w-sec"><h2 class="reveal">Who does what</h2>${tiles([['School admin', 'Verifies new staff, adds people one by one or from a list, sees the activity log.'], ['Teachers', 'Create classes, upload chapters, check the drafts, publish and add students.'], ['Reviewers', 'Check and sign off chapters, for schools that want a second pair of eyes.'], ['Students', 'Use the app with the account their teacher gives them.']])}</section>
      <section class="w-sec"><h2 class="reveal">Rolling it out</h2>${steps(['Install it on a school computer or your own server. It needs no separate database.', 'The admin signs in, sets a new password and verifies teachers.', 'One teacher takes one chapter from upload to published. A native speaker checks the language.', 'Students join with the class card, download once on Wi-Fi and study offline.', 'Add more classes once the first one has worked.'])}</section>
      <section class="w-sec"><h2 class="reveal">Data and privacy</h2>${tiles([['Stored by you', 'Accounts, classes and lessons stay on the server you run. Passwords are stored only as salted hashes.'], ['What the AI sees', 'With a Gemini key set, chapter text and tutor questions are sent to Google. Keep personal details out of chapters.'], ['No advertising', 'No ads or third-party trackers.'], ['Your duties', 'A school is responsible for how it handles children’s data. Review India’s DPDP Act before a rollout.']])}</section>
      ${band('Planning a rollout?', 'Tell us about your school and what you want to try.', '#/site/contact', 'Contact us')}`,
    solutions: () => `${top('Built for classrooms that learn in one language and are examined in another', 'The home language first, then the same idea in English, on the phones families already have.', 'language/lotus/0')}
      <div class="w-rows">${[['For teachers', 'Prepare a chapter in your students’ language without typing it all yourself.', ['Get a draft to check, not a blank page', 'Doubtful lines first, with the English beside them', 'Answer students’ questions in one place'], 'quill', 'english/quill/0'], ['For students', 'Learn the idea in the language you think in, then move to English when ready.', ['Switch language at any sentence', 'Listen with the words highlighted', 'Study without internet on a basic Android phone'], 'boats', 'language/boats/1'], ['For school leaders', 'Give every class the same support, with a record of who approved what.', ['Verified staff accounts and roles', 'Approval before anything reaches a student', 'Your own server, no per-student fee'], 'compass', 'maths/compass/0']]
        .map(([t, d, pts, a, c], k) => `<section class="w-row reveal ${k % 2 ? 'flip' : ''}" style="${colours(c)}"><div class="w-row-art">${art(a)}</div><div><h2>${t}</h2><p>${d}</p>${list(pts, 'w-ticks')}</div></section>`).join('')}</div>
      <section class="w-sec"><h2 class="reveal">Why the home language matters</h2><p class="reveal">India’s National Education Policy 2020 says the medium of instruction should be the home or local language at least until Grade 5, and preferably until Grade 8.</p></section>
      ${band('Start with one chapter', 'Free to use. A teacher account takes a minute.')}`,
    pricing: () => `${top('Free to use', 'There are no paid plans today. No subscription and no per-student fee.', 'maths/solids/0')}
      <ul class="w-prices">${[['Teacher', '₹0', 'One teacher trying it out', ['Your own classes and chapters', 'All study tools for students', 'Offline app for students'], 'Create your account', '#/register', true], ['School', '₹0', 'Self-hosted for your whole school', ['Everything in Teacher', 'Admin, reviewers and student accounts', 'Your data on your own server'], 'See how to roll out', '#/site/schools'], ['District or partner', 'Talk to us', 'Several schools together', ['Help planning the rollout', 'Language and quality checks', 'Hosting options to agree'], 'Contact us', '#/site/contact']]
        .map(([n, p, f, pts, w, to, top1], k) => `<li class="reveal ${top1 ? 'best' : ''}" ${i(k)}><small>${n}</small><b>${p}</b><p>${f}</p>${list(pts, 'w-ticks')}<a class="btn ${top1 ? 'primary' : ''}" href="${to}">${w}</a></li>`).join('')}</ul>
      <section class="w-sec"><h2 class="reveal">What can cost money</h2>${[['The AI model', 'Drafting uses a Google Gemini API key that you provide. The free tier has daily limits; if you turn on billing, Google charges you directly.'], ['Hosting', 'You can run it on a computer you already have. A rented server or domain name is your own cost.'], ['Phones and data', 'Students download a chapter once. After that they study without mobile data.']].map(([q, a]) => `<details class="reveal"><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>`,
    guides: () => `${top('Guides and help', 'How to get your first lesson to your students, and answers to common questions.', 'science/bulb/0')}
      <section class="w-sec"><h2 class="reveal">Getting started</h2><div class="seg w-seg">${[['t', 'I am a teacher'], ['s', 'I am a student']].map(([v, w]) => `<button data-act="guideFor" data-arg="${v}" aria-pressed="${v === 't'}">${w}</button>`).join('')}</div>
        <div id="guide-steps">${steps(GUIDE.t)}</div></section>
      <section class="w-sec"><h2 class="reveal">Accessibility</h2>${tiles([['Reading', 'Reading levels, text size and spacing, light and dark in the student app.'], ['Listening', 'Sentence-by-sentence audio with highlighting and speed control, and a voice mode.'], ['Keyboard and screen readers', 'Checked with automated tests. Testing with screen-reader users is still to be done.']])}</section>
      <section class="w-sec"><h2 class="reveal">Common questions</h2>${[['What files can I upload?', 'One chapter at a time, as a PDF or plain text.'], ['Which languages can a class learn in?', 'English, Hindi, Telugu and Kannada.'], ['Why can’t my new account create a class?', 'Your school admin verifies new staff accounts first.'], ['Do students need internet?', 'Only to download a chapter and to send a question.']].map(([q, a]) => `<details class="reveal"><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>
      ${band('Still stuck?', 'Send us your question.', '#/site/contact', 'Ask for help')}`,
    contact: () => `${top('Talk to us about your school', 'Ask about rolling eLearn out, data and privacy, or anything that is not working.', 'language/lamp/1')}
      <section class="w-contact"><form class="card reveal"><div class="f-two">${field('Your name', 'text', 'cn')}${field('Email address', 'email', 'ce')}</div>${field('School or organisation (optional)', 'text', 'cs')}
          <div class="f-field">What is it about?<div class="pickrow wrap">${['School rollout', 'Data and privacy', 'Something is not working', 'Other'].map((t, k) => `<button type="button" data-act="topic" aria-pressed="${k === 0}">${t}</button>`).join('')}</div></div>
          <label class="f-field">Message<textarea rows="5"></textarea></label><button type="button" class="primary big" data-act="say" data-arg="Sent. The school admin will reply by email.">${icon('send')}Send message</button></form>
        <div class="reveal" ${i(1)}><h2>What happens next</h2>${steps(['Your message is saved for the eLearn admin running this site.', 'They reply to the email address you give.', 'No mailing lists: your details are used only to answer you.'])}</div></section>`,
    delete: () => `${top('Delete your account', 'You can remove your account and sign-in whenever you like. It cannot be undone.', 'social/scroll/0')}
      <section class="w-sec"><h2 class="reveal">How to delete it yourself</h2>${steps(['In the student app open Settings, then Account. Teachers use Settings on the website.', 'Enter your password to confirm. If you only signed in with Google or Microsoft, type your email address.', 'Your account is removed at once and you are signed out.'])}</section>
      <section class="w-sec"><h2 class="reveal">What is deleted, and what stays</h2>${tiles([['Deleted', 'Your account, name, email, password, sign-in links, signed-in devices and place in every class.'], ['Stays without your name', 'What was asked in a class is kept under a random code. Lessons you made stay in the class.'], ['On your phone', 'Downloaded chapters and progress stay until you choose “Erase everything”.']])}</section>
      ${band('Cannot sign in?', 'Try “Forgot your password”, or contact us and the school admin will help.', '#/site/contact', 'Contact us')}`
  };
  const GUIDE = {
    t: ['Create your account and wait for the admin to verify it.', 'Create a class and choose its language.', 'Add a chapter and upload a PDF or paste the text.', 'Check the draft, then approve and publish.', 'Add students and print the class card.'],
    s: ['Open the app from the class card’s code.', 'Sign in with the account your teacher gave you.', 'Download the chapter while you have internet.', 'Read, listen, explore the map and practise.']
  };

  let watcher;
  function show(root, page, arg) {
    watcher?.disconnect();
    const today = TODAY[page] || (page === 'site' && !SITE[arg] && TODAY.welcome);
    if (today) {
      const [img, what, links] = today;
      root.className = 'today';
      root.innerHTML = `<img src="today/${img}.jpg" alt="${what}, as it is today">
        <p class="today-note">${icon('lock')}<b>${what} stays as it is</b>${links.map(([w, to]) => `<a href="${to}">${w} ${icon('arrow')}</a>`).join('')}</p>`;
      return window.scrollTo(0, 0);
    }
    root.className = 'web';
    root.innerHTML = `${header(arg)}<main id="page">${SITE[arg]()}</main>${footer()}`;
    window.scrollTo(0, 0);
    const late = root.querySelectorAll('.reveal');
    if (calm() || !window.IntersectionObserver) return late.forEach(el => el.classList.add('seen'));
    watcher = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); watcher.unobserve(e.target); } }), { threshold: .12 });
    late.forEach(el => watcher.observe(el));
  }

  Object.assign(ACT, {
    topic(_, b) { b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); },
    guideFor(v, b) { b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); const box = document.getElementById('guide-steps'); box.innerHTML = steps(GUIDE[v]); box.querySelectorAll('.reveal').forEach(x => x.classList.add('seen')); }
  });

  window.PUBLIC = { has: p => p === 'site' || p in TODAY, show };
})();
