/**
 * Find and replace: CodeMirror's search, with a panel at the top of the editor in the app's
 * style that counts the matches and moves to the first one while the user types.
 */
import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  replaceAll,
  replaceNext,
  SearchQuery,
  search,
  setSearchQuery,
} from "@codemirror/search";
import type { EditorState, Extension } from "@codemirror/state";
import {
  EditorView,
  type Panel,
  runScopeHandlers,
  type ViewUpdate,
} from "@codemirror/view";

/** Counting stops here: a long document can have far more matches than are worth counting. */
const MAX_COUNTED = 1000;

export type MatchCount = {
  total: number;
  /** 1-based number of the match that is the main selection, if it is one. */
  current: number | null;
  /** More matches than `total` exist. */
  more: boolean;
};

/** The matches of `query`; `null` for an empty query, "invalid" for a broken pattern. */
export function countMatches(
  state: EditorState,
  query: SearchQuery,
): MatchCount | "invalid" | null {
  if (!query.search) return null;
  if (!query.valid) return "invalid";
  const { from, to } = state.selection.main;
  const cursor = query.getCursor(state);
  let total = 0;
  let current: number | null = null;
  for (let match = cursor.next(); !match.done; match = cursor.next()) {
    total += 1;
    if (match.value.from === from && match.value.to === to) current = total;
    if (total === MAX_COUNTED)
      return { total, current, more: !cursor.next().done };
  }
  return { total, current, more: false };
}

/** The first match that starts at or after `pos`, wrapping around to the start. */
export function matchFrom(
  state: EditorState,
  query: SearchQuery,
  pos: number,
): { from: number; to: number } | null {
  if (!query.valid) return null;
  const after = query.getCursor(state, pos).next();
  if (!after.done) return { from: after.value.from, to: after.value.to };
  const first = query.getCursor(state, 0, pos).next();
  return first.done ? null : { from: first.value.from, to: first.value.to };
}

export function describeMatches(
  count: ReturnType<typeof countMatches>,
): string {
  if (count === null) return "";
  if (count === "invalid") return "Invalid pattern";
  if (count.total === 0) return "No results";
  const total = `${count.total}${count.more ? "+" : ""}`;
  if (count.current !== null) return `${count.current} of ${total}`;
  return `${total} ${count.total === 1 && !count.more ? "result" : "results"}`;
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attributes: Record<string, string>,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes))
    node.setAttribute(name, value);
  if (text) node.textContent = text;
  return node;
}

