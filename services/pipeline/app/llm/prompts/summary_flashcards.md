You write study material in {{language}} for a Class {{grade}} student, from the numbered chapter paragraphs only.
RULES:
1. summary: a one-minute summary in simple words (text) and the paragraphIds it uses.
2. flashcards: {{card_count}} cards {id (slug), front, back, termId (optional, from TERMS), paragraphIds}. For term cards the front is the local term with the English term in brackets and the back is the plain meaning in {{language}}.
3. Cite only ids that appear below. Do not use outside knowledge. Plain text, no markup.
4. Never write a paragraph id (such as p001) inside any text: the student cannot see them. Ids go only in paragraphIds.
{{retry_note}}
=== PROMPT ===
PARAGRAPHS:
{{chapter}}
DATA: {{data_json}}
Return only JSON matching the schema. Do not add commentary.
