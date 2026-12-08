/** @jsxImportSource react */
// The composer's description: Tiptap with markdown in and out (@tiptap/markdown), since markdown is
// what goes to Linear, GitHub or the ontology. Headings, bold, italic, inline code, code blocks,
// lists and quotes, with markdown shortcuts as you type (`**`, `-`, `#`, ```). Links: Cmd/Ctrl+K
// opens a URL field for the selection; a URL pasted over a selection links it; a bare one autolinks.
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import { Markdown } from "@tiptap/markdown";
import { type Editor, EditorContent, useEditor, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { type ReactNode, type RefObject, useState } from "react";
import { cx } from "../shared/ui.tsx";

const prose = cx(
  "text-sm leading-5 font-medium text-tilde-ink",
  "[&_.tiptap]:min-h-5 [&_.tiptap]:outline-none [&_.tiptap>*+*]:mt-2",
  "[&_h1]:text-base [&_h1]:font-semibold [&_h2]:text-[15px] [&_h2]:font-semibold [&_h3]:font-semibold",
  "[&_ul]:list-disc [&_ul]:ps-5 [&_ol]:list-decimal [&_ol]:ps-5",
  "[&_blockquote]:border-s-2 [&_blockquote]:border-tilde-line [&_blockquote]:ps-3 [&_blockquote]:text-tilde-muted",
  "[&_code]:rounded [&_code]:bg-tilde-line/60 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[12px]",
  "[&_pre]:rounded-lg [&_pre]:bg-tilde-canvas [&_pre]:p-2.5 [&_pre_code]:bg-transparent [&_pre_code]:p-0",
  "[&_a]:text-tilde-accent [&_a]:underline [&_a]:underline-offset-2",
  "[&_p.is-editor-empty:first-child]:before:pointer-events-none [&_p.is-editor-empty:first-child]:before:float-left [&_p.is-editor-empty:first-child]:before:h-0 [&_p.is-editor-empty:first-child]:before:text-tilde-muted [&_p.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]",
);

export function MarkdownEditor({ placeholder, onChange, editorRef }: { placeholder: string; onChange(markdown: string): void; editorRef?: RefObject<Editor | null> }) {
  const [linking, setLinking] = useState(false);
  const editor = useEditor({
    immediatelyRender: true,
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false }),
      Link.configure({ openOnClick: false, autolink: true, linkOnPaste: true, defaultProtocol: "https" }),
      Placeholder.configure({ placeholder }),
      Markdown,
    ],
    editorProps: {
      attributes: { "aria-label": "Description", role: "textbox", "aria-multiline": "true" },
      handleKeyDown: (_view, event) => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
          event.preventDefault();
          setLinking(true);
          return true;
        }
        return false;
      },
    },
    onCreate: ({ editor }) => {
      if (editorRef) editorRef.current = editor;
    },
    onUpdate: ({ editor }) => onChange(editor.getMarkdown()),
  });
  return (
    <div className="flex flex-col gap-1.5">
      <Toolbar editor={editor} onLink={() => setLinking(true)} />
      {linking && <LinkField editor={editor} onDone={() => (setLinking(false), editor.commands.focus())} />}
      <div className={cx("max-h-[220px] overflow-y-auto [scrollbar-width:thin]", prose)}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}

function Toolbar({ editor, onLink }: { editor: Editor; onLink(): void }) {
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      code: e.isActive("code"),
      h2: e.isActive("heading", { level: 2 }),
      bullet: e.isActive("bulletList"),
      ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"),
      block: e.isActive("codeBlock"),
      link: e.isActive("link"),
    }),
  });
  const chain = () => editor.chain().focus();
  const items: { label: string; on: boolean; icon: ReactNode; run(): void }[] = [
    { label: "Heading", on: state.h2, icon: <b className="text-[12px]">H</b>, run: () => chain().toggleHeading({ level: 2 }).run() },
    { label: "Bold (⌘B)", on: state.bold, icon: <b>B</b>, run: () => chain().toggleBold().run() },
    { label: "Italic (⌘I)", on: state.italic, icon: <i className="font-serif">I</i>, run: () => chain().toggleItalic().run() },
    { label: "Inline code", on: state.code, icon: <span className="font-mono text-[11px]">{"<>"}</span>, run: () => chain().toggleCode().run() },
    { label: "Bulleted list", on: state.bullet, icon: glyph("M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"), run: () => chain().toggleBulletList().run() },
    { label: "Numbered list", on: state.ordered, icon: glyph("M10 6h10M10 12h10M10 18h10M4 6h1v4M4 10h2M4 14.5a1.5 1.5 0 0 1 3 0c0 1-3 2-3 3.5h3"), run: () => chain().toggleOrderedList().run() },
    { label: "Quote", on: state.quote, icon: glyph("M6 17h3l2-4V7H5v6h3zM14 17h3l2-4V7h-6v6h3z"), run: () => chain().toggleBlockquote().run() },
    { label: "Code block", on: state.block, icon: glyph("M8 6l-6 6 6 6M16 6l6 6-6 6"), run: () => chain().toggleCodeBlock().run() },
    { label: "Link (⌘K)", on: state.link, icon: glyph("M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"), run: onLink },
  ];
  return (
    <div role="toolbar" aria-label="Formatting" className="-ms-1 flex flex-wrap items-center gap-0.5">
      {items.map((it) => (
        <button
          key={it.label}
          type="button"
          aria-label={it.label}
          aria-pressed={it.on}
          title={it.label}
          className={cx("flex size-6 items-center justify-center rounded-md text-[13px]", it.on ? "bg-tilde-line text-tilde-ink" : "text-tilde-muted hover:bg-tilde-canvas hover:text-tilde-ink")}
          onMouseDown={(e) => e.preventDefault()}
          onClick={it.run}
        >
          {it.icon}
        </button>
      ))}
    </div>
  );
}

/** The URL for the selection (or a bare link where the caret is). Esc closes it, not the composer. */
function LinkField({ editor, onDone }: { editor: Editor; onDone(): void }) {
  const [url, setUrl] = useState(() => (editor.getAttributes("link").href as string | undefined) ?? "");
  const apply = () => {
    const href = url.trim();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (!href) chain.unsetLink().run();
    else if (editor.state.selection.empty && !editor.isActive("link")) chain.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    else chain.setLink({ href }).run();
    onDone();
  };
  return (
    <div className="flex items-center gap-1.5 rounded-lg bg-tilde-canvas p-1">
      <input
        // deno-lint-ignore jsx-no-autofocus
        autoFocus
        type="url"
        aria-label="Link URL"
        placeholder="Paste or type a link, Enter to apply"
        className="h-6 min-w-0 flex-1 bg-transparent px-1.5 text-[13px] outline-none placeholder:text-tilde-muted"
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.preventDefault(), e.stopPropagation(), apply());
          if (e.key === "Escape") (e.preventDefault(), e.stopPropagation(), onDone());
        }}
      />
      <button type="button" className="h-6 rounded-md px-2 text-[12px] font-medium text-tilde-accent hover:bg-tilde-surface" onClick={apply}>
        {url.trim() ? "Apply" : "Remove"}
      </button>
    </div>
  );
}

function glyph(d: string) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="size-3.5">
      <path d={d} />
    </svg>
  );
}
