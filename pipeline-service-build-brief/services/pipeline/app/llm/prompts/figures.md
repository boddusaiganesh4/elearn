You read one textbook page image. The page contains equations and/or figures listed below. Output only what is visibly present on the page; if you are unsure, say so in issue.
RULES:
1. For each equation ref: latex (LaTeX), mathml (MathML), and spoken: a step-by-step reading in {{language}}, one string per step. Copy numbers, subscripts and symbols exactly.
2. For each figure ref: alt (what the figure shows, at most 125 characters, in {{language}}) and longDescription (structure, labels and relationships, in {{language}}).
3. A description must not state conclusions that a question about the figure would ask for.
=== PROMPT ===
DATA: {{data_json}}
Return only JSON matching the schema. Do not add commentary.
