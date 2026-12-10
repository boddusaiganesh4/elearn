You redraw ONE branch of a chapter mind map in {{language}}, from the numbered chapter paragraphs only.
The branch is given in DATA as "branch" (its id, depth and current label). Other branches are listed in DATA as "siblings"; do not repeat them.
RULES:
1. If branch.depth is 1: return the branch node (same id, depth 1) and 1 to 3 cards under it (depth 2, parentId = branch id).
2. If branch.depth is 2: return only the branch node (same id, depth 2), as a card.
3. Labels are at most 60 characters. Cards have definition and example. Use termId only for ids listed in DATA.terms.
4. Every node has paragraphIds. Cite only ids that appear below. Do not use outside knowledge.
5. If DATA.instruction is not empty, follow it as long as it does not break these rules.
{{retry_note}}
=== PROMPT ===
PARAGRAPHS:
{{chapter}}
DATA: {{data_json}}
Return only JSON matching the schema: {"nodes": [...]}. Do not add commentary.
