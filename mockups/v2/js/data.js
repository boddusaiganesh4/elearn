// The made-up school of design B. Only the textbook chapter is real. Nothing is saved or sent.
(function () {
  const book = window.REVIEW?.book?.chapters;
  const TOC = book?.length ? book.map(c => c.title) : ['The Wonderful World of Science', 'Diversity in the Living World', 'Mindful Eating: A Path to a Healthy Body', 'Exploring Magnets', 'Measurement of Length and Motion', 'Materials Around Us', 'Temperature and its Measurement', 'A Journey through States of Water', 'Methods of Separation in Everyday Life', 'Living Creatures: Exploring their Characteristics', 'Nature’s Treasures', 'Beyond Earth'];

  // The same eleven class languages the website offers today.
  const LANGS = ['Hindi', 'Kannada', 'Tamil', 'Telugu', 'Marathi', 'Bengali', 'Gujarati', 'Malayalam', 'Odia', 'Punjabi', 'Assamese'];

  const COVER = { Science: 'science/flask/0', English: 'english/book/0', Hindi: 'language/lotus/0', Mathematics: 'maths/solids/0', 'Social Science': 'social/globe/0', Biology: 'biology/sapling/0' };

  const CLASSES = {
    '6a': { name: 'Class 6 – A', short: '6A', grade: 6, hue: 255, cover: 'maths/compass/0', art: 'book', students: 24, have: 11, subjects: ['science', 'english', 'hindi', 'maths', 'social'], made: 1 },
    '6b': { name: 'Class 6 – B', short: '6B', grade: 6, hue: 305, cover: 'language/lamp/0', art: 'lamp', students: 18, have: 14, subjects: ['science-b'], made: 2 },
    club: { name: 'Science Club', short: 'SC', grade: 6, hue: 165, cover: 'biology/butterfly/0', art: 'butterfly', students: 15, have: 12, subjects: ['biology'], made: 3 },
    '7a': { name: 'Class 7 – A', short: '7A', grade: 7, hue: 50, cover: 'maths/dice/0', art: 'dice', students: 21, have: 17, subjects: ['maths-7'], made: 4 },
    '8b': { name: 'Class 8 – B', short: '8B', grade: 8, hue: 15, cover: 'social/monument/0', art: 'monument', students: 19, have: 0, subjects: ['science-8'], made: 5 }
  };
  const SUBJECTS = {
    science: { cls: '6a', name: 'Science', teacher: 'Priya Menon', mine: true, book: 'Curiosity', lang: 'Hindi', code: '6EYF5W' },
    english: { cls: '6a', name: 'English', teacher: 'A. Thomas', book: 'Poorvi', lang: 'Hindi', code: 'NB3RWZ' },
    hindi: { cls: '6a', name: 'Hindi', teacher: 'S. Verma', book: 'Malhar', lang: 'Hindi', code: '7J95GU' },
    maths: { cls: '6a', name: 'Mathematics', teacher: 'R. Kumar', book: 'Ganita Prakash', lang: 'Hindi', code: 'BACSME' },
    social: { cls: '6a', name: 'Social Science', teacher: 'N. Joseph', book: 'Exploring Society', lang: 'Hindi', code: '9PK4A3' },
    'science-b': { cls: '6b', name: 'Science', teacher: 'Priya Menon', mine: true, book: 'Curiosity', lang: 'Hindi', code: 'BK4PGJ' },
    biology: { cls: 'club', name: 'Biology', teacher: 'Priya Menon', mine: true, book: 'All about plants', lang: 'Hindi', code: 'BF6GTX' },
    'maths-7': { cls: '7a', name: 'Mathematics', teacher: 'Priya Menon', mine: true, book: 'Ganita Prakash 7', lang: 'Telugu', code: 'QK72MD' },
    'science-8': { cls: '8b', name: 'Science', teacher: 'Priya Menon', mine: true, book: 'Curiosity 8', lang: 'Kannada', code: 'M8XT4C' }
  };
  // stage: sources, drafting, review, approved, built, published
  const ch = (n, title, cover, stage, extra = {}) => ({ n, title, cover, stage, ...extra });
  const CHAPTERS = {
    science: [
      ch(2, TOC[1], 'science/lens/2', 'review', { note: 'Ready to check' }),
      ch(3, TOC[2], 'science/bulb/1', 'drafting', { failed: 'Stopped on page 7' }),
      ch(4, 'Exploring Magnets', 'science/atom/0', 'review', { note: 'Being edited', version: 5, have: 11 }),
      ch(6, TOC[5], 'science/flask/2', 'published', { version: 2, have: 19, editor: 'A. Thomas' }),
      ch(8, TOC[7], 'science/telescope/1', 'drafting', { pct: 62 }),
      ch(9, TOC[8], 'science/microscope/2', 'drafting', { paused: '5:30 am tomorrow' })
    ],
    'science-b': [
      ch(4, 'Exploring Magnets', 'science/atom/0', 'published', { version: 5, have: 14, copyOf: 'Class 6 – A' }),
      ch(2, TOC[1], 'science/lens/2', 'built', { note: 'Ready to publish' })
    ],
    biology: [ch(1, 'How plants make food', 'biology/leaf/1', 'published', { version: 1, have: 12 })],
    'maths-7': [ch(1, 'Understanding Fractions', 'maths/dots/0', 'published', { version: 1, have: 17 }), ch(2, 'Lines and Angles', 'maths/compass/1', 'sources', {})]
  };

  const NAMES = {
    '6a': ['Sai', 'Ganesh', 'Aarav Reddy', 'Diya Sharma', 'Meera Nair', 'Kabir Khan', 'Ananya Rao', 'Farhan Ali', 'Ishita Das', 'Rohan Patil', 'Nisha Verma', 'Arjun Singh', 'Pooja Iyer', 'Vikram Joshi', 'Sana Sheikh', 'Nikhil Gupta', 'Kavya Menon', 'Aditya Kulkarni', 'Riya Bose', 'Imran Pasha', 'Sneha Pillai', 'Harsh Yadav', 'Tanvi Hegde', 'Manoj Kumar'],
    '6b': ['Lakshmi Devi', 'Joseph Mathew', 'Priyanka Sahu', 'Karthik Raja', 'Asha George', 'Sameer Mirza', 'Divya Shetty', 'Ravi Teja', 'Neha Agarwal', 'Suresh Naik', 'Fatima Begum', 'Gaurav Jain', 'Keerthi Reddy', 'Mohan Lal', 'Swati Mishra', 'Yusuf Khan', 'Bhavya Rao', 'Deepak Sinha'],
    club: ['Aarav Reddy', 'Diya Sharma', 'Meera Nair', 'Kabir Khan', 'Ananya Rao', 'Farhan Ali', 'Ishita Das', 'Rohan Patil', 'Nisha Verma', 'Arjun Singh', 'Pooja Iyer', 'Vikram Joshi', 'Sana Sheikh', 'Nikhil Gupta', 'Kavya Menon'],
    '7a': ['Chitra Rao', 'Naveen Babu', 'Harini Devi', 'Kiran Kumar', 'Latha Sri', 'Mahesh Goud', 'Pranavi Reddy', 'Sandeep Rao', 'Swapna Latha', 'Tarun Teja', 'Uma Devi', 'Venkat Sai', 'Yamini Sri', 'Anil Kumar', 'Bhargavi N', 'Charan Raj', 'Deepika M', 'Eswar Rao', 'Gayathri K', 'Hemanth V', 'Jyothi P'],
    '8b': ['Akash Gowda', 'Bindu Shree', 'Chandan M', 'Darshan H', 'Ganavi S', 'Harsha B', 'Kruthika N', 'Likith R', 'Manasa K', 'Nandan P', 'Pavithra G', 'Rakshith D', 'Sahana V', 'Tejas L', 'Usha K', 'Varun S', 'Yashaswini T', 'Sinchana A', 'Prajwal N']
  };
  const mail = name => `${name.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/\.$/, '')}@school.example`;
  const VOICE = new Set(['Ganesh']);
  // Who is in which subject of 6 – A. Two students are not in every subject yet.
  const MISSING = { 'Riya Bose': ['hindi'], 'Manoj Kumar': ['maths', 'social'] };

  const SENTENCES = [
    { hi: 'चुंबक कुछ चीज़ों को अपनी ओर खींचता है।', en: 'A magnet pulls some things towards it.', marks: 1 },
    { hi: 'लोहा, निकल और कोबाल्ट चुंबक से चिपकते हैं।', en: 'Iron, nickel and cobalt stick to a magnet.', marks: 0 },
    { hi: 'चुंबक के दो सिरे उसके ध्रुव हैं: उत्तरी ध्रुव और दक्षिणी ध्रुव।', en: 'The two ends of a magnet are its poles: the North pole and the South pole.', marks: 6 },
    { hi: 'खुला लटका चुंबक हमेशा उत्तर-दक्षिण दिशा में रुकता है।', en: 'A freely hanging magnet always comes to rest along north and south.', marks: 3 },
    { hi: 'दिक्सूचक की सुई एक छोटा चुंबक होती है।', en: 'The needle of a compass is a small magnet.', marks: 1 },
    { hi: 'समान ध्रुव एक-दूसरे को दूर धकेलते हैं।', en: 'Like poles push each other away.', marks: 4 },
    { hi: 'विपरीत ध्रुव एक-दूसरे को खींचते हैं।', en: 'Unlike poles pull each other.', marks: 2 },
    { hi: 'चुंबक को टुकड़ों में तोड़ने पर भी हर टुकड़े में दो ध्रुव रहते हैं।', en: 'Even when a magnet is broken, every piece has two poles.', marks: 0 }
  ];

  // Questions reach the teacher without a name: the phone sends a random code, not the account.
  const THREADS = [
    { id: 'repel', sub: 'science', s: 5, ask: ['उत्तर ध्रुव और उत्तर ध्रुव पास लाएँ तो क्या होगा?', 'दो चुंबक दूर क्यों भागते हैं?', 'क्या धकेलना भी चुंबक की ताक़त है?'], at: '08:47', waiting: true,
      suggest: 'दो उत्तर ध्रुव एक-दूसरे को दूर धकेलते हैं। समान ध्रुव हमेशा धकेलते हैं और विपरीत ध्रुव खींचते हैं। दो चुंबक पास लाकर महसूस करो!', said: [] },
    { id: 'needle', sub: 'science', s: 3, ask: ['दिक्सूचक की सुई हमेशा उत्तर की तरफ़ क्यों रुकती है?'], at: '07:58', waiting: true,
      suggest: 'सुई खुद एक छोटा चुंबक है। धरती भी एक बड़े चुंबक जैसी है, इसलिए खुली सुई उत्तर-दक्षिण दिशा में रुकती है।', said: [] },
    { id: 'own', sub: 'biology', s: null, ask: ['अपना दिक्सूचक बनाने के लिए कौन सी सुई लें?'], at: 'Yesterday', waiting: true, suggest: 'लोहे की सिलाई वाली सुई लो और उसे एक चुंबक से एक ही दिशा में कई बार रगड़ो।', said: [] },
    { id: 'pieces', sub: 'science-b', s: 7, ask: ['टूटे चुंबक में एक ही ध्रुव क्यों नहीं रहता?'], at: '27 Dec', waiting: false, suggest: '', said: ['हर टुकड़ा फिर से पूरा चुंबक बन जाता है, इसलिए उसमें दोनों ध्रुव होते हैं।'] }
  ];

  const STAFF = [['Priya Menon', 'Teacher'], ['A. Thomas', 'Teacher'], ['S. Verma', 'Teacher'], ['R. Kumar', 'Teacher'], ['N. Joseph', 'Teacher'], ['Meena Iyer', 'Reviewer'], ['School admin', 'Admin']];
  const PENDING = [['Arun Prakash', 'Teacher', 'Government High School', '2 hours ago'], ['Shalini Rao', 'Reviewer', 'Government High School', 'Yesterday'], ['Imran Sheikh', 'Teacher', 'Model School', '3 days ago']];
  const SEEN = ['Today', 'Yesterday', '2 days ago', '26 Dec', '23 Dec', 'Never'];
  const PEOPLE = [];
  STAFF.forEach(([name, role], k) => PEOPLE.push({ id: 's' + k, name, email: name === 'School admin' ? 'admin@school.example' : mail(name), role, classes: name === 'Priya Menon' ? ['6a', '6b', 'club', '7a', '8b'] : role === 'Admin' ? [] : ['6a'], status: 'Active', last: k === 0 ? 'Today' : SEEN[k % 5], made: k }));
  PENDING.forEach(([name, role, school], k) => PEOPLE.push({ id: 'w' + k, name, email: mail(name), role, classes: [], status: 'To verify', school, last: 'Never', made: 90 + k }));
  Object.entries(NAMES).filter(([c]) => c !== 'club').forEach(([c, list]) => list.forEach((name, k) => PEOPLE.push({ id: c + k, name, email: mail(name), role: 'Student', classes: [c], status: c === '8b' && k === 3 ? 'Disabled' : 'Active', last: SEEN[(k * 5 + c.length) % 6], made: 10 + PEOPLE.length })));

  const INBOX = [
    { id: 0, name: 'Ramesh Babu', topic: 'School rollout', text: 'We are a school of 600 students. Can two sections try it next month?', at: '10:12', done: false },
    { id: 1, name: 'Sunita Sharma', topic: 'Data and privacy', text: 'Where are the students’ names kept, and who can see them?', at: 'Yesterday', done: false },
    { id: 2, name: 'Farah Ali', topic: 'Help', text: 'The PDF upload stopped at page 9. What should I do?', at: '23 Dec', done: false },
    { id: 3, name: 'George Paul', topic: 'Pricing', text: 'Is there a fee for each student?', at: '18 Dec', done: true }
  ];

  const TERMS = [
    { en: 'magnet', t: { Hindi: 'चुंबक', Telugu: 'అయస్కాంతం', Kannada: 'ಅಯಸ್ಕಾಂತ' }, def: 'An object that pulls iron towards it.', ex: 'A magnet picks up pins.', subject: 'Science', grade: 6, used: 3, verified: true, mine: true, saved: true },
    { en: 'pole', t: { Hindi: 'ध्रुव', Telugu: 'ధ్రువం', Kannada: 'ಧ್ರುವ' }, def: 'An end of a magnet, where its pull is strongest.', ex: 'Every magnet has a north pole and a south pole.', subject: 'Science', grade: 6, used: 3, verified: true, mine: true },
    { en: 'compass', t: { Hindi: 'दिक्सूचक', Telugu: 'దిక్సూచి', Kannada: 'ದಿಕ್ಸೂಚಿ' }, def: 'A free needle that shows north and south.', ex: 'Sailors used a compass to find their way.', subject: 'Science', grade: 6, used: 2, verified: false, mine: true },
    { en: 'attraction', t: { Hindi: 'आकर्षण', Telugu: 'ఆకర్షణ', Kannada: 'ಆಕರ್ಷಣೆ' }, def: 'Two things pulling towards each other.', ex: 'There is attraction between unlike poles.', subject: 'Science', grade: 6, used: 2, verified: false },
    { en: 'repulsion', t: { Hindi: 'प्रतिकर्षण', Telugu: 'వికర్షణ', Kannada: 'ವಿಕರ್ಷಣೆ' }, def: 'Two things pushing each other away.', ex: 'Like poles show repulsion.', subject: 'Science', grade: 6, used: 1, verified: true },
    { en: 'photosynthesis', t: { Hindi: 'प्रकाश संश्लेषण', Telugu: 'కిరణజన్య సంయోగక్రియ', Kannada: 'ದ್ಯುತಿಸಂಶ್ಲೇಷಣೆ' }, def: 'How a plant makes food using light.', ex: 'Leaves do photosynthesis during the day.', subject: 'Biology', grade: 7, used: 2, verified: true, saved: false },
    { en: 'chlorophyll', t: { Hindi: 'क्लोरोफिल', Telugu: 'పత్రహరితం', Kannada: 'ಪತ್ರಹರಿತ್ತು' }, def: 'The green matter in a leaf that catches light.', ex: 'Chlorophyll makes leaves green.', subject: 'Biology', grade: 7, used: 1, verified: false },
    { en: 'fraction', t: { Telugu: 'భిన్నం', Hindi: 'भिन्न', Kannada: 'ಭಿನ್ನರಾಶಿ' }, def: 'A part of a whole.', ex: 'One half is a fraction.', subject: 'Mathematics', grade: 7, used: 1, verified: true }
  ];

  window.B = { TOC, LANGS, COVER, CLASSES, SUBJECTS, CHAPTERS, NAMES, mail, VOICE, MISSING, SENTENCES, THREADS, STAFF, PENDING, PEOPLE, INBOX, TERMS, me: 'Priya Menon' };
})();
