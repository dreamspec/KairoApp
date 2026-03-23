import Link from "@tiptap/extension-link";
import TaskItem from "@tiptap/extension-task-item";
import TaskList from "@tiptap/extension-task-list";
import StarterKit from "@tiptap/starter-kit";
import { EditorContent, useEditor } from "@tiptap/react";
import { CheckSquare, Code2, Heading2, Link2, List, ListChecks, Quote, Type } from "lucide-react";
import { useEffect } from "react";

import { cn } from "../lib/utils";
import { CopyableCodeBlock } from "./task-code-block";

const EMPTY_DOC = {
  type: "doc",
  content: [
    {
      type: "paragraph",
    },
  ],
};

interface TaskRichEditorProps {
  content: Record<string, unknown> | null;
  onChange: (content: Record<string, unknown>) => void;
}

export default function TaskRichEditor({ content, onChange }: TaskRichEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        codeBlock: false,
      }),
      CopyableCodeBlock,
      Link.configure({
        openOnClick: false,
        autolink: true,
      }),
      TaskList,
      TaskItem.configure({
        nested: true,
      }),
    ],
    content: content ?? EMPTY_DOC,
    editorProps: {
      attributes: {
        class: "task-editor__surface",
      },
    },
    onUpdate: ({ editor: nextEditor }) => {
      onChange(nextEditor.getJSON() as Record<string, unknown>);
    },
  });

  useEffect(() => {
    if (!editor) {
      return;
    }

    const nextContent = JSON.stringify(content ?? EMPTY_DOC);
    const currentContent = JSON.stringify(editor.getJSON());
    if (nextContent !== currentContent) {
      editor.commands.setContent(content ?? EMPTY_DOC, false);
    }
  }, [content, editor]);

  function setLink() {
    if (!editor) {
      return;
    }

    const url = window.prompt("Paste a link");
    if (!url) {
      return;
    }

    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  }

  const controls = [
    {
      label: "Paragraph",
      icon: Type,
      active: editor?.isActive("paragraph") ?? false,
      action: () => editor?.chain().focus().setParagraph().run(),
    },
    {
      label: "Heading",
      icon: Heading2,
      active: editor?.isActive("heading", { level: 2 }) ?? false,
      action: () => editor?.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: "Bullets",
      icon: List,
      active: editor?.isActive("bulletList") ?? false,
      action: () => editor?.chain().focus().toggleBulletList().run(),
    },
    {
      label: "Checklist",
      icon: ListChecks,
      active: editor?.isActive("taskList") ?? false,
      action: () => editor?.chain().focus().toggleTaskList().run(),
    },
    {
      label: "Quote",
      icon: Quote,
      active: editor?.isActive("blockquote") ?? false,
      action: () => editor?.chain().focus().toggleBlockquote().run(),
    },
    {
      label: "Code",
      icon: Code2,
      active: editor?.isActive("codeBlock") ?? false,
      action: () => editor?.chain().focus().toggleCodeBlock().run(),
    },
    {
      label: "Link",
      icon: Link2,
      active: editor?.isActive("link") ?? false,
      action: setLink,
    },
  ];

  return (
    <div className="task-editor">
      <div className="task-editor__toolbar">
        {controls.map((control) => {
          const Icon = control.icon;
          return (
            <button
              className={cn("task-editor__control", control.active && "is-active")}
              key={control.label}
              onClick={control.action}
              type="button"
            >
              <Icon size={14} />
              {control.label}
            </button>
          );
        })}
        <span className="task-editor__hint">
          <CheckSquare size={14} />
          Brainstorm freely. Everything autosaves.
        </span>
      </div>

      <EditorContent editor={editor} />
    </div>
  );
}
