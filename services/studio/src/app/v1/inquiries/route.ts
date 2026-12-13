import { json, preflight, route } from "@/lib/http";
import { listInquiries } from "@/lib/service/inquiries";

export const GET = route(async () => json({ inquiries: await listInquiries() }), { admin: true });
export const OPTIONS = preflight(false);
