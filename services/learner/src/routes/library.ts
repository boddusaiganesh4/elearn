/** Words shared by the library screens. */
import { t } from "../i18n";
import type { ClassGroup } from "../lib/library";

/** "Class 6 – A"; a class without a section keeps its own name. */
export const groupName = (g: ClassGroup): string => (g.section ? t("class.title_section", { grade: g.grade, section: g.section }) : g.classes[0].name);

export const countOf = (n: number, one: string, many: string, none?: string): string => (n === 0 && none ? t(none) : n === 1 ? t(one) : t(many, { n }));
