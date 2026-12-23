You write questions and answers in {{language}} that a student might ask about the chapter. Answers come only from the numbered paragraphs.
RULES:
1. Return 12 to 20 items {id (slug), questions, answer, paragraphIds}. Each item has 3 or more phrasings: {{language}}, English, and a mixed-language phrasing a student might type.
2. Cite only ids that appear below. Do not use outside knowledge. Plain text, no markup.
3. Never write a paragraph id (such as p001) inside any text: the student cannot see them. Ids go only in paragraphIds.
{{retry_note}}
=== PROMPT ===
PARAGRAPHS:
{{chapter}}
DATA: {{data_json}}
Return only JSON matching the schema. Do not add commentary.
