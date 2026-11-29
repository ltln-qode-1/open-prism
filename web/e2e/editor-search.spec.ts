import { expect, test } from "@playwright/test";
import { ACCESS_TOKEN, API_URL } from "./env";

// The editor draws only the lines on screen, so the browser's own find cannot see the rest of
// a long file: Ctrl+F opens the editor's find and replace from anywhere in the workspace.
test("Ctrl+F finds and replaces text anywhere in a long LaTeX file", async ({
  page,
  request,
}) => {
  const headers = { authorization: `Bearer ${ACCESS_TOKEN}` };
  const created = await request.post(`${API_URL}/projects`, {
    headers,
    data: { name: "Find in a long file" },
  });
  expect(created.ok()).toBe(true);
  const { id } = (await created.json()) as { id: string };
  const lines = Array.from(
    { length: 400 },
    (_, i) => `Paragraph ${i + 1} filler text.`,
  );
  const source = [
    String.raw`\documentclass{article}`,
    String.raw`\begin{document}`,
    ...lines,
    "The needle word is here.",
    String.raw`\end{document}`,
  ].join("\n");
  const saved = await request.put(`${API_URL}/projects/${id}/files/main.tex`, {
    headers: { ...headers, "content-type": "text/plain" },
    data: source,
  });
  expect(saved.ok()).toBe(true);

  await page.goto(`/login?token=${ACCESS_TOKEN}`);
  await expect(page.getByRole("heading", { name: "Open Prism" })).toBeVisible();
  await page.goto(`/project/${id}`);
  const needleLine = page.locator(".cm-line", { hasText: "needle word" });
  await expect(page.locator(".cm-line").first()).toBeVisible();
  await expect(needleLine).toHaveCount(0);

  // Focus is outside the editor, in the file tree.
  await page
    .getByRole("navigation", { name: "Project files" })
    .getByTitle("main.tex", { exact: true })
    .click();
  await page.keyboard.press("Control+f");
  const find = page.getByRole("textbox", { name: "Find", exact: true });
  await expect(find).toBeFocused();

  const count = page.getByRole("search", { name: "Find and replace" });
  await page.keyboard.type("needle");
  await expect(count).toContainText("1 of 1");
  await expect(needleLine).toBeInViewport();

  await find.fill("filler");
  await expect(count).toContainText("1 of 400");
  await page.keyboard.press("Enter");
  await expect(count).toContainText("2 of 400");
  await page.keyboard.press("Shift+Enter");
  await expect(count).toContainText("1 of 400");
  await find.fill("(");
  await page.getByRole("button", { name: "Use regular expression" }).click();
  await expect(count).toContainText("Invalid pattern");
  await page.getByRole("button", { name: "Use regular expression" }).click();

  await find.fill("needle");
  await page
    .getByRole("textbox", { name: "Replace", exact: true })
    .fill("haystack");
  await page.getByRole("button", { name: "Replace all" }).click();
  await expect(
    page.locator(".cm-line", { hasText: "haystack word" }),
  ).toBeVisible();
  await expect(count).toContainText("No results");

  await find.press("Escape");
  await expect(find).toBeHidden();
  await expect(page.locator(".cm-content")).toBeFocused();
});
