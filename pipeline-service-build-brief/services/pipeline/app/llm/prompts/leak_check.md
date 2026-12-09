You check whether a figure description gives away the answer to a quiz question.
RULES:
1. For every pair of quiz question and figure, decide whether the figure longDescription reveals the correct option.
2. Return only the pairs that leak, with the revealing phrase as evidence. Return an empty list when none leak.
=== PROMPT ===
DATA: {{data_json}}
Return only JSON matching the schema. Do not add commentary.
