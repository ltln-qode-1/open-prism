import { describe, expect, it } from "vitest";
import { updateFromRelease } from "./app-update";

function published(tag: string) {
  return { tag_name: tag, draft: false, prerelease: false };
}

describe("updateFromRelease", () => {
  it("compares versions numerically and constructs the official release link", () => {
    expect(
      updateFromRelease("0.4.9", {
        ...published("v0.4.10"),
        html_url: "https://example.invalid",
      }),
    ).toEqual({
      version: "0.4.10",
      url: "https://github.com/nttung245/open-prism/releases/tag/v0.4.10",
    });
  });

  it.each([
    "0.4.10",
    "0.4.11",
    "1.0.0",
  ])("ignores a release that is not newer than %s", (installed) => {
    expect(updateFromRelease(installed, published("v0.4.10"))).toBeNull();
  });

  it("offers the stable release to a user running its prerelease", () => {
    expect(
      updateFromRelease("0.4.10-rc.1", published("v0.4.10"))?.version,
    ).toBe("0.4.10");
  });

  it("ignores drafts, prereleases and malformed payloads", () => {
    for (const release of [
      { ...published("v1.0.0"), draft: true },
      { ...published("v1.0.0"), prerelease: true },
      published("v1.0.0-beta"),
      published("not-a-version"),
      null,
    ]) {
      expect(updateFromRelease("0.4.10", release)).toBeNull();
    }
  });
});
