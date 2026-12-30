import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/site/Page";

export const metadata: Metadata = { title: "Pricing — eLearn AI" };

const PLANS = [
  { name: "Teacher", price: "₹0", for: "One teacher trying it out", points: ["Your own classes and chapters", "All study tools for students", "Offline learner app"], href: "/register", label: "Create your account", featured: true },
  { name: "School", price: "₹0", for: "Self-hosted for your whole school", points: ["Everything in Teacher", "Admin, reviewers and student accounts", "Activity log and class insights", "Your data on your own server"], href: "/for-schools", label: "See how to roll out" },
  { name: "District or partner", price: "Talk to us", for: "Several schools together", points: ["Help with planning the rollout", "Language and quality checks", "Hosting options to be agreed"], href: "/contact?topic=rollout", label: "Contact us" },
];

export default function Pricing() {
  return (
    <>
      <PageHero title="Free to use" cover="maths/solids/0">There are no paid plans today. eLearn AI has no subscription and no per-student fee.</PageHero>
      <div className="site-body">
        <ul className="tiles3">
          {PLANS.map((p) => (
            <li key={p.name} className={`tile3${p.featured ? " featured" : ""}`}>
              <h2 className="meta">{p.name}</h2>
              <p className="price">{p.price}</p>
              <p>{p.for}</p>
              <ul>{p.points.map((x) => <li key={x}>{x}</li>)}</ul>
              <p className="acts"><Link className={`btn2${p.featured ? " solid" : ""}`} href={p.href}>{p.label}</Link></p>
            </li>
          ))}
        </ul>
        <section className="block faq" aria-labelledby="cost">
          <h2 id="cost">What can cost money</h2>
          <details><summary>The AI model</summary><p>Drafting uses a Google Gemini API key that you provide. The free tier has daily limits; if you turn on billing with Google, Google charges you directly.</p></details>
          <details><summary>Hosting</summary><p>You can run the studio on a computer you already have. A rented server or a domain name is your own cost.</p></details>
          <details><summary>Phones and data</summary><p>Students download a chapter once. After that they can study without using mobile data.</p></details>
        </section>
      </div>
    </>
  );
}
