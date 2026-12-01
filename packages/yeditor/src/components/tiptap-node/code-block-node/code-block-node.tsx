import { useEffect, useRef, useState } from "react"
import { NodeViewContent, NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react"
import { ClipboardCopyIcon } from "../../tiptap-icons/clipboard-copy-icon"
import { CheckIcon } from "../../tiptap-icons/check-icon"
import { ChevronDownIcon } from "../../tiptap-icons/chevron-down-icon"
import { ChevronUpIcon } from "../../tiptap-icons/chevron-up-icon"
import { copyCodeToClipboard } from "../../../lib/copy-code"
import { MermaidPreview } from "./mermaid-preview"

export function CodeBlockNode({
  node,
  updateAttributes,
  extension,
  editor,
  getPos,
}: ReactNodeViewProps) {
  const language = node.attrs.language as string | null
  const [copied, setCopied] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    return () => clearTimeout(timeoutRef.current)
  }, [])

  useEffect(() => {
    if (!collapsed) return

    function handleSelectionUpdate() {
      if (typeof getPos !== "function") return
      const pos = getPos()
      if (typeof pos !== "number") return

      const { from, to } = editor.state.selection
      const blockStart = pos + 1
      const blockEnd = pos + node.nodeSize - 1
      if (from <= blockEnd && to >= blockStart) {
        setCollapsed(false)
      }
    }

    editor.on("selectionUpdate", handleSelectionUpdate)
    return () => {
      editor.off("selectionUpdate", handleSelectionUpdate)
    }
  }, [collapsed, editor, getPos, node.nodeSize])

  async function handleCopy() {
    const success = await copyCodeToClipboard(node.textContent)
    if (!success) return
    setCopied(true)
    clearTimeout(timeoutRef.current)
    timeoutRef.current = setTimeout(() => setCopied(false), 2000)
  }

  const lineCount = node.textContent === "" ? 0 : node.textContent.split("\n").length
  const languageLabel = language && language !== "null" ? language : "code"
  const summaryText = `${languageLabel} · ${lineCount} ${lineCount === 1 ? "line" : "lines"}`

  return (
    <NodeViewWrapper className={collapsed ? "code-block code-block--collapsed" : "code-block"}>
      <button
        type="button"
        className="code-block-fold-btn"
        contentEditable={false}
        onClick={() => setCollapsed((prev) => !prev)}
        aria-label={collapsed ? "Unfold code" : "Fold code"}
        title={collapsed ? "Unfold code" : "Fold code"}
        aria-expanded={!collapsed}
      >
        {collapsed ? (
          <ChevronDownIcon className="code-block-fold-icon" />
        ) : (
          <ChevronUpIcon className="code-block-fold-icon" />
        )}
      </button>
      <div className="code-block-controls" contentEditable={false}>
        <button
          type="button"
          className="code-block-copy-btn"
          onClick={handleCopy}
          aria-label="Copy code"
          title="Copy code"
        >
          {copied ? (
            <CheckIcon className="code-block-copy-icon" />
          ) : (
            <ClipboardCopyIcon className="code-block-copy-icon" />
          )}
        </button>
        <select
          aria-label="Code language"
          value={language ?? "null"}
          onChange={(event) => updateAttributes({ language: event.target.value })}
        >
          <option value="null">auto</option>
          <option value="mermaid">Mermaid</option>
          <option disabled>—</option>
          {(extension.options.lowlight.listLanguages() as string[]).filter(lang => lang !== "mermaid").map((lang: string, index: number) => (
            <option key={index} value={lang}>
              {lang}
            </option>
          ))}
        </select>
      </div>
      {collapsed && (
        <button
          type="button"
          className="code-block-collapsed-bar"
          contentEditable={false}
          onClick={() => setCollapsed(false)}
        >
          {summaryText}
        </button>
      )}
      <pre>
        {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
        <NodeViewContent as={"code" as any} />
      </pre>
      {language === "mermaid" && <MermaidPreview source={node.textContent} />}
    </NodeViewWrapper>
  )
}
