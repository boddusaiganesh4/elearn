// The audio lesson for "Exploring Magnets": Priya Menon and Ravi talk the chapter through, one topic at a time.
// The phone plays it (voice.js) and the teacher checks it (teacher.js). Written by hand for this mockup, not by the app's AI.
// "from" names the chapter's paragraphs, "pause" is the silence in seconds left for the listener to answer, "flag" is what a teacher should check.
// lesson-voices.py reads the part between the braces, so keep it plain JSON.
window.LESSON = {
 "chapter": "magnets",
 "parts": [
  {"id": "t00", "title": "What you will learn",
   "lines": [
    {"id": "t00.l01", "who": "priya", "kind": "signpost", "text": "Science, chapter 4. Exploring Magnets.", "from": ["m006"]},
    {"id": "t00.l02", "who": "priya", "kind": "explain", "text": "Hello. I am Priya Menon, and this is Ravi.", "from": []},
    {"id": "t00.l03", "who": "ravi", "kind": "example", "text": "Hello! I have a puzzle. My pencil box shuts with a click, all by itself. Who is pulling it?", "from": ["m007"]},
    {"id": "t00.l04", "who": "priya", "kind": "answer", "text": "A small magnet, hidden inside. You will find magnets in fridge doors, phone covers and cupboards too.", "from": ["m007"]},
    {"id": "t00.l05", "who": "priya", "kind": "signpost", "text": "Today we will find out four things. What a magnet pulls. Why its two ends are special. How it can show you the way. And when two magnets pull, or push.", "from": ["m016", "m021", "m027", "m040"]},
    {"id": "t00.l06", "who": "ravi", "kind": "explain", "text": "What if I get stuck?", "from": []},
    {"id": "t00.l07", "who": "priya", "kind": "explain", "text": "Then say, I did not understand, and I will explain it another way. There are six short topics. Let us begin.", "from": []}
   ],
   "again": []},
  {"id": "t01", "title": "What a magnet pulls",
   "lines": [
    {"id": "t01.l01", "who": "priya", "kind": "signpost", "text": "Topic 1 of 6. What a magnet pulls.", "from": []},
    {"id": "t01.l02", "who": "priya", "kind": "question", "text": "Think of an iron nail, an eraser, a wooden pencil and a paper clip. Which ones will a magnet pull?", "from": ["m012", "m013"], "pause": 4},
    {"id": "t01.l03", "who": "ravi", "kind": "wrong_idea", "text": "The metal ones. A magnet pulls every metal.", "from": []},
    {"id": "t01.l04", "who": "priya", "kind": "correction", "text": "Good thinking. Let's test it. Hold a magnet near kitchen foil, or a copper wire. Nothing happens.", "from": ["m016"], "flag": "Kitchen foil and copper wire are not in the chapter."},
    {"id": "t01.l05", "who": "ravi", "kind": "explain", "text": "So it is not every metal?", "from": []},
    {"id": "t01.l06", "who": "priya", "kind": "explain", "text": "Not every metal. A magnet pulls iron, nickel and cobalt. We call these magnetic materials.", "from": ["m016"]},
    {"id": "t01.l07", "who": "priya", "kind": "explain", "text": "A material that a magnet does not pull, like wood, is called a non-magnetic material.", "from": ["m016"]},
    {"id": "t01.l08", "who": "ravi", "kind": "recap", "text": "So the nail and the clip jump to the magnet. The eraser and the pencil stay where they are.", "from": ["m016"]},
    {"id": "t01.l09", "who": "priya", "kind": "bridge", "text": "Exactly. But does a magnet pull equally hard all over? That is next.", "from": []}
   ],
   "again": [
    {"id": "t01.a01", "who": "priya", "kind": "explain", "text": "Here is another way to think of it. A magnet is like a very choosy friend. It only goes to iron, nickel and cobalt.", "from": ["m016"]},
    {"id": "t01.a02", "who": "ravi", "kind": "explain", "text": "And to everything else it says, no, thank you.", "from": []},
    {"id": "t01.a03", "who": "priya", "kind": "recap", "text": "Yes. So do not ask, is it metal? Bring a magnet near, and see if it is pulled.", "from": ["m012", "m016"]}
   ]},
  {"id": "t02", "title": "The two ends of a magnet",
   "lines": [
    {"id": "t02.l01", "who": "priya", "kind": "signpost", "text": "Topic 2 of 6. The two ends of a magnet.", "from": []},
    {"id": "t02.l02", "who": "priya", "kind": "explain", "text": "Ravi, if you roll a bar magnet in iron pins, where do most of the pins stick?", "from": ["m018"]},
    {"id": "t02.l03", "who": "ravi", "kind": "wrong_idea", "text": "Everywhere? The whole thing is a magnet.", "from": []},
    {"id": "t02.l04", "who": "priya", "kind": "question", "text": "That is what most people guess. What do you think, listener? The middle, the ends, or everywhere?", "from": ["m018", "m019"], "pause": 4},
    {"id": "t02.l05", "who": "priya", "kind": "answer", "text": "They crowd at the two ends. Only a few hold on in the middle. The pull is strongest at the ends, and we call those ends poles.", "from": ["m019", "m021"]},
    {"id": "t02.l06", "who": "ravi", "kind": "example", "text": "So a magnet has two poles. Like the two ends of a cricket pitch?", "from": ["m021"], "flag": "The cricket pitch is not in the chapter."},
    {"id": "t02.l07", "who": "priya", "kind": "explain", "text": "Nice picture. And they have names. Hang a magnet from a thread, so that it turns freely, and one end settles towards the north. That is the north pole. The other is the south pole.", "from": ["m021", "m027"]},
    {"id": "t02.l08", "who": "ravi", "kind": "wrong_idea", "text": "Then I have an idea! If I cut the magnet in the middle, I get one piece that is only north, and one that is only south.", "from": []},
    {"id": "t02.l09", "who": "priya", "kind": "question", "text": "Good thinking. Let's test it. Imagine the magnet is a long bar of chocolate, and you snap it in two. Now you dip each piece in the pins. What will you see?", "from": ["m021"], "pause": 4, "flag": "The bar of chocolate is not in the chapter."},
    {"id": "t02.l10", "who": "priya", "kind": "answer", "text": "Each piece has pins at both of its ends. Each piece is a full magnet, with its own north and its own south.", "from": ["m021"]},
    {"id": "t02.l11", "who": "ravi", "kind": "explain", "text": "Even if I snap it again?", "from": []},
    {"id": "t02.l12", "who": "priya", "kind": "correction", "text": "Even then. You never get a north pole alone. The poles always come in pairs.", "from": ["m021"]},
    {"id": "t02.l13", "who": "ravi", "kind": "recap", "text": "So a magnet pulls hardest at its two poles, and every piece of a magnet has both.", "from": ["m019", "m021"]},
    {"id": "t02.l14", "who": "priya", "kind": "bridge", "text": "Exactly. Now, how can a magnet tell you which way to go? That is our next topic.", "from": []}
   ],
   "again": [
    {"id": "t02.a01", "who": "priya", "kind": "explain", "text": "Let me say it another way. Think of a magnet as a person with two hands. The hands do the holding, not the tummy.", "from": ["m019", "m021"]},
    {"id": "t02.a02", "who": "ravi", "kind": "explain", "text": "So the poles are the hands. One is north, and one is south.", "from": []},
    {"id": "t02.a03", "who": "priya", "kind": "recap", "text": "Yes. And if you make the magnet smaller, it still has two hands. It never has just one.", "from": ["m021"]}
   ]},
  {"id": "t03", "title": "Finding directions",
   "lines": [
    {"id": "t03.l01", "who": "priya", "kind": "signpost", "text": "Topic 3 of 6. Finding directions.", "from": []},
    {"id": "t03.l02", "who": "priya", "kind": "question", "text": "Imagine you are in a boat, in a storm. You cannot see the Sun or the land. How would you find north?", "from": ["m005"], "pause": 4},
    {"id": "t03.l03", "who": "ravi", "kind": "explain", "text": "I would use the map on my phone.", "from": []},
    {"id": "t03.l04", "who": "priya", "kind": "explain", "text": "And if the battery is dead? Sailors had an answer long before phones. A magnet.", "from": ["m005", "m035"]},
    {"id": "t03.l05", "who": "priya", "kind": "explain", "text": "When a magnet can turn freely, it always stops along the north and south line. That is because the Earth itself behaves like a giant magnet.", "from": ["m027"]},
    {"id": "t03.l06", "who": "ravi", "kind": "wrong_idea", "text": "Then any iron rod on a thread will do the same.", "from": []},
    {"id": "t03.l07", "who": "priya", "kind": "correction", "text": "Let's test it. Hang a plain iron rod, and it can stop in any direction. Only a magnet comes back to north and south.", "from": ["m027"]},
    {"id": "t03.l08", "who": "priya", "kind": "picture", "text": "This is what a compass is. A small round box, with a thin needle inside, resting on a pin. The needle is a magnet, and its red end points north.", "from": ["m028"]},
    {"id": "t03.l09", "who": "ravi", "kind": "recap", "text": "So a compass is just a small magnet that is free to turn.", "from": ["m028"]},
    {"id": "t03.l10", "who": "priya", "kind": "bridge", "text": "Well said. Now, what do two magnets do when they meet?", "from": []}
   ],
   "again": [
    {"id": "t03.a01", "who": "priya", "kind": "explain", "text": "Here is another way. The Earth is a huge magnet, and your small magnet can feel it.", "from": ["m027"]},
    {"id": "t03.a02", "who": "ravi", "kind": "explain", "text": "So it turns, until it lines up?", "from": []},
    {"id": "t03.a03", "who": "priya", "kind": "recap", "text": "Yes. Let it turn freely, wait for it to stop, and it lies along the north and south line.", "from": ["m027"]}
   ],
   "missing": {"text": "The iron fish that Indian sailors used (page 67) is not in the lesson.", "after": 3, "line": {"id": "t03.x01", "who": "priya", "kind": "example", "text": "Long ago, Indian sailors used an iron fish that was a magnet. It floated in oil, and showed them the way. It was called matsya yantra.", "from": ["m035"]}}},
  {"id": "t04", "title": "Pull and push",
   "lines": [
    {"id": "t04.l01", "who": "priya", "kind": "signpost", "text": "Topic 4 of 6. Pull and push.", "from": []},
    {"id": "t04.l02", "who": "priya", "kind": "explain", "text": "Take two bar magnets. Bring a north pole near a south pole, and they pull each other. This pull is called attraction.", "from": ["m038", "m040"]},
    {"id": "t04.l03", "who": "ravi", "kind": "wrong_idea", "text": "And north with north will hold even tighter. They are the same!", "from": []},
    {"id": "t04.l04", "who": "priya", "kind": "question", "text": "Good thinking. Let's test it. What do you think will happen?", "from": ["m038", "m039"], "pause": 4},
    {"id": "t04.l05", "who": "priya", "kind": "answer", "text": "They push each other away. It feels like a soft cushion between them. This push is called repulsion.", "from": ["m040"], "flag": "The soft cushion is not in the chapter."},
    {"id": "t04.l06", "who": "priya", "kind": "recap", "text": "So remember. Unlike poles attract. Like poles repel.", "from": ["m041"]},
    {"id": "t04.l07", "who": "ravi", "kind": "wrong_idea", "text": "Then I can test any iron bar. If my magnet pulls it, the bar is a magnet too.", "from": []},
    {"id": "t04.l08", "who": "priya", "kind": "correction", "text": "Careful. A magnet also pulls plain iron. Only a push proves that both of them are magnets.", "from": ["m043"]},
    {"id": "t04.l09", "who": "ravi", "kind": "recap", "text": "A pull may be plain iron. A push is always two magnets.", "from": ["m043"]},
    {"id": "t04.l10", "who": "priya", "kind": "bridge", "text": "Perfect. Next, can a magnet work without touching?", "from": []}
   ],
   "again": [
    {"id": "t04.a01", "who": "priya", "kind": "explain", "text": "Try it as a little rule. Different poles come together. Same poles move apart.", "from": ["m040", "m041"]},
    {"id": "t04.a02", "who": "ravi", "kind": "explain", "text": "North and south, together. North and north, apart.", "from": []},
    {"id": "t04.a03", "who": "priya", "kind": "question", "text": "And south with south?", "from": ["m040"], "pause": 3},
    {"id": "t04.a04", "who": "priya", "kind": "answer", "text": "Apart. They are the same.", "from": ["m040"]}
   ]},
  {"id": "t05", "title": "Working from a distance",
   "lines": [
    {"id": "t05.l01", "who": "priya", "kind": "signpost", "text": "Topic 5 of 6. Working from a distance.", "from": []},
    {"id": "t05.l02", "who": "ravi", "kind": "question", "text": "I put a piece of wood between a magnet and a compass. Will the needle still turn?", "from": ["m048"], "pause": 4},
    {"id": "t05.l03", "who": "priya", "kind": "answer", "text": "It turns almost as before. A magnet can act through wood, cardboard, plastic and glass.", "from": ["m048", "m051"]},
    {"id": "t05.l04", "who": "ravi", "kind": "example", "text": "So if a steel clip falls into a glass of water, can I drag it up from outside?", "from": ["m057"]},
    {"id": "t05.l05", "who": "priya", "kind": "explain", "text": "Yes, and nothing gets wet. Slide the magnet up the side of the glass, and the clip follows it.", "from": ["m057"]},
    {"id": "t05.l06", "who": "priya", "kind": "picture", "text": "The book has a picture of a maze on a tray, with steel balls in it. A magnet moves under the tray, and leads the balls out.", "from": ["m056"]},
    {"id": "t05.l07", "who": "ravi", "kind": "recap", "text": "So a magnet does not have to touch. It can work through other things.", "from": ["m051", "m053"]},
    {"id": "t05.l08", "who": "priya", "kind": "bridge", "text": "That is right. One last topic, and it is about looking after your magnets.", "from": []}
   ],
   "again": [
    {"id": "t05.a01", "who": "priya", "kind": "explain", "text": "Think of a paper clip lying on a sheet of cardboard. Move a magnet under the sheet, and the clip moves on top.", "from": ["m051", "m053"]},
    {"id": "t05.a02", "who": "ravi", "kind": "recap", "text": "The cardboard is in the middle, but it does not stop the magnet.", "from": ["m051"]}
   ]},
  {"id": "t06", "title": "Keeping magnets safe",
   "lines": [
    {"id": "t06.l01", "who": "priya", "kind": "signpost", "text": "Topic 6 of 6. Keeping magnets safe.", "from": []},
    {"id": "t06.l02", "who": "ravi", "kind": "wrong_idea", "text": "A magnet is hard and strong. I can just drop it in my box.", "from": []},
    {"id": "t06.l03", "who": "priya", "kind": "correction", "text": "It needs more care than that. There are three things never to do. Do not heat it. Do not drop it. Do not hammer it.", "from": ["m064"]},
    {"id": "t06.l04", "who": "priya", "kind": "explain", "text": "And keep it away from phones and remote controls.", "from": ["m064"]},
    {"id": "t06.l05", "who": "priya", "kind": "explain", "text": "Store bar magnets in pairs, with unlike poles on the same side. Put wood between them, and a piece of soft iron across each end.", "from": ["m062", "m063"]},
    {"id": "t06.l06", "who": "ravi", "kind": "recap", "text": "No heat, no drops, no hammer. And I keep them in pairs.", "from": ["m062", "m064"]},
    {"id": "t06.l07", "who": "priya", "kind": "bridge", "text": "Very good. That was the last topic. Now let us clear up some doubts.", "from": []}
   ],
   "again": [
    {"id": "t06.a01", "who": "priya", "kind": "explain", "text": "Treat a magnet like a glass cup. Do not drop it, do not hit it, and do not put it on the fire.", "from": ["m064"]},
    {"id": "t06.a02", "who": "ravi", "kind": "recap", "text": "And when I put two away, unlike poles go on the same side.", "from": ["m062"]}
   ]},
  {"id": "t07", "title": "Doubts, recap and quiz",
   "lines": [
    {"id": "t07.l01", "who": "ravi", "kind": "question", "text": "If I keep breaking a magnet, will I ever get only a north pole?", "from": ["m021"]},
    {"id": "t07.l02", "who": "priya", "kind": "answer", "text": "Never. Even the smallest piece has both poles.", "from": ["m021"]},
    {"id": "t07.l03", "who": "ravi", "kind": "question", "text": "And why does my compass move when I bring a magnet close?", "from": ["m044"]},
    {"id": "t07.l04", "who": "priya", "kind": "answer", "text": "Because the needle is a magnet too. The magnet you bring near it pulls it or pushes it.", "from": ["m028", "m047"]},
    {"id": "t07.l05", "who": "priya", "kind": "explain", "text": "Now, Ravi, tell us the chapter in your own words.", "from": []},
    {"id": "t07.l06", "who": "ravi", "kind": "recap", "text": "Magnets pull iron, nickel and cobalt. They are strongest at their two poles.", "from": ["m016", "m019"]},
    {"id": "t07.l07", "who": "ravi", "kind": "recap", "text": "A magnet that turns freely points north and south. Unlike poles attract, and like poles repel.", "from": ["m027", "m041"]},
    {"id": "t07.l08", "who": "priya", "kind": "question", "text": "Lovely. Now three quick questions. First. Which pole will pull a north pole?", "from": ["m040"], "pause": 4},
    {"id": "t07.l09", "who": "priya", "kind": "answer", "text": "A south pole, because unlike poles attract.", "from": ["m040"]},
    {"id": "t07.l10", "who": "priya", "kind": "question", "text": "Second. Where on a magnet do most of the iron pins stick?", "from": ["m019"], "pause": 4},
    {"id": "t07.l11", "who": "priya", "kind": "answer", "text": "At the two ends, its poles.", "from": ["m019", "m021"]},
    {"id": "t07.l12", "who": "priya", "kind": "question", "text": "Last one. What proves that a bar is a magnet? A pull, or a push?", "from": ["m043"], "pause": 4},
    {"id": "t07.l13", "who": "priya", "kind": "answer", "text": "A push. A pull could just be plain iron.", "from": ["m043"]},
    {"id": "t07.l14", "who": "ravi", "kind": "explain", "text": "I got one wrong. But now I know why.", "from": []},
    {"id": "t07.l15", "who": "priya", "kind": "bridge", "text": "That is how we learn. Well done, both of you.", "from": []}
   ],
   "again": []}
 ]
};

