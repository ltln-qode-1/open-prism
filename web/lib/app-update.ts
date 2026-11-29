export type AppUpdate = { version: string; url: string };

const RELEASES = "https://github.com/nttung245/open-prism/releases";
const VERSION =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-[a-zA-Z\d.-]+)?(?:\+[a-zA-Z\d.-]+)?$/;
const STABLE_TAG = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function updateFromRelease(
  installedVersion: string,
  release: unknown,
): AppUpdate | null {
  if (
    !release ||
    typeof release !== "object" ||
    !("tag_name" in release) ||
    typeof release.tag_name !== "string" ||
    !("draft" in release) ||
    release.draft !== false ||
    !("prerelease" in release) ||
    release.prerelease !== false
  ) {
    return null;
  }

  const current = installedVersion.match(VERSION);
  const latest = release.tag_name.match(STABLE_TAG);
  if (!current || !latest) return null;

  let order = 0;
  for (let i = 1; i <= 3; i++) {
    const installed = Number(current[i]);
    const published = Number(latest[i]);
    if (!Number.isSafeInteger(installed) || !Number.isSafeInteger(published)) {
      return null;
    }
    if (order === 0) order = published - installed;
  }
  if (order < 0 || (order === 0 && !current[4])) return null;

  return {
    version: release.tag_name.slice(1),
    url: `${RELEASES}/tag/${release.tag_name}`,
  };
}
