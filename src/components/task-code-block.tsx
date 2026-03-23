import CodeBlock from "@tiptap/extension-code-block";
import {
  NodeViewContent,
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { Check, Copy } from "lucide-react";
import { useRef, useState } from "react";

async function writeClipboard(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Tauri webviews can deny the Clipboard API in some contexts, so keep a DOM fallback.
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "true");
    textarea.style.position = "absolute";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();

    const copied = document.execCommand("copy");
    document.body.removeChild(textarea);
    return copied;
  }
}

function TaskCodeBlockView({ node }: NodeViewProps) {
  const [copied, setCopied] = useState(false);
  const resetTimeoutRef = useRef<number | null>(null);

  async function handleCopy() {
    const didCopy = await writeClipboard(node.textContent);
    if (!didCopy) {
      return;
    }

    setCopied(true);

    if (resetTimeoutRef.current !== null) {
      window.clearTimeout(resetTimeoutRef.current);
    }

    resetTimeoutRef.current = window.setTimeout(() => {
      setCopied(false);
      resetTimeoutRef.current = null;
    }, 1800);
  }

  return (
    <NodeViewWrapper className="task-code-block">
      <div className="task-code-block__header" contentEditable={false}>
        <span className="task-code-block__label">Code Block</span>
        <button
          className="task-code-block__copy"
          onClick={() => void handleCopy()}
          onMouseDown={(event) => event.preventDefault()}
          type="button"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>

      <pre className="task-code-block__surface">
        <NodeViewContent as="code" className="task-code-block__content" />
      </pre>
    </NodeViewWrapper>
  );
}

export const CopyableCodeBlock = CodeBlock.extend({
  addNodeView() {
    return ReactNodeViewRenderer(TaskCodeBlockView);
  },
});
