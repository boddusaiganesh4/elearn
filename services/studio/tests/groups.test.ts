import { describe, expect, it } from "vitest";
import { classCrumbs, groupClasses, groupHref, groupName, subjectTone } from "@/lib/web/groups";
import { mergeRosterFiles, mergeStudents, type Member } from "@/lib/web/roster";
import type { ClassView } from "@/lib/types";

const cls = (classCode: string, subject: string, grade: number, section?: string): ClassView =>
  ({ classCode, name: `${subject} ${classCode}`, subject, grade, language: "hi", createdAt: "2026-12-25T00:00:00.000Z", ...(section ? { section } : {}) });

describe("classes grouped by grade and section", () => {
  const list = [cls("SCI6BB", "Science", 6, "B"), cls("CLUB66", "Biology", 6), cls("SCI6AA", "Science", 6, "A"), cls("MAT6AA", "Mathematics", 6, "a "), cls("SCI5AA", "Science", 5, "A")];

  it("makes one class of the subjects of a grade and section, lowest grade first, classes on their own last", () => {
    const groups = groupClasses(list);
    expect(groups.map(groupName)).toEqual(["Class 5 – A", "Class 6 – A", "Class 6 – B", "Biology CLUB66"]);
    expect(groups[1].subjects.map((c) => c.subject)).toEqual(["Mathematics", "Science"]);
    expect(groups.map(groupHref)).toEqual(["/class/5-a", "/class/6-a", "/class/6-b", "/classes/CLUB66"]);
  });

  it("leads back through the class to the subject, and straight to a class on its own", () => {
    expect(classCrumbs(list[2], "SCI6AA").map((c) => [c.label, c.href])).toEqual([["Classes", "/"], ["Class 6 – A", "/class/6-a"], ["Science", "/classes/SCI6AA"]]);
    expect(classCrumbs(list[1], "CLUB66").map((c) => c.label)).toEqual(["Classes", "Biology CLUB66"]);
    expect(classCrumbs(null, "SCI6AA").map((c) => c.label)).toEqual(["Classes", "SCI6AA"]);
  });

  it("gives a subject the same colour in every class", () => {
    expect(["Science", "Social Science", "Mathematics", "English", "Hindi", "Music"].map(subjectTone)).toEqual(["green", "teal", "blue", "orange", "purple", "blue"]);
  });

  it("lists each student once with the subjects they are in, leaving staff out", () => {
    const m = (userId: string, name: string, role: Member["role"] = "student"): Member => ({ userId, name, email: `${userId}@school.example`, role, disabled: false, addedAt: "" });
    const merged = mergeStudents([
      { classCode: "SCI6AA", members: [m("t", "Teacher", "teacher"), m("b", "Bina"), m("a", "Asha")] },
      { classCode: "MAT6AA", members: [m("a", "Asha")] },
    ]);
    expect(merged.map((s) => [s.name, s.codes])).toEqual([["Asha", ["SCI6AA", "MAT6AA"]], ["Bina", ["SCI6AA"]]]);
  });

  it("makes one student list file from each subject's download, keeping the server's quoting", () => {
    const file = (...rows: string[]) => ["name,email,role,added,account", ...rows].join("\r\n") + "\r\n";
    const out = mergeRosterFiles([
      { subject: "Science", csv: file('"Teacher","t@school.example","teacher","2026-01-01","active"', '"\'=Asha ""A"", R","a@school.example","student","2026-03-01","active"') },
      { subject: "Mathematics", csv: file('"\'=Asha ""A"", R","a@school.example","student","2026-02-01","active"') },
    ]);
    expect(out).toBe(file('"\'=Asha ""A"", R","a@school.example","Science; Mathematics","2026-02-01","active"').replace("name,email,role", "name,email,subjects"));
  });
});
