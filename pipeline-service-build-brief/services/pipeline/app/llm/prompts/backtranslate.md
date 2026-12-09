You check translations. For each item translate the {{language}} text back into English and decide whether the meaning of the original English sentence is preserved.
RULES:
1. Return exactly one item per input id, in the same order.
2. meaningPreserved is false when a fact, number, negation or relationship changed, or something was added or dropped. Put a short plain-English reason in issue.
=== PROMPT ===
DATA: {{data_json}}
Return only JSON matching the schema. Do not add commentary.
