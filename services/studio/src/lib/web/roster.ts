/**
 * Students of a whole class (every subject of a grade and section). Each subject keeps its own list on the server, so
 * adding or removing one student means doing it once for each subject the teacher may change.
 */
import { del, get, messageOf, patch, post } from "@/lib/web/api";
import type { AppHome } from "@/lib/types";
import type { ClassRole } from "@/lib/web/me";

export type Member = { userId: string; name: string; email: string; role: ClassRole; disabled: boolean; addedAt: string; /** Students only, and only for people who may change it. */ home?: AppHome };
export type Added = { member: Member; temporaryPassword?: string; invited?: boolean };
/** `addedAt`: when they first joined any subject of the class. */
export type ClassStudent = { userId: string; name: string; email: string; disabled: boolean; addedAt: string; codes: string[]; home?: AppHome };
export type Missed = { classCode: string; message: string };

export const membersOf = (classCode: string) => get<Member[]>(`/v1/classes/${classCode}/members`);

/** One row per student, with the subjects they are in. */
export function mergeStudents(rosters: { classCode: string; members: Member[] }[]): ClassStudent[] {
  const people = new Map<string, ClassStudent>();
  for (const { classCode, members } of rosters) {
    for (const m of members) {
      if (m.role !== "student") continue;
      const person = people.get(m.userId) ?? { userId: m.userId, name: m.name, email: m.email, disabled: m.disabled, addedAt: m.addedAt, codes: [], ...(m.home ? { home: m.home } : {}) };
      if (m.addedAt < person.addedAt) person.addedAt = m.addedAt;
      person.home ??= m.home;
      person.codes.push(classCode);
      people.set(m.userId, person);
    }
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Adds a student to each of these classes. The first one decides: if it is refused (no name for a new account, a staff
 * address) nothing is added and the error is thrown. Later refusals are reported, not thrown.
 */
export async function addStudent(classCodes: string[], person: { email: string; name?: string; home?: AppHome }): Promise<Added & { missed: Missed[] }> {
  const body = { email: person.email, role: "student", ...(person.name?.trim() ? { name: person.name.trim() } : {}), ...(person.home ? { home: person.home } : {}) };
  const [first, ...rest] = classCodes;
  const added = await post<Added>(`/v1/classes/${first}/members`, body);
  const missed: Missed[] = [];
  for (const classCode of rest) {
    try {
      await post<Added>(`/v1/classes/${classCode}/members`, body);
    } catch (e) {
      missed.push({ classCode, message: messageOf(e) });
    }
  }
  return { ...added, missed };
}

/** What this student's app opens on. It belongs to the student, so one class is enough to set it. */
export const setHome = (classCode: string, userId: string, home: AppHome) => patch<Member>(`/v1/classes/${classCode}/members/${userId}`, { home });

export async function removeStudent(classCodes: string[], userId: string): Promise<Missed[]> {
  const missed: Missed[] = [];
  for (const classCode of classCodes) {
    try {
      await del(`/v1/classes/${classCode}/members/${userId}`);
    } catch (e) {
      missed.push({ classCode, message: messageOf(e) });
    }
  }
  return missed;
}

/** Puts the students of a class into a subject that was just made. Returns how many could not be added. */
export async function copyStudents(students: ClassStudent[], classCode: string): Promise<number> {
  let missed = 0;
  for (const s of students) {
    if (s.disabled) continue;
    try {
      await post<Added>(`/v1/classes/${classCode}/members`, { email: s.email, role: "student" });
    } catch {
      missed++;
    }
  }
  return missed;
}

/**
 * One list of the class's students from each subject's own download (name, email, role, added, account), with the
 * subjects each is in. The cells are kept exactly as the server wrote them, so its guard against spreadsheet formulas stays.
 */
export function mergeRosterFiles(files: { subject: string; csv: string }[]): string {
  const people = new Map<string, { name: string; email: string; added: string; account: string; subjects: string[] }>();
  for (const { subject, csv } of files) {
    for (const line of csv.split("\r\n").slice(1)) {
      const cells: string[] = line.match(/"(?:[^"]|"")*"/g) ?? [];
      const [name, email, role, added, account] = cells;
      if (cells.length !== 5 || role !== '"student"') continue;
      const person = people.get(email) ?? { name, email, added, account, subjects: [] };
      if (added < person.added) person.added = added;
      person.subjects.push(subject);
      people.set(email, person);
    }
  }
  const rows = [...people.values()].sort((a, b) => a.name.localeCompare(b.name))
    .map((p) => [p.name, p.email, `"${p.subjects.join("; ").replace(/"/g, '""').replace(/^(?=[=+\-@])/, "'")}"`, p.added, p.account].join(","));
  return ["name,email,subjects,added,account", ...rows].join("\r\n") + "\r\n";
}

/** The server writes each subject's download into its activity log, as it does from the Members page. */
export async function downloadClassList(subjects: { classCode: string; subject: string }[], filename: string): Promise<void> {
  const files = await Promise.all(subjects.map(async ({ classCode, subject }) => {
    const res = await fetch(`/v1/classes/${classCode}/members?format=csv`, { credentials: "same-origin", headers: { "X-Studio-Client": "web" } });
    if (!res.ok) throw new Error(`Download failed (${res.status})`);
    return { subject, csv: await res.text() };
  }));
  const url = URL.createObjectURL(new Blob([mergeRosterFiles(files)], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
