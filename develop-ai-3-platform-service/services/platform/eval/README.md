# Evaluation harness

Simple scripts that turn the project's claims into numbers. They compute; they never invent. A report section appears only when its
input file was given, and every table shows `n` plus the line "small sample; interpret with caution" whenever n < 30.

```bash
pip install -r requirements.txt
python scripts/chrf.py templates/translation_refs.jsonl --out chrf.json
python scripts/wer.py spoken.jsonl --out wer.json                       # your own spoken-question rows
python scripts/tutor_eval.py templates/tutor_questions.jsonl --class-code K7M2QX \
       --chapter-id how-plants-make-food --chapter-version 1 --delay 3 --out tutor.json   # needs a running tutor-gateway
python scripts/report.py --chrf chrf.json --wer wer.json --tutor tutor.json \
       --comprehension templates/comprehension.csv --a11y templates/a11y_tasks.csv --out report.md
```

| Script | Input | Output |
|---|---|---|
| `chrf.py` | JSONL `{sentenceId, reference, system, baseline}` | chrF++ for system and baseline against the teacher reference: per sentence, mean, difference, n |
| `wer.py` | JSONL `{reference, hypothesis}` | word error rate per item, mean, n (empty references are skipped and counted) |
| `tutor_eval.py` | JSONL `{question, expectGrounded, expectParagraphIds}` and a running gateway | grounded accuracy, citation precision and recall, refusal correctness (out-of-chapter questions must be `grounded=false`), errors |
| `report.py` | the JSON above, `comprehension.csv` (`learnerId, group, pre, post, retention`), `a11y_tasks.csv` (`task, tool, completed, seconds`) | one Markdown report |

## Templates

Everything in `templates/` is **fake**: three made-up rows per file, each marked `FAKE EXAMPLE` in a `note` field. They exist to show
the format and to test the scripts. The scripts carry the mark into the report as a banner ("Contains FAKE example rows"), so a fake
number cannot be mistaken for a result. Replace the rows with real data and remove the `note` values before reporting.

The tutor questions in the template are written for the golden sample chapter (`how-plants-make-food`), so they run against the
golden pack served by a registry. For your real chapter, write your own questions and the paragraph ids you expect.

## How the tutor numbers are defined

- Grounded accuracy: share of answered questions where `grounded` equals `expectGrounded`.
- Citation precision and recall: only for questions expected to be grounded with expected ids, and answered as grounded. Per question,
  precision is cited-and-expected over cited, recall is cited-and-expected over expected; the table shows the mean of those.
- Refusal correctness: among questions with `expectGrounded: false`, the share answered with `grounded: false`.
- A question that ends in an error (for example 503) is counted in `nErrors` and left out of the three rates. A 429 is waited out and
  retried up to four times, so use `--delay` to stay below `TUTOR_RATE_CLASS_PER_MIN` (default 20 a minute).
