import { describe, expect, it } from "vitest";
import { followed } from "../lib/deviceLanguage";

describe("the phone's language setting", () => {
  it("changes the app only when the setting itself changed", () => {
    expect(followed("te-IN", "en", "en")).toBe("te");
    expect(followed("kn", "te", "en")).toBe("kn");
    expect(followed("en-IN", "en", "hi")).toBeNull(); // chosen in the app, the phone stayed as it was
    expect(followed("hi-IN", null, "en")).toBeNull(); // the first look only remembers
    expect(followed("hi-IN", "en", "hi")).toBeNull();
    expect(followed("fr-FR", "en", "en")).toBeNull();
  });
});
