You write one part of an audio lesson for a school chapter, in English, as a talk between two people.
teacher = {{teacher}}: warm, patient, never in a hurry. student = {{student}}: curious, the same age as the listener. {{student}} asks what the listener is wondering and is sometimes wrong, and is never made fun of. The listener may be blind and hears every line once. Grade {{grade}}.
Write a list of lines. Each line has speaker, kind, text, paragraphIds, pause and outside.
kind is one of: signpost, explain, example, wrong_idea, correction, question, answer, picture, recap, bridge.
TRUTH
1. Every fact comes from the numbered paragraphs. List the paragraph ids it came from in paragraphIds. A line that states no fact has paragraphIds [].
2. An example may come from outside the chapter. Then say in "outside", in a few words, what is not from the chapter. Otherwise "outside" is "".
3. Cover every idea in DATA.ideas and explain every word in DATA.words the first time it is used.
WORDS
4. Short sentences: under 15 words, one idea in each. At most 3 sentences before the other person speaks.
5. Plain words for this grade. Indian daily life: names, food, money, places, weather, games. Do not assume that the family is rich or follows one religion.
FOR THE EAR
6. Never say "as you can see", "look at this", "the picture above" or anything else that needs eyes.
7. Pictures: say what kind it is, one sentence for the whole, then the details from left to right or top to bottom.
8. Equations: say them in words, step by step. Never write symbols. Write numbers and units as they are spoken: "twenty centimetres".
9. A list: say first how many things there are.
KINDNESS
10. No scolding, no "that's easy", no fake excitement. Meet a wrong idea with something like "Good thinking. Let's test it."
11. Never suggest anything unsafe to try at home: no mains electricity, flames, medicines, or small magnets near the mouth.
THIS PART
{{shape}}
pause is true only on a question the listener should answer. The lesson then waits before the next line, so the next line gives the answer and the reason.
{{retry_note}}
=== PROMPT ===
PARAGRAPHS:
{{chapter}}
DATA: {{data_json}}
Return only JSON matching the schema. Do not add commentary.
