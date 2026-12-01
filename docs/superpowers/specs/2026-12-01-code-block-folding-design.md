# Code Block Folding Design

## Intent & Why

Long code snippets take up a lot of vertical space and make it harder to read or navigate the rest of a note. Adding per-block fold/unfold lets users collapse long code blocks into a compact single-line bar and expand them whenever needed.

## Goals, Non-Goals, Anti-Goals

- **Goals:**
  - Fold any code block into a compact bar showing its language (or `code` when unset/auto) and line count (e.g., `typescript · 84 lines`, `1 line`).
  - Unfold via the toggle button or by clicking the folded bar.
  - Keep Copy and language selector usable while folded.
  - Keep Mermaid diagram previews visible when the Mermaid code block is folded.
  - Automatically unfold a folded block if the editor selection moves inside it (e.g., arrow keys or Cmd+F search match).
- **Non-Goals:**
  - Auto-folding long blocks on file open (all blocks start expanded).
  - Persisting fold state across reloads or in the `.md` file.
  - Global "Fold all / Unfold all" commands (can be added later if needed).
- **Anti-Goals:**
  - Marking the document dirty (`●`) or polluting the undo/redo stack when folding/unfolding.
  - Modifying serialized markdown output (`renderMarkdown`).
  - Unmounting `<NodeViewContent>` (which breaks ProseMirror editing/selection).

## Constraints

- Lives inside `packages/yeditor/src/components/tiptap-node/code-block-node/` (no Electron, `window.electronAPI`, `__APP_VERSION__`, or `@/` imports per `boundary.test.ts`).
- Styles stay scoped under `.tiptap.ProseMirror` in `code-block-node.scss` (enforced by `yeditor-css.test.ts`).

## Approaches

1. **Local React state in `CodeBlockNode` + CSS collapse (Picked)** — `useState(false)` for `collapsed`, hide `<pre>` via CSS (`display: none`) while keeping `<NodeViewContent>` mounted, and subscribe to `editor`'s `selectionUpdate` only while folded to auto-unfold when selection enters the node. Zero ProseMirror transactions, so it never dirties the file or pollutes undo/redo.
2. **Tiptap node attribute (`collapsed: boolean`)** — Easy to drive via editor commands, but mutating an attribute dispatches a document transaction, dirtying the file and entering undo history.
3. **ProseMirror plugin state** — Ephemeral state mapped across transactions; avoids dirtying the document and enables global commands, but adds unnecessary complexity for per-block folding.

## Design Details

- **Controls (`code-block-node.tsx`):**
  - Add a fold/unfold button (`code-block-fold-btn`) to `.code-block-controls` alongside the existing copy button and language `<select>`, using the existing `ChevronUpIcon` (when expanded, to fold) / `ChevronDownIcon` (when folded, to unfold) with `aria-label` (`"Fold code"` / `"Unfold code"`) and `aria-expanded={!collapsed}`.
  - When `collapsed` is `true`, add a `code-block--collapsed` modifier class to `<NodeViewWrapper>` and render a compact clickable summary bar (`.code-block-collapsed-bar`, `contentEditable={false}`) showing the language label (e.g. `typescript`, or `code` when `language` is `null`/`"null"`/`""`) and line count (`N lines` / `1 line`). Clicking the bar unfolds the block.
  - `<pre>` stays mounted and is hidden via CSS when `.code-block--collapsed` is active.
  - `<MermaidPreview />` remains rendered outside `<pre>`, so folding a Mermaid block hides only the source code.
- **Cursor / Search Auto-Unfold:**
  - While `collapsed` is `true`, subscribe to `editor.on("selectionUpdate", ...)` and check if `editor.state.selection` intersects `[getPos(), getPos() + node.nodeSize]` (guarding `typeof getPos === "function"` and `typeof pos === "number"`). If so, call `setCollapsed(false)`.
- **Line Count:**
  - Empty block (`""`) → `0 lines` (or `1 line`? Builder call: `node.textContent === "" ? 0 : node.textContent.split("\n").length` so an empty block shows `0 lines` and single-line shows `1 line`).

## Left to the Builder

- Exact spacing, colors (reusing existing `--tt-codeblock-*` variables), and focus/hover states in `code-block-node.scss`.
- Unit tests in `packages/yeditor/src/__tests__/` covering fold/unfold toggle, clicking the collapsed bar, line count display, copy while folded, Mermaid preview staying visible, auto-unfold on selection inside the block, and verifying markdown output / dirty state are unaffected.
