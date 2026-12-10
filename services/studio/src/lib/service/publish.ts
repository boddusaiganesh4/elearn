import { fail, ApiError } from "@/lib/http";
import { log } from "@/lib/log";
import { downloadArtifact } from "@/lib/clients/pipeline";
import { assignChapter, registryVersion, uploadPack } from "@/lib/clients/registry";
import { UpstreamError } from "@/lib/upstream";
import { getChapterRow, setChapter } from "@/lib/service/chapters";

export type PublishResult = { chapterId: string; version: number; manifestUrl: string };

/** Registry says the version is stale: refresh publishedVersion and ask the teacher to rebuild. */
async function handleStale(classCode: string, chapterId: string): Promise<never> {
  let latest = 0;
  try {
    latest = await registryVersion(classCode, chapterId);
  } catch {
    log("warn", "could not refresh registry version", undefined, { classCode, chapterId });
  }
  await setChapter(classCode, chapterId, { status: "approved", ...(latest ? { publishedVersion: latest } : {}) });
  throw fail.conflict(
    latest
      ? `The registry already has version ${latest}. Build the chapter again so it becomes version ${latest + 1}.`
      : "The registry rejected this version. Build the chapter again.",
  );
}

export async function publish(classCode: string, chapterId: string, body: unknown): Promise<PublishResult> {
  const row = await getChapterRow(classCode, chapterId);
  if (row.status !== "built" || row.job?.kind !== "build") throw fail.conflict(`Only a built chapter can be published, and this chapter is ${row.status}.`);
  const changelog = typeof (body as { changelog?: unknown } | null)?.changelog === "string" ? ((body as { changelog: string }).changelog.trim() || undefined) : undefined;

  let zip: ArrayBuffer;
  try {
    zip = await downloadArtifact(row.job.jobId);
  } catch (e) {
    if (e instanceof UpstreamError && e.problem.status === 409) throw fail.conflict("The pipeline has not finished this pack yet.");
    throw new ApiError(503, "upstream_unavailable", "The pack could not be downloaded from the pipeline. Try again in a minute.");
  }

  let version: number;
  let manifestUrl: string;
  try {
    const info = await uploadPack(classCode, zip);
    version = info.version;
    manifestUrl = info.manifestUrl;
    await assignChapter(classCode, chapterId, version, changelog);
  } catch (e) {
    if (e instanceof UpstreamError && e.problem.status === 409) return handleStale(classCode, chapterId);
    const detail = e instanceof UpstreamError ? ` (${e.problem.code ?? e.problem.status})` : "";
    throw new ApiError(503, "upstream_unavailable", `The registry did not accept the pack${detail}. Nothing was published; try again in a minute.`);
  }
  await setChapter(classCode, chapterId, { status: "published", publishedVersion: version, publishedRevision: row.draftRevision, error: null });
  return { chapterId, version, manifestUrl };
}
