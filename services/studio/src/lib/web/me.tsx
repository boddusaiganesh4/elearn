"use client";

import { createContext, useContext } from "react";

export type Role = "admin" | "teacher" | "reviewer" | "student";
export type ClassRole = "teacher" | "reviewer" | "student";
export type Me = {
  id: string;
  name: string;
  email: string;
  role: Role;
  mustChangePassword: boolean;
  /** False until the school admin verifies an account the person made themselves. */
  approved: boolean;
  hasPassword: boolean;
  providers: ("google" | "microsoft")[];
  classes: { classCode: string; role: ClassRole }[];
};

export const MeContext = createContext<Me | null>(null);

/** The signed-in person. Pages render inside the Shell, which loads this before showing them. */
export function useMe(): Me | null {
  return useContext(MeContext);
}

/** "teacher" may change a class; "reviewer" may read it and sign off. Admins count as teachers. */
export function classRoleOf(me: Me | null, classCode: string): "teacher" | "reviewer" | null {
  if (!me) return null;
  if (me.role === "admin") return "teacher";
  const role = me.classes.find((c) => c.classCode === classCode)?.role;
  return role === "teacher" || role === "reviewer" ? role : null;
}
