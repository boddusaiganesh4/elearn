import type { Metadata } from "next";
import { CtaBand, PageHero } from "@/components/site/Page";

export const metadata: Metadata = { title: "For schools — eLearn AI" };

export default function ForSchools() {
  return (
    <>
      <PageHero title="eLearn AI for your school" cover="social/monument/0">One studio for your staff, a light app for your students, and your data on a server you control.</PageHero>
      <div className="site-body">
        <section className="block" aria-labelledby="roles">
          <h2 id="roles">Who does what</h2>
          <ul className="tiles3">
            <li className="tile3"><h3>School admin</h3><p>Verifies new staff accounts, adds people one by one or from a CSV file, and sees an activity log.</p></li>
            <li className="tile3"><h3>Teachers</h3><p>Create classes, upload chapters, check the drafts, publish, and add their students.</p></li>
            <li className="tile3"><h3>Reviewers</h3><p>Check and sign off chapters, for schools that want a second pair of eyes.</p></li>
            <li className="tile3"><h3>Students</h3><p>Use the learner app with the account their teacher gives them.</p></li>
          </ul>
        </section>
        <section className="block" aria-labelledby="rollout">
          <h2 id="rollout">Rolling it out</h2>
          <ol className="steps">
            <li>Install the studio on a school computer or your own server. It needs no separate database.</li>
            <li>The admin signs in, sets a new password and invites or verifies teachers.</li>
            <li>One teacher takes one chapter from upload to published. Check the language quality with a native speaker.</li>
            <li>Students join with the printable class card, download the chapter once on Wi-Fi and study offline.</li>
            <li>Add more classes once the first one has worked.</li>
          </ol>
        </section>
        <section className="block" aria-labelledby="data">
          <h2 id="data">Data and privacy</h2>
          <ul className="tiles3">
            <li className="tile3"><h3>Stored by you</h3><p>Accounts, classes and lessons stay on the server you run. Passwords are stored only as salted hashes.</p></li>
            <li className="tile3"><h3>What the AI sees</h3><p>With a Gemini key set, chapter text and students&apos; tutor questions are sent to Google to be processed. Google may use free-tier input to improve its products, so do not put personal details in chapters.</p></li>
            <li className="tile3"><h3>No advertising</h3><p>There are no ads or third-party trackers. Class insights are shown for groups, with a minimum group size.</p></li>
            <li className="tile3"><h3>Your obligations</h3><p>A school is responsible for how it handles children&apos;s data. Review your duties under India&apos;s DPDP Act before a rollout.</p></li>
          </ul>
        </section>
        <CtaBand title="Planning a rollout?" text="Tell us about your school and what you want to try." href="/contact" label="Contact us" />
      </div>
    </>
  );
}
