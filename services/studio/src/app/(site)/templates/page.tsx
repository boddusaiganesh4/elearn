import type { Metadata } from "next";
import { cookies } from "next/headers";
import { CtaBand, PageHero } from "@/components/site/Page";
import { UseTemplate } from "@/components/site/UseTemplate";
import { TEMPLATES } from "@/content/templates";
import { SESSION_COOKIE } from "@/lib/auth/cookie";

export const metadata: Metadata = { title: "Templates — eLearn AI" };

export default async function Templates() {
  const signedIn = (await cookies()).has(SESSION_COOKIE);
  return (
    <>
      <PageHero title="Start from a ready chapter">Short chapters written for eLearn AI. Use one to see the whole journey, or download it, change it and make it your own.</PageHero>
      <div className="site-body">
        <ul className="tiles3">
          {TEMPLATES.map((t) => (
            <li key={t.file} className="tile3">
              <p className="meta">Class {t.grade} · {t.subject}</p>
              <h2 style={{ margin: 0, fontSize: "1.15rem" }}>{t.title}</h2>
              <p>{t.about}</p>
              <p className="acts">
                <UseTemplate {...t} signedIn={signedIn} />
                <a className="btn2" href={`/lesson-templates/${t.file}`} download>Download text<span className="sr-only">: {t.title}</span></a>
              </p>
            </li>
          ))}
        </ul>
        <CtaBand title="Have your own chapter?" text="Upload the PDF after you sign in." />
      </div>
    </>
  );
}
