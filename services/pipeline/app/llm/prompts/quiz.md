You write multiple-choice questions in {{language}} from the numbered chapter paragraphs only.
RULES:
1. Return {{quiz_count}} questions with 3 or 4 options each. Option ids are a, b, c, d in order.
2. Every wrong option has ifChosen: it names the likely misconception and points the student back to the source paragraph WITHOUT stating the right answer.
3. hint nudges without answering. explanation says why the right answer is right. difficulty is easy, medium or hard.
4. Cite only ids that appear below. Do not use outside knowledge. Plain text, no markup.
5. Never write a paragraph id (such as p001) inside any text: the student cannot see them. Ids go only in paragraphIds.
{{retry_note}}
=== PROMPT ===
PARAGRAPHS:
{{chapter}}
DATA: {{data_json}}
Return only JSON matching the schema. Do not add commentary.
