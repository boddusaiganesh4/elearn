import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Art } from "@/components/flow/Cover";
import { CtaBand, PageHero, tint } from "@/components/site/Page";
import { UseTemplate } from "@/components/site/UseTemplate";
import { TEMPLATES } from "@/content/templates";
import { SESSION_COOKIE } from "@/lib/auth/cookie";

/** A drawing for each ready chapter, by its file. */
const COVERS: Record<string, string> = {
  "exploring-magnets.txt": "science/atom/0", "how-plants-make-food.txt": "biology/leaf/1", "the-water-cycle.txt": "science/telescope/1",
  "understanding-fractions.txt": "maths/dots/0", "how-a-panchayat-works.txt": "social/monument/0", "the-cell.txt": "science/microscope/2",
};

export const metadata: Metadata = { title: "Templates — eLearn AI" };

export default async function Templates() {
  const signedIn = (await cookies()).has(SESSION_COOKIE);
  return (
    <>
      <PageHero title="Start from a ready chapter" cover="english/notes/0">Short chapters written for eLearn AI. Use one to see the whole journey, or download it, change it and make it your own.</PageHero>
      <div className="site-body">
        <ul className="tiles3 covered">
          {TEMPLATES.map((t) => (
            <li key={t.file} className="tile3" style={tint(COVERS[t.file]).style}>
              <div className="tile-art"><Art name={tint(COVERS[t.file]).art} /></div>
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