function createPanel(view: EditorView): Panel {
  let query = getSearchQuery(view.state);
  // Where the cursor was when the user started typing a search, to look for matches from.
  let typedFrom: number | null = null;

  const find = element("input", {
    type: "text",
    placeholder: "Find",
    "aria-label": "Find",
    "main-field": "true",
    spellcheck: "false",
    autocomplete: "off",
  });
  const replace = element("input", {
    type: "text",
    placeholder: "Replace",
    "aria-label": "Replace",
    spellcheck: "false",
    autocomplete: "off",
  });
  const count = element("span", {
    class: "cm-op-search-count",
    "aria-live": "polite",
  });
  const toggle = (label: string, text: string) =>
    element(
      "button",
      { type: "button", "aria-label": label, title: label },
      text,
    );
  const caseSensitive = toggle("Match case", "Aa");
  const wholeWord = toggle("Match whole word", "ab");
  wholeWord.classList.add("cm-op-search-word");
  const regexp = toggle("Use regular expression", ".*");
  const button = (label: string, text: string, title = label) =>
    element("button", { type: "button", "aria-label": label, title }, text);
  const previous = button(
    "Previous match",
    "↑",
    "Previous match (Shift+Enter)",
  );
  const next = button("Next match", "↓", "Next match (Enter)");
  const close = button("Close", "×", "Close (Escape)");
  const replaceOne = button("Replace", "Replace", "Replace (Enter)");
  const replaceEvery = button(
    "Replace all",
    "Replace all",
    "Replace all (Ctrl+Enter)",
  );
  for (const textButton of [replaceOne, replaceEvery])
    textButton.classList.add("cm-op-search-text");
  // A click keeps the focus in the field the user is typing in.
  for (const node of [caseSensitive, wholeWord, regexp, previous, next])
    node.addEventListener("mousedown", (event) => event.preventDefault());

  const row = (...children: HTMLElement[]) => {
    const div = element("div", { class: "cm-op-search-row" });
    div.append(...children);
    return div;
  };
  const dom = element("div", {
    class: "cm-op-search",
    role: "search",
    "aria-label": "Find and replace",
  });
  dom.append(
    row(find, count, caseSensitive, wholeWord, regexp, previous, next, close),
    row(replace, replaceOne, replaceEvery),
  );

  const show = () => {
    if (find.value !== query.search) find.value = query.search;
    if (replace.value !== query.replace) replace.value = query.replace;
    caseSensitive.setAttribute("aria-pressed", String(query.caseSensitive));
    wholeWord.setAttribute("aria-pressed", String(query.wholeWord));
    regexp.setAttribute("aria-pressed", String(query.regexp));
    const matches = countMatches(view.state, query);
    find.setAttribute("aria-invalid", String(matches === "invalid"));
    count.textContent = describeMatches(matches);
  };

  const commit = (changes: Partial<SearchQuery> = {}) => {
    const updated = new SearchQuery({
      search: find.value,
      replace: replace.value,
      caseSensitive: query.caseSensitive,
      wholeWord: query.wholeWord,
      regexp: query.regexp,
      literal: query.literal,
      ...changes,
    });
    if (updated.eq(query)) return;
    const searchChanged =
      updated.search !== query.search ||
      updated.caseSensitive !== query.caseSensitive ||
      updated.wholeWord !== query.wholeWord ||
      updated.regexp !== query.regexp;
    query = updated;
    // Like a browser's find: show the first match from where the user started.
    typedFrom ??= view.state.selection.main.from;
    const match = searchChanged
      ? matchFrom(view.state, query, typedFrom)
      : null;
    view.dispatch({
      effects: [
        setSearchQuery.of(query),
        ...(match
          ? [EditorView.scrollIntoView(match.from, { y: "center" })]
          : []),
      ],
      selection: match ? { anchor: match.from, head: match.to } : undefined,
      userEvent: match ? "select.search" : undefined,
    });
    show();
  };

  find.addEventListener("input", () => commit());
  replace.addEventListener("input", () => commit());
  caseSensitive.addEventListener("click", () =>
    commit({ caseSensitive: !query.caseSensitive }),
  );
  wholeWord.addEventListener("click", () =>
    commit({ wholeWord: !query.wholeWord }),
  );
  regexp.addEventListener("click", () => commit({ regexp: !query.regexp }));
  const run = (command: (view: EditorView) => boolean) => () => {
    typedFrom = null;
    command(view);
  };
  previous.addEventListener("click", run(findPrevious));
  next.addEventListener("click", run(findNext));
  close.addEventListener("click", run(closeSearchPanel));
  replaceOne.addEventListener("click", run(replaceNext));
  replaceEvery.addEventListener("click", run(replaceAll));

  dom.addEventListener("keydown", (event) => {
    // Typing with an input method: Enter confirms the composed text.
    if (event.isComposing) return;
    if (runScopeHandlers(view, event, "search-panel")) {
      event.preventDefault();
    } else if (event.key === "Enter" && event.target === find) {
      event.preventDefault();
      run(event.shiftKey ? findPrevious : findNext)();
    } else if (event.key === "Enter" && event.target === replace) {
      event.preventDefault();
      run(event.ctrlKey || event.metaKey ? replaceAll : replaceNext)();
    }
  });

  return {
    dom,
    top: true,
    mount() {
      show();
      find.focus();
      find.select();
    },
    update(update: ViewUpdate) {
      let changed = update.docChanged || update.selectionSet;
      for (const transaction of update.transactions)
        for (const effect of transaction.effects)
          if (effect.is(setSearchQuery) && !effect.value.eq(query)) {
            // Changed from outside the panel, for example Mod-f with text selected.
            query = effect.value;
            typedFrom = null;
            changed = true;
          }
      if (changed) show();
    },
  };
}

const panelTheme = EditorView.theme({
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--border)" },
  ".cm-op-search": {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
    padding: "6px 8px",
    fontSize: "12px",
  },
  ".cm-op-search-row": { display: "flex", alignItems: "center", gap: "2px" },
  ".cm-op-search input": {
    flex: "0 1 16rem",
    minWidth: "6rem",
    height: "26px",
    marginRight: "4px",
    padding: "0 8px",
    borderRadius: "6px",
    border: "1px solid var(--border)",
    backgroundColor: "var(--background)",
    color: "var(--foreground)",
    outline: "none",
  },
  ".cm-op-search input:focus": {
    borderColor: "var(--accent)",
    boxShadow: "0 0 0 1px var(--accent)",
  },
  ".cm-op-search input[aria-invalid=true]": {
    borderColor: "var(--danger)",
    boxShadow: "0 0 0 1px var(--danger)",
  },
  ".cm-op-search button": {
    height: "26px",
    minWidth: "26px",
    padding: "0 6px",
    borderRadius: "6px",
    border: "1px solid transparent",
    backgroundColor: "transparent",
    color: "var(--muted)",
    cursor: "pointer",
    fontFamily: "inherit",
  },
  ".cm-op-search button:hover": {
    backgroundColor: "var(--cm-active-line)",
    color: "var(--foreground)",
  },
  ".cm-op-search button[aria-pressed=true]": {
    backgroundColor: "var(--accent-soft)",
    color: "var(--accent)",
  },
  ".cm-op-search button.cm-op-search-text": {
    borderColor: "var(--border)",
    color: "var(--foreground)",
  },
  ".cm-op-search button.cm-op-search-word": {
    textDecoration: "underline",
    textUnderlineOffset: "2px",
  },
  ".cm-op-search-count": {
    minWidth: "5.5rem",
    marginRight: "4px",
    color: "var(--muted)",
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
  },
  ".cm-searchMatch": {
    backgroundColor: "rgb(250 204 21 / 0.35)",
    outline: "none",
  },
  ".cm-searchMatch.cm-searchMatch-selected": {
    backgroundColor: "rgb(249 115 22 / 0.5)",
  },
});

/** Find and replace, opened with Mod-f (see `searchKeymap`). */
export const searchPanel: Extension = [search({ createPanel }), panelTheme];
