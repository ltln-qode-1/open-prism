import { connection } from "next/server";
import { type AppUpdate, updateFromRelease } from "@/lib/app-update";
import { version } from "@/package.json";

const LATEST_RELEASE =
  "https://api.github.com/repos/nttung245/open-prism/releases/latest";
const CACHE_MS = 2 * 60_000;

// All visitors share the same public metadata and any in-flight check.
let lastCheck: { result: Promise<AppUpdate | null>; expiresAt: number } | null =
  null;

async function checkForUpdate(): Promise<AppUpdate | null> {
  try {
    const response = await fetch(LATEST_RELEASE, {
      cache: "no-store",
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "OpenPrism/update-check",
      },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    return response.ok
      ? updateFromRelease(version, await response.json())
      : null;
  } catch {
    // An offline or rate-limited update check should not interrupt the editor.
    return null;
  }
}

export async function GET() {
  await connection();
  if (!lastCheck || Date.now() >= lastCheck.expiresAt) {
    lastCheck = {
      result: checkForUpdate(),
      expiresAt: Date.now() + CACHE_MS,
    };
  }
  return Response.json(await lastCheck.result, {
    headers: { "Cache-Control": "no-store" },
  });
}
