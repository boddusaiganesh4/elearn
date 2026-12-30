import type { Metadata } from "next";
import { ContactForm } from "@/components/site/ContactForm";
import { PageHero } from "@/components/site/Page";

export const metadata: Metadata = { title: "Contact — eLearn AI" };

export default async function Contact({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const { topic } = await searchParams;
  return (
    <>
      <PageHero title="Talk to us about your school" cover="language/lamp/1">Ask about rolling eLearn AI out, data and privacy, or anything that is not working.</PageHero>
      <div className="site-body contact">
        <ContactForm topic={topic} />
        <div>
          <h2 style={{ marginTop: 0 }}>What happens next</h2>
          <ol className="steps">
            <li>Your message is saved for the eLearn admin running this site.</li>
            <li>They reply to the email address you give.</li>
            <li>No mailing lists: your details are used only to answer you.</li>
          </ol>
          <p>There is no sales team and nothing to buy: eLearn AI is free to use.</p>
        </div>
      </div>
    </>
  );
}
