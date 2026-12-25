import { json, readJson, route } from "@/lib/http";
import { record, requireClassRole } from "@/lib/auth/core";
import { addMember, listMembers, membersCsv } from "@/lib/service/accounts";

/** The people in the class. ?format=csv downloads the list with emails, for teachers only. */
export const GET = route<{ classCode: string }>(async (req, { params, actor }) => {
  if (new URL(req.url).searchParams.get("format") !== "csv") {
    const teaches = await requireClassRole(actor, params.classCode, "teacher").then(() => true, () => false);
    return json(await listMembers(params.classCode, teaches));
  }
  await requireClassRole(actor, params.classCode, "teacher");
  const rows = await listMembers(params.classCode);
  await record(actor, "roster_exported", { classCode: params.classCode }, { people: rows.length });
  return new Response(membersCsv(rows), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="class-${params.classCode}-people.csv"` },
  });
}, { need: "member" });

/** Adds a person by email. A new student account may be made here; its temporary password is returned once. */
export const POST = route<{ classCode: string }>(async (req, { params, actor }) => {
  const added = await addMember(actor, params.classCode, await readJson(req));
  await record(actor, "member_added", { classCode: params.classCode }, { member: added.member.email, role: added.member.role });
  return json(added, 201);
}, { need: "teacher" });
