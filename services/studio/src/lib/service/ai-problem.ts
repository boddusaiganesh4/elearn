import { ApiError } from "@/lib/http";
import { UpstreamError } from "@/lib/upstream";

/** Map a pipeline failure to the studio's problem: quota (429 with retry), unusable output (422), anything else 503. */
export function aiProblem(e: unknown, what: string): ApiError {
  if (e instanceof UpstreamError && e.problem.status === 429) {
    return new ApiError(429, "quota_exhausted", `The AI service has used today's quota. Try again later or write the ${what} yourself.`, { retryAfterSeconds: e.problem.retryAfterSeconds });
  }
  if (e instanceof UpstreamError && e.problem.status === 422) return new ApiError(422, "schema_mismatch", `The AI did not return a usable ${what}. Try again or write it yourself.`);
  return new ApiError(503, "upstream_unavailable", "The AI service is not available right now. Try again in a minute.");
}
