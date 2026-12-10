import type { FieldError } from "@/lib/schemas";

export type ProblemCode =
  | "validation_failed"
  | "not_found"
  | "unauthorized"
  | "forbidden"
  | "conflict"
  | "locked"
  | "quota_exhausted"
  | "upstream_unavailable"
  | "unsupported_media"
  | "payload_too_large"
  | "hash_mismatch"
  | "schema_mismatch"
  | "internal_error";

export const TITLES: Record<ProblemCode, string> = {
  validation_failed: "The request is not valid",
  not_found: "Not found",
  unauthorized: "Sign in again",
  forbidden: "Not allowed",
  conflict: "Conflict with the current state",
  locked: "Locked by another editor",
  quota_exhausted: "Too many requests",
  upstream_unavailable: "A required service is unavailable",
  unsupported_media: "Unsupported file type",
  payload_too_large: "Too large",
  hash_mismatch: "Hash mismatch",
  schema_mismatch: "Schema mismatch",
  internal_error: "Something went wrong",
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ProblemCode,
    detail: string,
    public extra: { errors?: FieldError[]; retryAfterSeconds?: number; [k: string]: unknown } = {},
  ) {
    super(detail);
  }
}

export const fail = {
  validation: (detail: string, errors?: FieldError[]) => new ApiError(422, "validation_failed", detail, { errors }),
  notFound: (detail: string) => new ApiError(404, "not_found", detail),
  conflict: (detail: string) => new ApiError(409, "conflict", detail),
  locked: (detail: string, extra: Record<string, unknown> = {}) => new ApiError(423, "locked", detail, extra),
  upstream: (detail: string) => new ApiError(503, "upstream_unavailable", detail),
  forbidden: (detail: string) => new ApiError(403, "forbidden", detail),
};

