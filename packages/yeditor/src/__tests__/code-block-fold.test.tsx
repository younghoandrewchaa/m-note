// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Markdown } from '@tiptap/markdown'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CodeBlock } from '../components/tiptap-node/code-block-node/code-block-node-extension'

let editor: Editor
let host: HTMLDivElement
let root: Root

async function mountEditor(content: string) {
  function Harness() {
    editor = useEditor({
      extensions: [StarterKit.configure({ codeBlock: false }), CodeBlock, Markdown],
      content,
      contentType: 'markdown',
    })!
    return <EditorContent editor={editor} />
  }

  await act(async () => {
    root.render(<Harness />)
  })
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})

afterEach(async () => {
  await act(async () => {
    root.unmount()
  })
  host.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('CodeBlockNode folding', () => {
  it('starts expanded with a fold button and no collapsed bar', async () => {
    await mountEditor('```typescript\nconst a = 1\nconst b = 2\nconst c = 3\n```')

    const wrapper = host.querySelector('.code-block')
    const foldBtn = host.querySelector<HTMLButtonElement>('.code-block-fold-btn')

    expect(wrapper?.classList.contains('code-block--collapsed')).toBe(false)
    expect(host.querySelector('.code-block-collapsed-bar')).toBeNull()
    expect(foldBtn?.getAttribute('aria-label')).toBe('Fold code')
    expect(foldBtn?.getAttribute('aria-expanded')).toBe('true')
  })

  it('folds on button click, keeps code mounted, and unfolds on collapsed bar click', async () => {
    await mountEditor('```typescript\nconst a = 1\nconst b = 2\nconst c = 3\n```')

    const foldBtn = host.querySelector<HTMLButtonElement>('.code-block-fold-btn')!
    act(() => foldBtn.click())

    const wrapper = host.querySelector('.code-block')
    const bar = host.querySelector<HTMLButtonElement>('.code-block-collapsed-bar')

    expect(wrapper?.classList.contains('code-block--collapsed')).toBe(true)
    expect(foldBtn.getAttribute('aria-label')).toBe('Unfold code')
    expect(foldBtn.getAttribute('aria-expanded')).toBe('false')
    expect(host.querySelector('pre code')?.textContent).toBe('const a = 1\nconst b = 2\nconst c = 3')
    expect(bar?.textContent).toBe('typescript · 3 lines')

    act(() => bar!.click())

    expect(wrapper?.classList.contains('code-block--collapsed')).toBe(false)
    expect(host.querySelector('.code-block-collapsed-bar')).toBeNull()
    expect(foldBtn.getAttribute('aria-label')).toBe('Fold code')
    expect(foldBtn.getAttribute('aria-expanded')).toBe('true')
  })

  it('keeps copy button and language selector usable while folded', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    await mountEditor('```typescript\nconst a = 1\nconst b = 2\n```')

    act(() => host.querySelector<HTMLButtonElement>('.code-block-fold-btn')!.click())

    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Copy code"]')!.click())
    expect(writeText).toHaveBeenCalledWith('const a = 1\nconst b = 2')

    const select = host.querySelector<HTMLSelectElement>('select')!
    act(() => {
      select.value = 'python'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(host.querySelector('.code-block-collapsed-bar')?.textContent).toBe('python · 2 lines')
  })

  it('keeps Mermaid preview rendered when the Mermaid code block is folded', async () => {
    vi.useFakeTimers()
    try {
      await mountEditor('```mermaid\nflowchart LR\n A[Start] --> B[End]\n```')
      act(() => vi.advanceTimersByTime(150))

      act(() => host.querySelector<HTMLButtonElement>('.code-block-fold-btn')!.click())

      expect(host.querySelector('.code-block')?.classList.contains('code-block--collapsed')).toBe(true)
      expect(host.querySelector('.mermaid-preview')).not.toBeNull()
      expect(host.querySelector('.code-block-collapsed-bar')?.textContent).toBe('mermaid · 2 lines')
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not emit editor updates, alter markdown, or add undo steps when folding/unfolding', async () => {
    await mountEditor('```typescript\nconst a = 1\nconst b = 2\n```')
    const initialMarkdown = editor.getMarkdown()
    const updates = vi.fn()
    editor.on('update', updates)

    const foldBtn = host.querySelector<HTMLButtonElement>('.code-block-fold-btn')!
    act(() => foldBtn.click())
    act(() => foldBtn.click())

    expect(updates).not.toHaveBeenCalled()
    expect(editor.getMarkdown()).toBe(initialMarkdown)
    expect(editor.can().undo()).toBe(false)
  })

  it('auto-unfolds when selection moves inside the folded block, but stays folded when selection moves outside', async () => {
    await mountEditor('Hello world\n\n```typescript\nconst a = 1\nconst b = 2\n```')

    // Put cursor in the paragraph first, then fold the code block
    act(() => editor.commands.setTextSelection(2))
    act(() => host.querySelector<HTMLButtonElement>('.code-block-fold-btn')!.click())
    expect(host.querySelector('.code-block')?.classList.contains('code-block--collapsed')).toBe(true)

    // Move selection within the paragraph outside the code block -> stays folded
    act(() => editor.commands.setTextSelection(5))
    expect(host.querySelector('.code-block')?.classList.contains('code-block--collapsed')).toBe(true)

    // Find the code block position and move selection inside it -> auto-unfolds
    let codePos = -1
    editor.state.doc.descendants((node, pos) => {
      if (node.type.name === 'codeBlock') codePos = pos
    })
    expect(codePos).toBeGreaterThan(-1)

    act(() => editor.commands.setTextSelection(codePos + 2))
    expect(host.querySelector('.code-block')?.classList.contains('code-block--collapsed')).toBe(false)
  })

  it('displays 0 lines for an empty code block', async () => {
    await mountEditor('```\n\n```')
    // Clear any empty newline if markdown parser added one
    act(() => {
      editor.commands.setContent({ type: 'doc', content: [{ type: 'codeBlock', attrs: { language: null } }] })
    })

    act(() => host.querySelector<HTMLButtonElement>('.code-block-fold-btn')!.click())
    expect(host.querySelector('.code-block-collapsed-bar')?.textContent).toBe('code · 0 lines')
  })

  it('uses singular "1 line" for a single-line code block', async () => {
    await mountEditor('```python\nprint("hi")\n```')

    act(() => host.querySelector<HTMLButtonElement>('.code-block-fold-btn')!.click())
    expect(host.querySelector('.code-block-collapsed-bar')?.textContent).toBe('python · 1 line')
  })

  it('displays "code" when language is unset or set to "null" (auto)', async () => {
    await mountEditor('```\nline 1\nline 2\n```')

    act(() => host.querySelector<HTMLButtonElement>('.code-block-fold-btn')!.click())
    expect(host.querySelector('.code-block-collapsed-bar')?.textContent).toBe('code · 2 lines')

    const select = host.querySelector<HTMLSelectElement>('select')!
    act(() => {
      select.value = 'null'
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    expect(host.querySelector('.code-block-collapsed-bar')?.textContent).toBe('code · 2 lines')
  })

  it('stays folded when folded while the cursor is already inside the code block', async () => {
    await mountEditor('```typescript\nconst a = 1\nconst b = 2\n```')

    act(() => editor.commands.setTextSelection(2))
    act(() => host.querySelector<HTMLButtonElement>('.code-block-fold-btn')!.click())

    expect(host.querySelector('.code-block')?.classList.contains('code-block--collapsed')).toBe(true)
  })
})
