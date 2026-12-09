import { json, readJson, preflight, route } from "@/lib/http";
import { createClass, listClasses, parseCreateClass } from "@/lib/service/classes";

export const GET = route(async () => json(await listClasses()));
export const POST = route(async (req) => json(await createClass(parseCreateClass(await readJson(req))), 201));
export const OPTIONS = preflight(false);
