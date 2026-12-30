// The pages anyone can open. Welcome and sign-in stay as they are today (shown as pictures of the real website);
// the other public pages have a new look and keep today's words.
(function () {
  const V = window.V;
  const { icon, art, colours, ST, ACT, ON } = V;
  const logo = () => `<a class="w-brand" href="#/site">${window.SIDE.logo(36)}<span><b>eLearn <small>AI</small></b><em>The AI Classroom Platform</em></span></a>`;

  const TODAY = {
    welcome: ['welcome', 'The welcome page', [['Features', '#/site/features'], ['Log in', '#/signin']]],
    signin: ['signin', 'The login page', [['Go to Today', '#/today']]],
    register: ['register', 'The create account page', [['Go to Today', '#/today']]],
    reset: ['reset', 'The forgot password page', [['Back to login', '#/signin']]]
  };

  const MENU = {
    Features: [['features', 'AI lesson drafting', 'drafting'], ['features', 'Mind maps', 'mind-maps'], ['features', 'Audio read-aloud', 'audio'], ['features', 'Flashcards and quizzes', 'practice'], ['features', 'Study tutor', 'tutor'], ['features', 'Teacher review', 'review']],
    Solutions: [['solutions', 'For teachers', 'teachers'], ['solutions', 'For students', 'students'], ['solutions', 'For school leaders', 'leaders']],
    Resources: [['guides', 'Getting started', 'start'], ['guides', 'Accessibility', 'accessibility'], ['guides', 'Help and FAQ', 'faq'], ['guides', 'Why it works', 'research']]
  };
  const NAV = [['features', 'Features', 'Features'], ['templates', 'Templates'], ['for-schools', 'For Schools'], ['solutions', 'Solutions', 'Solutions'], ['pricing', 'Pricing'], ['guides', 'Resources', 'Resources']];
  const link = ([page, words, part]) => `<a href="#/site/${page}${part ? '/' + part : ''}">${words}</a>`;
  const header = now => `<header class="w-head">${logo()}<nav aria-label="Website">${NAV.map(([id, w, menu]) => menu
    ? `<span class="w-drop"><a href="#/site/${id}" ${now === id ? 'aria-current="page"' : ''}>${w}${icon('chev')}</a><span class="w-menu">${MENU[menu].map(link).join('')}</span></span>`
    : `<a href="#/site/${id}" ${now === id ? 'aria-current="page"' : ''}>${w}</a>`).join('')}</nav>
    <a class="w-quiet" href="#/site/contact">Contact Sales</a><a class="w-quiet" href="#/signin">Log In</a><a class="btn main" href="#/register">Get Started Free${icon('arrow')}</a></header>`;
  const footer = () => `<footer class="w-foot"><div>${logo()}<p>A chapter in your students’ language, then in English. Checked by a teacher, usable offline.</p></div>
    ${Object.entries(MENU).map(([t, l]) => `<div><h4>${t}</h4>${l.map(link).join('')}</div>`).join('')}
    <div><h4>More</h4>${[['templates', 'Templates'], ['for-schools', 'For Schools'], ['pricing', 'Pricing'], ['contact', 'Contact us'], ['delete-account', 'Delete your account']].map(link).join('')}<a href="#/signin">Log in</a></div></footer>`;

  const top = (title, sub, cv) => `<section class="w-top" style="${colours(cv)}">${art(V.C.get(cv).art, 'w-art a')}${art('book', 'w-art b')}<h1>${title}</h1><p>${sub}</p></section>`;
  const band = (title, words, to = '#/register', go = 'Get started free') => `<section class="w-band up"><div><h2>${title}</h2><p>${words}</p></div><a class="btn" href="${to}">${go}${icon('arrow')}</a></section>`;
  const ul = list => `<ul class="ticks">${list.map(x => `<li>${icon('tick')}<span>${x}</span></li>`).join('')}</ul>`;
  const ol = list => `<ol class="w-steps">${list.map((x, k) => `<li class="up" style="--i:${k}"><b>${k + 1}</b><span>${x}</span></li>`).join('')}</ol>`;
  const boxes = list => `<ul class="w-boxes">${list.map(([t, d], k) => `<li class="up" style="--i:${k}"><h3>${t}</h3><p>${d}</p></li>`).join('')}</ul>`;
  const faq = list => list.map(([q, a]) => `<details class="up"><summary>${q}</summary><p>${a}</p></details>`).join('');
  /** A list of parts on the left that stays put, with its picture, while the words scroll past. */
  const story = parts => `<div class="story"><div class="story-pin">${parts.map((p, k) => `<span class="pin ${k ? '' : 'on'}" data-of="${p[0]}" style="${colours(p[5])}">${art(p[4])}<b>${p[1]}</b></span>`).join('')}</div>
    <div>${parts.map(([id, t, words, points]) => `<section class="chapter" id="w-${id}" data-part="${id}"><h2>${t}</h2><p>${words}</p>${ul(points)}</section>`).join('')}</div></div>`;

  const FEATURES = [
    ['drafting', 'AI lesson drafting', 'Upload one chapter as a PDF or plain text. The studio shows the AI working through it, page by page, and hands you a draft to check.', ['Three reading levels: simple, standard and the English source', 'Written in the class language, with the English kept alongside', 'A glossary of key terms, comparison tables and common questions', 'Every generated item points back to the paragraph it came from'], 'bulb', 'science/bulb/0'],
    ['mind-maps', 'Mind maps', 'A three-level map of the chapter that students can open, fold and zoom on a small phone screen.', ['Edit it as an outline or drag cards on the map', 'Ask for one branch to be drafted again and compare before accepting', 'Students jump from a card to the text, the tutor or a quiz', 'A memory test hides cards and asks the student to recall them'], 'map', 'social/map/1'],
    ['audio', 'Audio read-aloud', 'Every sentence of the standard and simple text gets its own audio, so a student can listen while the words are highlighted.', ['Recorded once when the lesson is published', 'Saved on the phone for listening without internet', 'After an edit, only the changed sentences are downloaded again', 'Falls back to the phone’s own voice where a pack has none'], 'bubbles', 'english/bubbles/0'],
    ['practice', 'Flashcards and quizzes', 'Practice that brings a card back just before it would be forgotten.', ['Up to 12 flashcards and 8 quiz questions drafted per chapter', 'Hints, explanations and feedback for wrong answers', 'A daily review across chapters, using spaced repetition', 'Teachers see which questions the class finds hard'], 'dice', 'maths/dice/0'],
    ['tutor', 'Study tutor', 'Students ask in their own words. The tutor answers from the approved chapter only, and says so when the chapter does not cover it.', ['Saved answers work offline', 'Can check understanding before showing an answer', 'A question can be sent to the teacher instead', 'Replies you write appear in the student’s app'], 'lamp', 'language/lamp/0'],
    ['review', 'Teacher review', 'The AI drafts; a teacher decides. Nothing is published until someone has approved it.', ['Numbers, equations, missing sources and doubtful lines come first', 'Compare with the AI draft or the last published version', 'Preview the lesson exactly as a student will see it'], 'lens', 'biology/lens/0']
  ];
  const SOLUTIONS = [
    ['teachers', 'For teachers', 'Prepare a chapter in your students’ language without typing it all yourself, and stay in charge of what they see.', ['Upload a chapter and get a draft to check, not a blank page', 'Work through the doubtful lines first, with the English source beside them', 'See what the class found confusing and fix that sentence', 'Answer students’ questions from the same place'], 'quill', 'english/quill/0'],
    ['students', 'For students', 'Learn the idea in the language you think in, then move to English when you are ready.', ['Switch between simple, standard and English at any sentence', 'Listen with the words highlighted', 'Study without internet on a basic Android phone', 'Ask a question and get an answer from your own chapter'], 'boats', 'language/boats/1'],
    ['leaders', 'For school leaders', 'Give every class the same quality of support, with a clear record of who approved what.', ['Admin-verified staff accounts and roles', 'Approval before anything reaches a student', 'An activity log and class insights', 'Runs on your own server, with no per-student fee'], 'compass', 'maths/compass/0']
  ];
  const PLANS = [['Teacher', '₹0', 'One teacher trying it out', ['Your own classes and chapters', 'All study tools for students', 'Offline learner app'], 'Create your account', '#/register', true], ['School', '₹0', 'Self-hosted for your whole school', ['Everything in Teacher', 'Admin, reviewers and student accounts', 'Activity log and class insights', 'Your data on your own server'], 'See how to roll out', '#/site/for-schools'], ['District or partner', 'Talk to us', 'Several schools together', ['Help with planning the rollout', 'Language and quality checks', 'Hosting options to be agreed'], 'Contact us', '#/site/contact']];
  const TEMPLATES = [['Exploring Magnets', 'Class 6 · Science', 'Poles, attraction and repulsion, and magnets around us, with two things to try.', 'science/atom/0'], ['How Plants Make Food', 'Class 7 · Science', 'Leaves, chlorophyll, what goes in and what comes out.', 'biology/leaf/1'], ['The Water Cycle', 'Class 6 · Science', 'Evaporation, condensation, rain and why water keeps coming back.', 'science/telescope/1'], ['Understanding Fractions', 'Class 7 · Mathematics', 'Parts of a whole, equivalent fractions and adding them.', 'maths/dots/0'], ['How a Panchayat Works', 'Class 8 · Social Science', 'Gram Sabha, Panchayat, elections and what the village can decide.', 'social/monument/0'], ['The Cell', 'Class 9 · Science', 'The parts of plant and animal cells and what each one does.', 'science/microscope/2']];
  const GUIDE = {
    t: ['Create your account and wait for the admin to verify it.', 'Create a class and choose its language.', 'Add a chapter and upload a PDF or paste the text.', 'Check the draft, then approve and publish.', 'Add students and print the class card.'],
    s: ['Open the learner app from the class card’s QR code.', 'Sign in with the account your teacher gave you.', 'Download the chapter while you have internet.', 'Read, listen, explore the map and practise.']
  };
  ST.who = 't';

  const SITE = {
    features: () => `${top('Everything a chapter needs to be studied', 'One upload becomes a lesson a student can read, hear, explore and practise, in their own language and without internet.', 'science/atom/0')}${story(FEATURES)}${band('Try it with your own chapter', 'Create an account, then upload a PDF or start from a template.')}`,
    solutions: () => `${top('Built for classrooms that learn in one language and are examined in another', 'A chapter in the home language first, then the same idea in English, on the phones families already have.', 'language/lotus/0')}${story(SOLUTIONS)}
      <section class="w-sec up"><h2>Why the home language matters</h2><p>India’s National Education Policy 2020 says the medium of instruction should be the home or local language at least until Grade 5, and preferably until Grade 8 (<a href="https://prsindia.org/policy/report-summaries/national-education-policy-2020" rel="noreferrer">PRS summary of the policy</a>). eLearn AI helps teachers provide that material alongside the English they will be examined in.</p></section>
      ${band('Start with one chapter', 'Free to use. A teacher account takes a minute.')}`,
    templates: () => `${top('Start from a ready chapter', 'Short chapters written for eLearn AI. Use one to see the whole journey, or download it, change it and make it your own.', 'english/notes/0')}
      <ul class="shelf ready w-pad">${TEMPLATES.map(([t, m, d, c], k) => `<li class="book up" style="--i:${k % 3};${colours(c)}"><a class="book-3d" href="#/register" aria-label="Use ${t}"><span class="pages"></span><span class="front">${V.cover(c)}</span></a><div class="book-info"><small>${m}</small><b>${t}</b><small>${d}</small><div class="row"><a class="btn main" href="#/register">Use this</a><button class="btn" data-act="say" data-arg="Downloads the chapter text.">${icon('down')}Text</button></div></div></li>`).join('')}</ul>
      ${band('Have your own chapter?', 'Upload the PDF after you sign in.')}`,
    'for-schools': () => `${top('eLearn AI for your school', 'One studio for your staff, a light app for your students, and your data on a server you control.', 'social/monument/0')}
      <section class="w-sec"><h2 class="up">Who does what</h2>${boxes([['School admin', 'Verifies new staff accounts, adds people one by one or from a CSV file, and sees an activity log.'], ['Teachers', 'Create classes, upload chapters, check the drafts, publish, and add their students.'], ['Reviewers', 'Check and sign off chapters, for schools that want a second pair of eyes.'], ['Students', 'Use the learner app with the account their teacher gives them.']])}</section>
      <section class="w-sec"><h2 class="up">Rolling it out</h2>${ol(['Install the studio on a school computer or your own server. It needs no separate database.', 'The admin signs in, sets a new password and invites or verifies teachers.', 'One teacher takes one chapter from upload to published. Check the language quality with a native speaker.', 'Students join with the printable class card, download the chapter once on Wi-Fi and study offline.', 'Add more classes once the first one has worked.'])}</section>
      <section class="w-sec"><h2 class="up">Data and privacy</h2>${boxes([['Stored by you', 'Accounts, classes and lessons stay on the server you run. Passwords are stored only as salted hashes.'], ['What the AI sees', 'With a Gemini key set, chapter text and students’ tutor questions are sent to Google to be processed. Google may use free-tier input to improve its products, so do not put personal details in chapters.'], ['No advertising', 'There are no ads or third-party trackers. Class insights are shown for groups, with a minimum group size.'], ['Your obligations', 'A school is responsible for how it handles children’s data. Review your duties under India’s DPDP Act before a rollout.']])}</section>
      ${band('Planning a rollout?', 'Tell us about your school and what you want to try.', '#/site/contact', 'Contact us')}`,
    pricing: () => `${top('Free to use', 'There are no paid plans today. eLearn AI has no subscription and no per-student fee.', 'maths/solids/0')}
      <ul class="w-prices">${PLANS.map(([n, p, f, pts, go, to, best], k) => `<li class="up ${best ? 'best' : ''}" style="--i:${k}"><small>${n}</small><b>${p}</b><p>${f}</p>${ul(pts)}<a class="btn ${best ? 'main' : ''}" href="${to}">${go}</a></li>`).join('')}</ul>
      <section class="w-sec"><h2 class="up">What can cost money</h2>${faq([['The AI model', 'Drafting uses a Google Gemini API key that you provide. The free tier has daily limits; if you turn on billing with Google, Google charges you directly.'], ['Hosting', 'You can run the studio on a computer you already have. A rented server or a domain name is your own cost.'], ['Phones and data', 'Students download a chapter once. After that they can study without using mobile data.']])}</section>`,
    guides: () => `${top('Guides and help', 'How to get your first lesson to your students, and answers to common questions.', 'science/bulb/0')}
      <section class="w-sec" id="w-start"><h2 class="up">Getting started</h2>${V.seg('who', [['t', 'Teachers'], ['s', 'Students']], ST.who, 'Who is reading')}<div id="guide">${ol(GUIDE[ST.who])}</div></section>
      <section class="w-sec" id="w-accessibility"><h2 class="up">Accessibility</h2>${boxes([['Reading', 'Reading levels, adjustable text size and spacing, and light and dark themes in the learner app.'], ['Listening', 'Sentence-by-sentence audio with highlighting and a speed control.'], ['Keyboard and screen readers', 'Pages are built to work with a keyboard and are checked with automated accessibility tests. Testing with screen-reader users is still to be done.']])}</section>
      <section class="w-sec" id="w-faq"><h2 class="up">Help and FAQ</h2>${faq([['What files can I upload?', 'A PDF or a plain text file up to 50 MB, one chapter at a time. You can also paste the text.'], ['Which languages can a class learn in?', 'Hindi, Kannada, Tamil, Telugu, Marathi, Bengali, Gujarati, Malayalam, Odia, Punjabi and Assamese can be chosen. Quality differs between languages, so have a speaker of the language check the first chapter.'], ['How long does drafting take?', 'Usually a few minutes for a chapter. On the free AI tier a long chapter can pause until the limit resets, then carries on by itself.'], ['Why can’t my new account create a class?', 'The school admin has to verify new teacher and reviewer accounts first.'], ['Do students need internet?', 'Only to sign in and download a chapter, and to ask the tutor a new question. Reading, listening and practice work offline.'], ['Can I use a textbook that is under copyright?', 'Mark it as restricted when you add the chapter. Do not publish licensed text to a public server.']])}</section>
      <section class="w-sec up" id="w-research"><h2>Why it works this way</h2><p>Recalling something strengthens memory more than reading it again. A 2021 systematic review of classroom experiments found that most effects of this retrieval practice were medium or large (<a href="https://link.springer.com/article/10.1007/s10648-021-09595-9" rel="noreferrer">Agarwal, Nunes and Blunt, Educational Psychology Review</a>). That is why chapters come with flashcards, quizzes and a daily review. We have not yet measured the effect of eLearn AI itself.</p></section>
      ${band('Still stuck?', 'Send us your question.', '#/site/contact', 'Ask for help')}`,
    contact: () => `${top('Talk to us about your school', 'Ask about rolling eLearn AI out, data and privacy, or anything that is not working.', 'language/lamp/1')}
      <section class="w-contact"><form class="box up" novalidate><label class="field">Your name<input id="cn" autocomplete="off"></label><label class="field">Email address<input type="email" id="ce" autocomplete="off"></label><label class="field">School or organisation (optional)<input autocomplete="off"></label>
          <label class="field">Topic<span class="pick wide"><select>${['School rollout', 'Pricing', 'Data and privacy', 'Help', 'Something else'].map(t => `<option>${t}</option>`).join('')}</select>${icon('chev')}</span></label><label class="field">Message<textarea rows="5" id="cm"></textarea></label>
          <button class="btn main big" data-act="contactSend">${icon('send')}Send message</button></form>
        <div class="up" style="--i:1"><h2>What happens next</h2>${ol(['Your message is saved for the eLearn admin running this site.', 'They reply to the email address you give.', 'No mailing lists: your details are used only to answer you.'])}<p>There is no sales team and nothing to buy: eLearn AI is free to use.</p></div></section>`,
    'delete-account': () => `${top('Delete your account', 'You can remove your eLearn AI account and your sign-in whenever you like. It cannot be undone.', 'social/scroll/0')}
      <section class="w-sec"><h2 class="up">How to delete it yourself</h2>${ol(['In the learner app, open <b>Settings</b> then <b>Account</b> and choose <b>Delete my account</b>. Teachers and reviewers use <b>Settings</b> in the studio, at the bottom of the page.', 'Enter your password to confirm. If you only ever signed in with Google or Microsoft, type your email address instead.', 'Your account is removed at once and you are signed out.'])}<p class="up">You can also do this on the web: <a href="#/signin">sign in</a>, open Settings and choose Delete my account.</p></section>
      <section class="w-sec up"><h2>What is deleted</h2>${ul(['Your account, name and email address.', 'Your password, your Google or Microsoft sign-in links and every signed-in device.', 'Your place in every class, the record of which chapters you downloaded, and any messages you sent us through the contact form.', 'Your name on the class activity log. It shows as “Deleted account”.'])}</section>
      <section class="w-sec"><h2 class="up">What stays, and why</h2>${boxes([['Anonymous class history', 'What learners asked and did in a class is stored under a random code made on the phone, not under your account. After you delete your account it no longer points to anyone. It stays so the class totals still make sense for the teacher.'], ['Lessons you made', 'Chapters belong to the class, so they stay. Your name is removed from them.'], ['On your phone', 'Downloaded chapters and your progress stay on the phone until you choose “Erase everything” in Settings, Data and privacy, or clear the app’s storage.']])}<p class="up">A teacher can download the class list before it changes. That list is kept by the teacher on behalf of the school, not by us.</p></section>
      <section class="w-sec up"><h2>Cannot sign in, or need help?</h2><p>If you have lost your password, use <a href="#/signin">Forgot your password</a> first. If you cannot get in or deletion is refused (for example, you are the only teacher of a class), <a href="#/site/contact">contact us</a> and we will pass your request to your school admin.</p></section>`
  };

  let watchers = [];
  function show(root, page, arg, part) {
    watchers.forEach(w => w.disconnect());
    watchers = [];
    const today = TODAY[page] || (page === 'site' && !SITE[arg] && TODAY.welcome);
    if (today) {
      const [img, what, links] = today;
      root.className = 'picture';
      root.innerHTML = `<img src="today/${img}.jpg" alt="${what}, as it is today"><p class="keeps">${icon('lock')}<b>${what} stays as it is</b>${links.map(([w, to]) => `<a href="${to}">${w}${icon('arrow')}</a>`).join('')}</p>`;
      return window.scrollTo(0, 0);
    }
    root.className = 'web';
    root.innerHTML = `${header(arg)}<main>${SITE[arg]()}</main>${footer()}`;
    if (part) document.getElementById(`w-${part}`)?.scrollIntoView();
    else window.scrollTo(0, 0);
    const late = root.querySelectorAll('.up');
    if (V.calm()) late.forEach(el => el.classList.add('seen'));
    else {
      const rise = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); rise.unobserve(e.target); } }), { threshold: .1 });
      late.forEach(el => rise.observe(el));
      watchers.push(rise);
    }
    const chapters = [...root.querySelectorAll('.chapter')];
    const follow = () => {
      const now = chapters.reduce((found, c) => c.getBoundingClientRect().top < innerHeight * .55 ? c : found, chapters[0]);
      root.querySelectorAll('.pin').forEach(p => p.classList.toggle('on', p.dataset.of === now.dataset.part));
    };
    if (chapters.length) {
      addEventListener('scroll', follow, { passive: true });
      follow();
      watchers.push({ disconnect: () => removeEventListener('scroll', follow) });
    }
  }
  Object.assign(ACT, {
    who(v, b) { ST.who = v; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); const g = document.getElementById('guide'); g.innerHTML = ol(GUIDE[v]); g.querySelectorAll('.up').forEach(x => x.classList.add('seen')); },
    contactSend(_, b) {
      const f = b.closest('form');
      const wrong = [['cn', v => !v.trim()], ['ce', v => !/.+@.+\..+/.test(v)], ['cm', v => v.trim().length < 10]].find(([id, bad]) => bad(document.getElementById(id).value));
      if (wrong) { document.getElementById(wrong[0]).focus(); return V.toast(wrong[0] === 'cm' ? 'Write at least 10 letters.' : 'Please fill this in.'); }
      f.innerHTML = `<h2>Message received</h2><p>Thank you, ${V.esc(document.getElementById('cn').value)}. We will reply to ${V.esc(document.getElementById('ce').value)}.</p>`;
    }
  });
  V.site = { has: p => p === 'site' || p in TODAY, show };
})();
