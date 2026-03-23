import type { FormEvent } from "react";

import { DialogShell } from "./dialog-shell";

interface SimpleInputDialogProps {
  open: boolean;
  eyebrow: string;
  title: string;
  description: string;
  label: string;
  placeholder: string;
  submitLabel: string;
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function SimpleInputDialog({
  open,
  eyebrow,
  title,
  description,
  label,
  placeholder,
  submitLabel,
  value,
  onChange,
  onClose,
  onSubmit,
}: SimpleInputDialogProps) {
  const formId = `simple-input-dialog-${eyebrow.toLowerCase().replace(/\s+/g, "-")}`;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!value.trim()) {
      return;
    }
    onSubmit();
  }

  return (
    <DialogShell
      description={description}
      eyebrow={eyebrow}
      footer={
        <>
          <button className="ghost-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button" disabled={!value.trim()} type="submit" form={formId}>
            {submitLabel}
          </button>
        </>
      }
      onClose={onClose}
      open={open}
      title={title}
    >
      <form className="dialog__form" id={formId} onSubmit={handleSubmit}>
        <label className="dialog__field">
          <span>{label}</span>
          <input
            autoFocus
            onChange={(event) => onChange(event.target.value)}
            placeholder={placeholder}
            value={value}
          />
        </label>
      </form>
    </DialogShell>
  );
}
