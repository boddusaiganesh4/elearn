import type { Metadata } from "next";
import { CtaBand, PageHero } from "@/components/site/Page";

export const metadata: Metadata = { title: "Features — eLearn AI" };

const FEATURES: { id: string; title: string; text: string; points: string[] }[] = [
  {
    id: "drafting", title: "AI lesson drafting",
    text: "Upload one chapter as a PDF or plain text. The studio shows the AI working through it, page by page, and hands you a draft to check.",
    points: ["Three reading levels: simple, standard and the English source", "Written in the class language, with the English kept alongside", "A glossary of key terms, comparison tables and common questions", "Every generated item points back to the paragraph it came from"],
  },
  {
    id: "mind-maps", title: "Mind maps",
    text: "A three-level map of the chapter that students can open, fold and zoom on a small phone screen.",
    points: ["Edit it as an outline or drag cards on the map", "Ask for one branch to be drafted again and compare before accepting", "Students jump from a card to the text, the tutor or a quiz", "A memory test hides cards and asks the student to recall them"],
  },
  {
    id: "audio", title: "Audio read-aloud",
    text: "Every sentence of the standard and simple text gets its own audio, so a student can listen while the words are highlighted.",
    points: ["Recorded once when the lesson is published", "Saved on the phone for listening without internet", "After an edit, only the changed sentences are downloaded again", "Falls back to the phone's own voice where a pack has none"],
  },
  {
    id: "practice", title: "Flashcards and quizzes",
    text: "Practice that brings a card back just before it would be forgotten.",
    points: ["Up to 12 flashcards and 8 quiz questions drafted per chapter", "Hints, explanations and feedback for wrong answers", "A daily review across chapters, using spaced repetition", "Teachers see which questions the class finds hard"],
  },
  {
    id: "tutor", title: "Study tutor",
    text: "Students ask in their own words. The tutor answers from the approved chapter only, and says so when the chapter does not cover it.",
    points: ["Saved answers work offline", "Can check understanding before showing an answer", "A question can be sent to the teacher instead", "Replies you write appear in the student's app"],
  },
  {
    id: "review", title: "Teacher review",
    text: "The AI drafts; a teacher decides. Nothing is published until someone has approved it.",
    points: ["Numbers, equations, missing sources and doubtful lines come first", "Compare with the AI draft or the last published version", "A second reviewer can sign off from their own account", "Preview the lesson exactly as a student will see it"],
  },
];

export default function Features() {
  return (
    <>
      <PageHero title="Everything a chapter needs to be studied">One upload becomes a lesson a student can read, hear, explore and practise, in their own language and without internet.</PageHero>
      <div className="site-body">
        {FEATURES.map((f) => (
          <section key={f.id} id={f.id} className="feature-row block" aria-labelledby={`${f.id}-h`}>
            <div>
              <h2 id={`${f.id}-h`}>{f.title}</h2>
              <p>{f.text}</p>
            </div>
            <ul>{f.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </section>
        ))}
        <CtaBand title="Try it with your own chapter" text="Create an account, then upload a PDF or start from a template." />
      </div>
    </>
  );
}
