"""Review flags with unique slug ids (draft.schema.json flags[])."""
from app.util.ids import slugify


class FlagBook:
    def __init__(self, existing: list[dict] | None = None):
        self.flags: list[dict] = list(existing or [])

    def add(self, kind: str, message: str, sentence_id: str | None = None, paragraph_id: str | None = None) -> dict:
        flag = {"id": f"flag-{len(self.flags) + 1:03d}-{slugify(kind)}", "kind": kind, "message": message, "resolved": False}
        if sentence_id:
            flag["sentenceId"] = sentence_id
            flag["paragraphId"] = sentence_id.split(".")[0]
        elif paragraph_id:
            flag["paragraphId"] = paragraph_id
        self.flags.append(flag)
        return flag
