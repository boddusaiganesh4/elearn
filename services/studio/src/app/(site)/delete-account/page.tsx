import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/site/Page";

export const metadata: Metadata = { title: "Delete your account — eLearn AI" };

export default function DeleteAccount() {
  return (
    <>
      <PageHero title="Delete your account" cover="social/scroll/0">You can remove your eLearn AI account and your sign-in whenever you like. It cannot be undone.</PageHero>
      <div className="site-body">
        <section className="block" aria-labelledby="how-h">
          <h2 id="how-h">How to delete it yourself</h2>
          <ol className="steps">
            <li>In the learner app, open <strong>Settings</strong> then <strong>Account</strong> and choose <strong>Delete my account</strong>. Teachers and reviewers use <strong>Settings</strong> in the studio, at the bottom of the page.</li>
            <li>Enter your password to confirm. If you only ever signed in with Google or Microsoft, type your email address instead.</li>
            <li>Your account is removed at once and you are signed out.</li>
          </ol>
          <p>You can also do this on the web: <Link href="/login">sign in</Link>, open Settings and choose Delete my account.</p>
        </section>

        <section className="block panel" aria-labelledby="gone-h">
          <h2 id="gone-h">What is deleted</h2>
          <ul>
            <li>Your account, name and email address.</li>
            <li>Your password, your Google or Microsoft sign-in links and every signed-in device.</li>
            <li>Your place in every class, the record of which chapters you downloaded, and any messages you sent us through the contact form.</li>
            <li>Your name on the class activity log. It shows as &ldquo;Deleted account&rdquo;.</li>
          </ul>
        </section>

        <section className="block panel" aria-labelledby="kept-h">
          <h2 id="kept-h">What stays, and why</h2>
          <ul>
            <li><strong>Anonymous class history.</strong> What learners asked and did in a class is stored under a random code made on the phone, not under your account. After you delete your account it no longer points to anyone. It stays so the class totals still make sense for the teacher.</li>
            <li><strong>Lessons you made.</strong> Chapters belong to the class, so they stay. Your name is removed from them.</li>
            <li><strong>On your phone.</strong> Downloaded chapters and your progress stay on the phone until you choose <em>Erase everything</em> in Settings, Data and privacy, or clear the app&apos;s storage.</li>
          </ul>
          <p>A teacher can download the class list before it changes. That list is kept by the teacher on behalf of the school, not by us.</p>
        </section>

        <section className="block" aria-labelledby="stuck-h">
          <h2 id="stuck-h">Cannot sign in, or need help?</h2>
          <p>If you have lost your password, use <Link href="/login">Forgot your password</Link> first. If you cannot get in or deletion is refused (for example, you are the only teacher of a class), <Link href="/contact?topic=help">contact us</Link> and we will pass your request to your school admin.</p>
        </section>
      </div>
    </>
  );
}
