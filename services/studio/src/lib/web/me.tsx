"use client";

import { createContext, useContext } from "react";

export type Role = "admin" | "teacher" | "reviewer";
export type ClassRole = "teacher" | "reviewer";
export type Me = {
  id: string;
  name: string;
  role: Role;
  via: "shared" | "session" | "token" | "public";
  hasPassphrase: boolean;
  passkeys: number;
  classes: { classCode: string; role: ClassRole }[];
};

export const MeContext = createContext<Me | null>(null);

/** The signed-in person. Pages render inside the Shell, which loads this before showing them. */
export function useMe(): Me | null {
  return useContext(MeContext);
}

/** "teacher" may change a class; "reviewer" may read it and sign off. Admins and the shared token count as teachers. */
export function classRoleOf(me: Me | null, classCode: string): ClassRole | null {
  if (!me) return null;
  if (me.role === "admin" || me.via === "shared") return "teacher";
  return me.classes.find((c) => c.classCode === classCode)?.role ?? null;
}

/** True when sign-in is a personal account (not the shared local token). */
export const isAccount = (me: Me | null) => !!me && me.via !== "shared";
