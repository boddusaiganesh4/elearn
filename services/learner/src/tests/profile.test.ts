import { beforeEach, describe, expect, it } from "vitest";
import { getProfile, updateProfile } from "../db/db";
import { resetDb } from "./helpers";

beforeEach(async () => {
  await resetDb();
});

describe("profile saves", () => {
  it("keeps every change when two saves run at once", async () => {
    await getProfile();
    await Promise.all([updateProfile({ sharePrompted: true, shareProgress: true }), updateProfile({ uiLang: "hi" })]);
    expect(await getProfile()).toMatchObject({ sharePrompted: true, shareProgress: true, uiLang: "hi" });
  });
});
