/**
 * Subjects of the same grade and section are one class, to a teacher here and to a student in the learner app (which
 * groups the same way). A class without a section stands on its own.
 */
export function sectionKey(c: { classCode: string; grade: number; section?: string | null }): string {
  const section = c.section?.trim().toLowerCase();
  return section ? `${c.grade}-${section}` : c.classCode;
}
