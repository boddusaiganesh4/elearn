"""Small, flat Pydantic schemas used as structured-output schemas (Ref 05: keep them small)."""
from pydantic import BaseModel, Field


class TranslatedItem(BaseModel):
    id: str
    standard: str
    simple: str


class TranslateOut(BaseModel):
    items: list[TranslatedItem]


class GlossaryTerm(BaseModel):
    id: str
    en: str
    localized: str
    definition: str
    example: str
    paragraphIds: list[str] = Field(default_factory=list)


class GlossaryOut(BaseModel):
    terms: list[GlossaryTerm]


class BackItem(BaseModel):
    id: str
    backTranslation: str
    meaningPreserved: bool
    issue: str | None = None


class BackOut(BaseModel):
    items: list[BackItem]


class EquationOut(BaseModel):
    ref: str
    latex: str
    mathml: str
    spoken: list[str]
    issue: str | None = None


class FigureOut(BaseModel):
    ref: str
    alt: str
    longDescription: str
    issue: str | None = None


class PageOut(BaseModel):
    equations: list[EquationOut] = Field(default_factory=list)
    figures: list[FigureOut] = Field(default_factory=list)


class OcrOut(BaseModel):
    text: str


class PageBlockOut(BaseModel):
    kind: str  # heading, text, list_item, figure or equation
    text: str = ""
    ref: str | None = None


class PageExplainOut(BaseModel):
    title: str
    mode: str  # explain, short or skip
    reason: str = ""
    blocks: list[PageBlockOut] = Field(default_factory=list)
    figures: list[FigureOut] = Field(default_factory=list)
    equations: list[EquationOut] = Field(default_factory=list)


class Cited(BaseModel):
    paragraphIds: list[str]


class SummaryOut(BaseModel):
    text: str
    paragraphIds: list[str]


class FlashcardOut(BaseModel):
    id: str
    front: str
    back: str
    termId: str | None = None
    paragraphIds: list[str]


class SummaryCardsOut(BaseModel):
    summary: SummaryOut
    flashcards: list[FlashcardOut]


class TableOut(BaseModel):
    id: str
    title: str
    columns: list[str]
    rows: list[list[str]]
    paragraphIds: list[str]


class ComparisonOut(BaseModel):
    tables: list[TableOut]


class OptionOut(BaseModel):
    id: str
    text: str
    ifChosen: str | None = None


class QuizItemOut(BaseModel):
    id: str
    stem: str
    options: list[OptionOut]
    correctOptionId: str
    hint: str
    explanation: str
    difficulty: str | None = None
    paragraphIds: list[str]


class QuizOut(BaseModel):
    questions: list[QuizItemOut]


class NodeOut(BaseModel):
    id: str
    parentId: str | None = None
    depth: int
    label: str
    definition: str | None = None
    example: str | None = None
    termId: str | None = None
    examImportant: bool | None = None
    paragraphIds: list[str]


class MindmapOut(BaseModel):
    nodes: list[NodeOut]


class QaItemOut(BaseModel):
    id: str
    questions: list[str]
    answer: str
    paragraphIds: list[str]


class QaOut(BaseModel):
    items: list[QaItemOut]


class LeakItem(BaseModel):
    quizId: str
    figureId: str
    evidence: str


class LeakOut(BaseModel):
    leaks: list[LeakItem]


class SuggestReplyOut(BaseModel):
    answer: str
    paragraphIds: list[str]


class SuggestNoteOut(BaseModel):
    note: str
    paragraphIds: list[str]


class EnglishOption(BaseModel):
    id: str
    text: str = ""
    ifChosen: str | None = None


class EnglishQuiz(BaseModel):
    id: str
    stem: str = ""
    options: list[EnglishOption] = Field(default_factory=list)
    hint: str = ""
    explanation: str = ""


class EnglishCard(BaseModel):
    id: str
    front: str = ""
    back: str = ""


class EnglishQa(BaseModel):
    id: str
    questions: list[str] = Field(default_factory=list)
    answer: str = ""


class EnglishTerm(BaseModel):
    id: str
    definition: str = ""
    example: str = ""


class EnglishExample(BaseModel):
    id: str
    title: str = ""
    steps: list[str] = Field(default_factory=list)


class EnglishTable(BaseModel):
    id: str
    title: str = ""
    columns: list[str] = Field(default_factory=list)
    rows: list[list[str]] = Field(default_factory=list)


class EnglishSummary(BaseModel):
    text: str = ""


class EnglishNode(BaseModel):
    id: str
    label: str = ""
    definition: str = ""
    example: str = ""


class EnglishPage(BaseModel):
    id: str
    title: str = ""


class EnglishFigure(BaseModel):
    id: str
    alt: str = ""
    longDescription: str = ""


class EnglishEquation(BaseModel):
    id: str
    spoken: list[str] = Field(default_factory=list)


class EnglishSimpleItem(BaseModel):
    id: str
    text: str = ""


class EnglishSimpleOut(BaseModel):
    items: list[EnglishSimpleItem] = Field(default_factory=list)


class EnglishOut(BaseModel):
    summary: EnglishSummary | None = None
    flashcards: list[EnglishCard] = Field(default_factory=list)
    quiz: list[EnglishQuiz] = Field(default_factory=list)
    workedExamples: list[EnglishExample] = Field(default_factory=list)
    comparisonTables: list[EnglishTable] = Field(default_factory=list)
    qa: list[EnglishQa] = Field(default_factory=list)
    glossary: list[EnglishTerm] = Field(default_factory=list)
    mindmap: list[EnglishNode] = Field(default_factory=list)
    pages: list[EnglishPage] = Field(default_factory=list)
    figures: list[EnglishFigure] = Field(default_factory=list)
    equations: list[EnglishEquation] = Field(default_factory=list)


class LocalizeItem(BaseModel):
    id: str
    text: str = ""


class LocalizeOut(BaseModel):
    items: list[LocalizeItem] = Field(default_factory=list)


class LocalizeProblem(BaseModel):
    id: str
    problem: str = ""


class LocalizeCheckOut(BaseModel):
    problems: list[LocalizeProblem] = Field(default_factory=list)


class LessonTopicPlan(BaseModel):
    title: str
    paragraphIds: list[str] = Field(default_factory=list)
    ideas: list[str] = Field(default_factory=list)
    wrongIdea: str = ""
    example: str = ""


class LessonPlanOut(BaseModel):
    hook: str = ""
    topics: list[LessonTopicPlan]


class LessonLineOut(BaseModel):
    speaker: str  # teacher or student
    kind: str
    text: str
    paragraphIds: list[str] = Field(default_factory=list)
    pause: bool = False
    outside: str = ""


class LessonPartOut(BaseModel):
    lines: list[LessonLineOut]
    again: list[LessonLineOut] = Field(default_factory=list)


class LessonProblem(BaseModel):
    id: str
    problem: str


class LessonMissing(BaseModel):
    idea: str
    text: str
    paragraphIds: list[str] = Field(default_factory=list)


class LessonCheckOut(BaseModel):
    unsupported: list[LessonProblem] = Field(default_factory=list)
    missing: list[LessonMissing] = Field(default_factory=list)
