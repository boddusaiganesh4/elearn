/**
 * Hands a file to the person, on the web and in the Android app. The app's web view ignores `<a download>`, so there the
 * file goes through Android's share sheet (save to Files or Drive, send to a friend). The result says what really
 * happened; a failure throws.
 */
import { Capacitor } from "@capacitor/core";
import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export type SaveResult = "shared" | "downloaded" | "cancelled";

function base64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.readAsDataURL(blob);
  });
}

const isCancel = (e: unknown): boolean => (e as Error)?.name === "AbortError" || /cancell?ed/i.test((e as Error)?.message ?? "");

async function shareNative(blob: Blob, name: string): Promise<SaveResult> {
  const { uri } = await Filesystem.writeFile({ path: `share/${name}`, data: await base64(blob), directory: Directory.Cache, recursive: true });
  try {
    await Share.share({ title: name, files: [uri] });
    return "shared";
  } catch (e) {
    if (isCancel(e)) return "cancelled";
    throw e;
  }
}

export async function saveFile(blob: Blob, name: string): Promise<SaveResult> {
  if (Capacitor.isNativePlatform()) return shareNative(blob, name);
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return "shared";
    } catch (e) {
      if (isCancel(e)) return "cancelled";
      // The browser refused to share this file: download it instead.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  return "downloaded";
}
