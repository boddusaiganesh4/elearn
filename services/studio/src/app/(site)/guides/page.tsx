import type { Metadata } from "next";
import { CtaBand, PageHero } from "@/components/site/Page";

export const metadata: Metadata = { title: "Resources — eLearn AI" };

const FAQ: [string, string][] = [
  ["What files can I upload?", "A PDF or a plain text file up to 50 MB, one chapter at a time. You can also paste the text."],
  ["Which languages can a class learn in?", "Hindi, Kannada, Tamil, Telugu, Marathi, Bengali, Gujarati, Malayalam, Odia, Punjabi and Assamese can be chosen. Quality differs between languages, so have a speaker of the language check the first chapter."],
  ["How long does drafting take?", "Usually a few minutes for a chapter. On the free AI tier a long chapter can pause until the limit resets, then carries on by itself."],
  ["Why can't my new account create a class?", "The school admin has to verify new teacher and reviewer accounts first."],
  ["Do students need internet?", "Only to sign in and download a chapter, and to ask the tutor a new question. Reading, listening and practice work offline."],
  ["Can I use a textbook that is under copyright?", "Mark it as restricted when you add the chapter. Do not publish licensed text to a public server."],
];

export default function Guides() {
  return (
    <>
      <PageHero title="Guides and help" cover="science/bulb/0">How to get your first lesson to your students, and answers to common questions.</PageHero>
      <div className="site-body">
        <section id="start" className="block" aria-labelledby="start-h">
          <h2 id="start-h">Getting started</h2>
          <ul className="tiles3">
            <li className="tile3">
              <h3>Teachers</h3>
              <ol className="steps">
                <li>Create your account and wait for the admin to verify it.</li>
                <li>Create a class and choose its language.</li>
                <li>Add a chapter and upload a PDF or paste the text.</li>
                <li>Check the draft, then approve and publish.</li>
                <li>Add students and print the class card.</li>
              </ol>
            </li>
            <li className="tile3">
              <h3>Students</h3>
              <ol className="steps">
                <li>Open the learner app from the class card&apos;s QR code.</li>
                <li>Sign in with the account your teacher gave you.</li>
                <li>Download the chapter while you have internet.</li>
                <li>Read, listen, explore the map and practise.</li>
              </ol>
            </li>
          </ul>
        </section>
        <section id="accessibility" className="block" aria-labelledby="acc-h">
          <h2 id="acc-h">Accessibility</h2>
          <ul className="tiles3">
            <li className="tile3"><h3>Reading</h3><p>Reading levels, adjustable text size and spacing, and light and dark themes in the learner app.</p></li>
            <li className="tile3"><h3>Listening</h3><p>Sentence-by-sentence audio with highlighting and a speed control.</p></li>
            <li className="tile3"><h3>Keyboard and screen readers</h3><p>Pages are built to work with a keyboard and are checked with automated accessibility tests. Testing with screen-reader users is still to be done.</p></li>
          </ul>
        </section>
        <section id="faq" className="block faq" aria-labelledby="faq-h">
          <h2 id="faq-h">Help and FAQ</h2>
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </section>
        <section id="research" className="block" aria-labelledby="res-h">
          <h2 id="res-h">Why it works this way</h2>
          <p>Recalling something strengthens memory more than reading it again. A 2021 systematic review of classroom experiments found that most effects of this retrieval practice were medium or large (<a href="https://link.springer.com/article/10.1007/s10648-021-09595-9" rel="noreferrer">Agarwal, Nunes and Blunt, Educational Psychology Review</a>). That is why chapters come with flashcards, quizzes and a daily review. We have not yet measured the effect of eLearn AI itself.</p>
        </section>
        <CtaBand title="Still stuck?" text="Send us your question." href="/contact?topic=help" label="Ask for help" />
      </div>
    </>
  );
}
