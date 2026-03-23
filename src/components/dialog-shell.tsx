import { X } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { createPortal } from "react-dom";

import { cn } from "../lib/utils";

interface DialogShellProps {
  open: boolean;
  title: string;
  eyebrow?: string;
  description?: string;
  width?: "default" | "wide";
  className?: string;
  tone?: "default" | "danger";
  footer?: ReactNode;
  children: ReactNode;
  onClose: () => void;
}

export function DialogShell({
  open,
  title,
  eyebrow,
  description,
  width = "default",
  className,
  tone = "default",
  footer,
  children,
  onClose,
}: DialogShellProps) {
  useEffect(() => {
    if (!open) {
      return;
    }

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function handleKeydown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeydown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", handleKeydown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div className="dialog-overlay" onMouseDown={onClose}>
      <section
        aria-modal="true"
        className={cn(
          "dialog",
          width === "wide" && "is-wide",
          tone === "danger" && "is-danger",
          className,
        )}
        onMouseDown={(event) => event.stopPropagation()}
        role="dialog"
      >
        <div className="dialog__header">
          <div>
            {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
            <h2>{title}</h2>
            {description ? <p className="dialog__description">{description}</p> : null}
          </div>
          <button className="icon-button" onClick={onClose} type="button">
            <X size={18} />
          </button>
        </div>

        <div className="dialog__body">{children}</div>
        {footer ? <div className="dialog__footer">{footer}</div> : null}
      </section>
    </div>,
    document.body,
  );
}
