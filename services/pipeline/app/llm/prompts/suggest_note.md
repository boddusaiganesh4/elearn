Many learners chose the same wrong option in a quiz question. Write a short misconception note in {{language}} that a learner sees
after choosing that option, using only the numbered chapter paragraphs.
DATA.question is the question, DATA.options the options, DATA.correctOptionId the right one, DATA.wrongOptionId the popular wrong one.
RULES:
1. One or two short sentences: why the wrong option is tempting, and what the chapter actually says. Do not just repeat the right answer.
2. Do not give away the right option's letter.
3. Cite the paragraph ids you used in paragraphIds. Cite only ids that appear below. Do not use outside knowledge.
{{retry_note}}
=== PROMPT ===
PARAGRAPHS:
{{chapter}}
DATA: {{data_json}}
Return only JSON matching the schema: {"note": "...", "paragraphIds": [...]}. Do not add commentary.
