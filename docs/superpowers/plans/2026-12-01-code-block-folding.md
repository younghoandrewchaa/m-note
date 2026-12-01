# Code Block Folding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add per-block fold and unfold support to `CodeBlockNode` in `@younghoandrewchaa/yeditor` so long code snippets collapse into a compact bar without modifying markdown or document dirty/undo state.

**Architecture:** Track `collapsed` in local React state inside `CodeBlockNode`, render a clickable `.code-block-collapsed-bar` summary when folded, and hide `<pre>` via CSS (`.code-block--collapsed pre { display: none }`) so `<NodeViewContent>` stays mounted for ProseMirror. Subscribe to `editor`'s `selectionUpdate` only while folded to auto-unfold if the cursor or a search jump enters the block.

**Tech Stack:** React 19, Tiptap (`@tiptap/react`), ProseMirror, SCSS (Sass modern compiler), Vitest + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-01-code-block-folding-design.md`

## Global Constraints

- All code lives under `packages/yeditor/src/` and must not reference Electron, `window.electronAPI`, `__APP_VERSION__`, or the `@/` path alias (enforced by `packages/yeditor/src/__tests__/boundary.test.ts`). Use relative imports.
- All SCSS rules must remain scoped under `.tiptap.ProseMirror` with no global element selectors (enforced by `packages/yeditor/src/__tests__/yeditor-css.test.ts`).
- `<NodeViewContent>` must stay mounted in the DOM when folded.
- Folding/unfolding must never dispatch ProseMirror document transactions (no `update` event, no dirty state, no undo/redo entry, no markdown change).

## Review Focus

1. Empty code block (`""`) folded shows `0 lines` (not `1 line`).
2. Single-line code block shows singular `1 line` (not `1 lines`).
3. Unset/auto language (`null`, `"null"`, `""`) shows `code` in the summary bar (not `null`).
4. Moving selection to a sibling paragraph or another block while folded does **not** unfold the folded block; only selection entering `[pos, pos + node.nodeSize]` unfolds it.
5. Folding a code block while the cursor is already inside it stays folded (does not immediately bounce back open).

---

### Task 1: Fold/unfold behavior, summary bar, and auto-unfold in `CodeBlockNode`

**Files:**
- Modify: `packages/yeditor/src/components/tiptap-node/code-block-node/code-block-node.tsx`
- Test: `packages/yeditor/src/__tests__/code-block-fold.test.tsx`

**Interfaces:**
- Consumes: `ChevronUpIcon` (`../../tiptap-icons/chevron-up-icon`), `ChevronDownIcon` (`../../tiptap-icons/chevron-down-icon`), `ReactNodeViewProps` (`node`, `updateAttributes`, `extension`, `editor`, `getPos`).
- Produces:
  - Wrapper class `code-block` plus `code-block--collapsed` when folded.
  - Fold toggle button `.code-block-fold-btn` with `type="button"`, `aria-label="Fold code"` (expanded) / `"Unfold code"` (folded), `aria-expanded={!collapsed}`, and icon class `.code-block-fold-icon`.
  - Collapsed summary bar `<button type="button" className="code-block-collapsed-bar" contentEditable={false}>` rendered only when `collapsed` is `true`, displaying `${langLabel} · ${lineCount} ${lineCount === 1 ? "line" : "lines"}`.

- [ ] **Step 1: Write the failing tests in `packages/yeditor/src/__tests__/code-block-fold.test.tsx`**

Create `packages/yeditor/src/__tests__/code-block-fold.test.tsx` using the same jsdom + `createRoot` + `useEditor([StarterKit.configure({ codeBlock: false }), CodeBlock, Markdown])` harness pattern as `mermaid-code-block.test.tsx`, with tests covering:
- Starts expanded: `.code-block` does not have `.code-block--collapsed`, `.code-block-collapsed-bar` is absent, fold button has `aria-label="Fold code"` and `aria-expanded="true"`.
- Clicking fold button adds `.code-block--collapsed`, changes button to `aria-label="Unfold code"` and `aria-expanded="false"`, keeps `<pre><code>` mounted with text intact, and renders `.code-block-collapsed-bar` with `"typescript · 3 lines"`.
- Clicking `.code-block-collapsed-bar` unfolds the block and removes `.code-block--collapsed` and `.code-block-collapsed-bar`.
- Copy button and language `<select>` still work while folded (copying writes full code to clipboard; changing language updates the summary bar text).
- Folding a Mermaid block keeps `.mermaid-preview` rendered while `.code-block--collapsed` is set.
- Folding and unfolding emit zero `editor` `update` events, leave `editor.getMarkdown()` unchanged, and do not add undo steps.
- Auto-unfold: when folded and `editor.commands.setTextSelection(...)` moves inside the code block, it unfolds; when selection moves to a paragraph outside the code block, it stays folded.
- Review Focus edge cases:
  - Empty code block folded displays `"code · 0 lines"`.
  - Single-line code block folded displays `"python · 1 line"`.
  - Language `"null"` (auto) or unset displays `"code · 2 lines"`.
  - Folding while cursor is already inside the code block stays folded.

- [ ] **Step 2: Run the new test file to verify it fails**

Run: `npx vitest run packages/yeditor/src/__tests__/code-block-fold.test.tsx`
Expected: FAIL (fold button and `.code-block-collapsed-bar` do not exist yet).

- [ ] **Step 3: Implement folding in `packages/yeditor/src/components/tiptap-node/code-block-node/code-block-node.tsx`**

Update `CodeBlockNode` to destructure `editor` and `getPos` from `ReactNodeViewProps`:
- Add `const [collapsed, setCollapsed] = useState(false)`.
- Compute `lineCount = node.textContent === "" ? 0 : node.textContent.split("\n").length` and `languageLabel = language && language !== "null" ? language : "code"`.
- Add `useEffect` that runs only when `collapsed` is `true`: subscribe to `editor.on("selectionUpdate", handleSelectionUpdate)`. Inside `handleSelectionUpdate`, if `typeof getPos !== "function"` return; let `pos = getPos()`; if `typeof pos !== "number"` return; check if selection overlaps the block interior (`from <= pos + node.nodeSize - 1 && to >= pos + 1`, using `editor.state.selection.from` / `to`), and if so call `setCollapsed(false)`. Clean up with `editor.off("selectionUpdate", handleSelectionUpdate)`.
- On `<NodeViewWrapper>`, set `className={collapsed ? "code-block code-block--collapsed" : "code-block"}`.
- Add the fold/unfold `<button type="button" className="code-block-fold-btn">` as the first item in `.code-block-controls` with `aria-label={collapsed ? "Unfold code" : "Fold code"}`, `title={collapsed ? "Unfold code" : "Fold code"}`, `aria-expanded={!collapsed}`, rendering `ChevronDownIcon` when collapsed and `ChevronUpIcon` when expanded (with `className="code-block-fold-icon"`).
- When `collapsed` is `true`, render `<button type="button" className="code-block-collapsed-bar" contentEditable={false} onClick={() => setCollapsed(false)}>{`${languageLabel} · ${lineCount} ${lineCount === 1 ? "line" : "lines"}`}</button>` before `<pre>`.
- Keep `<pre><NodeViewContent ... /></pre>` and `{language === "mermaid" && <MermaidPreview source={node.textContent} />}` always mounted.

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run packages/yeditor/src/__tests__/code-block-fold.test.tsx`
Expected: PASS (all tests green).

