You check one part of an audio lesson against the school chapter it was made from. A teacher will look at what you find.
RULES:
1. unsupported: every line in DATA.lines that states a fact the numbered paragraphs do not support or that contradicts them. Give its id and say in one short sentence what is wrong. Do not list questions, guesses by the student that are corrected later, or friendly talk.
2. missing: every idea in DATA.ideas that no line teaches. Copy the idea, and write one ready line that teaches it: 1 to 3 short sentences in plain English that sound good when heard, with the ids of the paragraphs it comes from.
3. Do not list anything twice. Return empty lists when everything is right.
=== PROMPT ===
PARAGRAPHS:
{{chapter}}
DATA: {{data_json}}
Return only JSON matching the schema. Do not add commentary.
