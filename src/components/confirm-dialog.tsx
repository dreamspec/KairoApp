import { DialogShell } from "./dialog-shell";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <DialogShell
      description={description}
      eyebrow="Heads Up"
      footer={
        <>
          <button className="ghost-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button className="primary-button danger" onClick={onConfirm} type="button">
            {confirmLabel}
          </button>
        </>
      }
      onClose={onClose}
      open={open}
      title={title}
      tone="danger"
    >
      <div className="dialog__confirm-copy">
        This action updates your local SQLite data immediately.
      </div>
    </DialogShell>
  );
}