// The two speakers, drawn like the objects in voice-data.js: light from the top left, a darker plane on the right.
window.LESSON.people = {
  priya: { name: 'Priya Menon', role: 'Teacher', colour: '#ffd257', art: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="60" fill="#ffd257"/><path d="M60 0a60 60 0 0 1 0 120q34-60 0-120z" fill="#f5b733"/>
    <circle cx="60" cy="18" r="13" fill="#1f100c"/><path d="M28 62q-4-42 32-42t32 42q2 22-6 32H34q-8-10-6-32z" fill="#2c1711"/>
    <path d="M14 120q2-26 34-30h24q32 4 34 30z" fill="#0b7d63"/><path d="M50 76h20v16q-10 12-20 0z" fill="#a9683f"/><path d="M72 90q32 4 34 30H84q4-18-20-24z" fill="#075a47"/><path d="M34 93l40 27H58L26 98z" fill="#ff8b5c"/>
    <ellipse cx="60" cy="59" rx="23" ry="27" fill="#c98a5e"/><path d="M62 32q21 2 21 27t-21 27q14-26 0-54z" fill="#b8784d"/><path d="M36 58q-2-28 24-28 26 0 24 28-6-16-22-21-16 5-26 21z" fill="#2c1711"/>
    <circle cx="50" cy="60" r="3.2" fill="#23120d"/><circle cx="70" cy="60" r="3.2" fill="#23120d"/><g fill="none" stroke="#fff6dd" stroke-width="2.6"><circle cx="50" cy="60" r="8.500"/><circle cx="70" cy="60" r="8.500"/><path d="M58.500 59q1.500-1.500 3 0"/></g><path d="M51 74q9 8 18 0" fill="none" stroke="#6d2c1b" stroke-width="3" stroke-linecap="round"/></svg>` },
  ravi: { name: 'Ravi', role: 'Student', colour: '#8fd0ff', art: `<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="60" fill="#8fd0ff"/><path d="M60 0a60 60 0 0 1 0 120q34-60 0-120z" fill="#62b2ee"/>
    <path d="M16 120q2-24 32-28h24q30 4 32 28z" fill="#fff"/><path d="M72 92q30 4 32 28H84q2-18-18-24z" fill="#d5e2f5"/><path d="M50 78h20v15q-10 12-20 0z" fill="#8f5530"/><path d="M46 90l14 12 14-12 6 8-14 14-6-6-6 6-14-14z" fill="#eef4fd"/><path d="M55 103h10l4 17H51z" fill="#2b3f9e"/>
    <circle cx="36" cy="62" r="6" fill="#b4764a"/><circle cx="84" cy="62" r="6" fill="#9c6139"/><ellipse cx="60" cy="60" rx="24" ry="26" fill="#bd7d50"/><path d="M62 34q22 2 22 26t-22 26q14-24 0-52z" fill="#a86b41"/>
    <path d="M34 56q-6-36 24-36 34-4 28 36-4-10-10-14-16 4-30-4-8 6-12 18z" fill="#21140f"/><path d="M46 51q5-4 10-1M65 50q5-3 10 1" fill="none" stroke="#21140f" stroke-width="2.600" stroke-linecap="round"/>
    <circle cx="51" cy="60" r="3.400" fill="#23120d"/><circle cx="70" cy="60" r="3.400" fill="#23120d"/><path d="M50 71q10 2 20 0-2 10-10 10t-10-10z" fill="#fff" stroke="#6d2c1b" stroke-width="2.400" stroke-linejoin="round"/></svg>` }
};
window.LESSON.written = JSON.stringify(window.LESSON.parts);
