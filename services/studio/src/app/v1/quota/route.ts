import { json, route } from "@/lib/http";
import { getQuota } from "@/lib/clients/pipeline";
import { asUnavailable } from "@/lib/upstream";

export const GET = route(async () => {
  try {
    return json(await getQuota());
  } catch (e) {
    return asUnavailable(e, "pipeline");
  }
});