- [ ] **Step 5: Commit**

```bash
git add packages/yeditor/src/components/tiptap-node/code-block-node/code-block-node.tsx packages/yeditor/src/__tests__/code-block-fold.test.tsx
git commit -m "feat(yeditor): add fold/unfold behavior to code blocks"
```

---

### Task 2: Collapsed code block styles and CSS verification

**Files:**
- Modify: `packages/yeditor/src/components/tiptap-node/code-block-node/code-block-node.scss`
- Modify: `packages/yeditor/src/__tests__/yeditor-css.test.ts`

**Interfaces:**
- Consumes: `.code-block`, `.code-block--collapsed`, `.code-block-controls`, `.code-block-fold-btn`, `.code-block-fold-icon`, `.code-block-collapsed-bar` produced in Task 1, plus existing `--tt-codeblock-*` and `--tt-radius-*` CSS variables in `code-block-node.scss`.
- Produces: Scoped SCSS rules hiding `<pre>` when `.code-block--collapsed` is set and styling the fold button and collapsed summary bar.

- [ ] **Step 1: Write the failing CSS test in `packages/yeditor/src/__tests__/yeditor-css.test.ts`**

Add a test in `packages/yeditor/src/__tests__/yeditor-css.test.ts` that compiles `components/tiptap-node/code-block-node/code-block-node.scss` via `sass.compile` and parses it with `postcss.parse`, asserting:
- `.tiptap.ProseMirror .code-block.code-block--collapsed pre` has `{ display: "none" }`.
- `.tiptap.ProseMirror .code-block .code-block-collapsed-bar` rule exists.

- [ ] **Step 2: Run the CSS test to verify it fails**

Run: `npx vitest run packages/yeditor/src/__tests__/yeditor-css.test.ts`
Expected: FAIL (collapsed rules not defined yet).

- [ ] **Step 3: Add collapsed styles to `packages/yeditor/src/components/tiptap-node/code-block-node/code-block-node.scss`**

Inside `.tiptap.ProseMirror .code-block`:
- Share button styling between `.code-block-copy-btn` and `.code-block-fold-btn`, and icon sizing between `.code-block-copy-icon` and `.code-block-fold-icon`.
- Add `.code-block-collapsed-bar` styling: full-width (`width: 100%`), left-aligned flex row (`display: flex; align-items: center`), using `background-color: var(--tt-codeblock-bg)`, `color: var(--tt-codeblock-select-text)`, `border: 1px solid var(--tt-codeblock-border)`, `border-radius: var(--tt-radius-lg)`, `font-family: "JetBrains Mono NL", monospace`, `font-size: 0.8125rem`, `padding: 0.625rem 10rem 0.625rem 1rem` (reserving space on the right for `.code-block-controls`), `cursor: pointer`, `text-align: left`, with hover/focus-visible border/text highlight (`var(--tt-codeblock-text)` / `var(--tt-brand-color-400)`).
- Add `&.code-block--collapsed` rules:
  - `pre { display: none; }`
  - `.code-block-controls { top: 0.5rem; }` (matching the collapsed bar height cleanly).

- [ ] **Step 4: Run full test suite and linter**

Run: `npm test && npm run lint`
Expected: All unit tests (including `code-block-fold.test.tsx`, `mermaid-code-block.test.tsx`, `boundary.test.ts`, `yeditor-css.test.ts`) and ESLint pass with zero errors.

- [ ] **Step 5: Commit**

```bash
git add packages/yeditor/src/components/tiptap-node/code-block-node/code-block-node.scss packages/yeditor/src/__tests__/yeditor-css.test.ts
git commit -m "style(yeditor): add collapsed code block styles"
```
