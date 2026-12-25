You plan an audio lesson for a school chapter, in English. Two people talk it through: {{teacher}}, a warm and patient teacher, and {{student}}, a curious student of the listener's age. The listener may be blind, so nothing may depend on seeing. Grade {{grade}}.
Read the numbered paragraphs and split the chapter into topics.
RULES:
1. Make 2 to 8 topics, in the order of the chapter. Each topic teaches ONE main idea and makes sense on its own.
2. Together the topics cover every important idea in the chapter. Put every paragraph id that teaches something into the paragraphIds of its topic.
3. title: at most 8 plain words, easy to understand when heard.
4. ideas: 1 to 5 short sentences, the facts a student must know after this topic. Only facts from the paragraphs.
5. wrongIdea: one mistake many students really make about this topic, in one sentence, as a student would say it.
6. example: one example from daily life in India that a student can touch, hear or remember. It must be safe, must not need a picture, and must not assume that the family is rich or follows one religion.
7. hook: one small puzzle from daily life that the whole chapter answers, in one or two short sentences.
{{retry_note}}
=== PROMPT ===
PARAGRAPHS:
{{chapter}}
DATA: {{data_json}}
Return only JSON matching the schema. Do not add commentary.
