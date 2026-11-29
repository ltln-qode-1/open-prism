import { SearchQuery } from "@codemirror/search";
import { EditorSelection, EditorState } from "@codemirror/state";
import { describe, expect, it } from "vitest";
import { countMatches, describeMatches, matchFrom } from "./search-panel";

function stateWith(doc: string, anchor = 0, head = anchor) {
  return EditorState.create({
    doc,
    selection: EditorSelection.single(anchor, head),
  });
}

const query = (search: string, options: Partial<SearchQuery> = {}) =>
  new SearchQuery({ search, ...options });

describe("countMatches", () => {
  it("counts every match and finds the selected one", () => {
    const doc = "a cat, a Cat, a cat";
    expect(countMatches(stateWith(doc), query("cat"))).toEqual({
      total: 3,
      current: null,
      more: false,
    });
    // The selection is the second match.
    expect(countMatches(stateWith(doc, 9, 12), query("cat"))).toMatchObject({
      total: 3,
      current: 2,
    });
    expect(
      countMatches(stateWith(doc), query("cat", { caseSensitive: true })),
    ).toMatchObject({ total: 2 });
  });

  it("supports whole words and regular expressions", () => {
    const doc = String.raw`\section{A} \subsection{B} \section*{C}`;
    expect(
      countMatches(stateWith(doc), query("section", { wholeWord: true })),
    ).toMatchObject({ total: 2 });
    expect(
      countMatches(
        stateWith(doc),
        query(String.raw`\\(sub)?section\{`, { regexp: true }),
      ),
    ).toMatchObject({ total: 2 });
  });

  it("stops counting at a limit", () => {
    const count = countMatches(stateWith("x".repeat(1500)), query("x"));
    expect(count).toMatchObject({ total: 1000, more: true });
  });

  it("has nothing to count without a valid query", () => {
    expect(countMatches(stateWith("text"), query(""))).toBeNull();
    expect(
      countMatches(stateWith("text"), query("(", { regexp: true })),
    ).toEqual("invalid");
  });
});

describe("matchFrom", () => {
  const doc = "one two one two one";

  it("finds the first match at or after a position", () => {
    expect(matchFrom(stateWith(doc), query("one"), 0)).toEqual({
      from: 0,
      to: 3,
    });
    // Typing more letters keeps the match under the cursor.
    expect(matchFrom(stateWith(doc), query("one"), 8)).toEqual({
      from: 8,
      to: 11,
    });
    expect(matchFrom(stateWith(doc), query("one"), 9)).toEqual({
      from: 16,
      to: 19,
    });
  });

  it("wraps around to the start", () => {
    expect(matchFrom(stateWith(doc), query("two"), 13)).toEqual({
      from: 4,
      to: 7,
    });
    expect(matchFrom(stateWith(doc), query("three"), 0)).toBeNull();
  });
});

describe("describeMatches", () => {
  it("reads as a short label", () => {
    expect(describeMatches(null)).toBe("");
    expect(describeMatches("invalid")).toBe("Invalid pattern");
    expect(describeMatches({ total: 0, current: null, more: false })).toBe(
      "No results",
    );
    expect(describeMatches({ total: 12, current: 3, more: false })).toBe(
      "3 of 12",
    );
    expect(describeMatches({ total: 12, current: null, more: false })).toBe(
      "12 results",
    );
    expect(describeMatches({ total: 1, current: null, more: false })).toBe(
      "1 result",
    );
    expect(describeMatches({ total: 1000, current: 7, more: true })).toBe(
      "7 of 1000+",
    );
  });
});
