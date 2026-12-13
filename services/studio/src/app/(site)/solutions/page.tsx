import type { Metadata } from "next";
import { CtaBand, PageHero } from "@/components/site/Page";

export const metadata: Metadata = { title: "Solutions — eLearn AI" };

const FOR = [
  {
    id: "teachers", title: "For teachers", text: "Prepare a chapter in your students' language without typing it all yourself, and stay in charge of what they see.",
    points: ["Upload a chapter and get a draft to check, not a blank page", "Work through the doubtful lines first, with the English source beside them", "See what the class found confusing and fix that sentence", "Answer students' questions from the same place"],
  },
  {
    id: "students", title: "For students", text: "Learn the idea in the language you think in, then move to English when you are ready.",
    points: ["Switch between simple, standard and English at any sentence", "Listen with the words highlighted", "Study without internet on a basic Android phone", "Ask a question and get an answer from your own chapter"],
  },
  {
    id: "leaders", title: "For school leaders", text: "Give every class the same quality of support, with a clear record of who approved what.",
    points: ["Admin-verified staff accounts and roles", "Approval before anything reaches a student", "An activity log and class insights", "Runs on your own server, with no per-student fee"],
  },
];

export default function Solutions() {
  return (
    <>
      <PageHero title="Built for classrooms that learn in one language and are examined in another">A chapter in the home language first, then the same idea in English, on the phones families already have.</PageHero>
      <div className="site-body">
        {FOR.map((f) => (
          <section key={f.id} id={f.id} className="feature-row block" aria-labelledby={`${f.id}-h`}>
            <div>
              <h2 id={`${f.id}-h`}>{f.title}</h2>
              <p>{f.text}</p>
            </div>
            <ul>{f.points.map((p) => <li key={p}>{p}</li>)}</ul>
          </section>
        ))}
        <section className="block" aria-labelledby="why">
          <h2 id="why">Why the home language matters</h2>
          <p>India&apos;s National Education Policy 2020 says the medium of instruction should be the home or local language at least until Grade 5, and preferably until Grade 8 (<a href="https://prsindia.org/policy/report-summaries/national-education-policy-2020" rel="noreferrer">PRS summary of the policy</a>). eLearn AI helps teachers provide that material alongside the English they will be examined in.</p>
        </section>
        <CtaBand title="Start with one chapter" text="Free to use. A teacher account takes a minute." />
      </div>
    </>
  );
}
