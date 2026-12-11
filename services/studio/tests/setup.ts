import { beforeAll } from "vitest";
import { seedAdmin } from "./helpers";

beforeAll(async () => {
  await seedAdmin();
});
