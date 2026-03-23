import type { FormEvent } from "react";

import type { Board } from "../lib/types";
import { DialogShell } from "./dialog-shell";

interface CreateTaskValue {
  title: string;
  boardId: string;
  columnId: string;
}

interface CreateTaskDialogProps {
  open: boolean;
  boards: Board[];
  value: CreateTaskValue;
  onChange: (value: CreateTaskValue) => void;
  onClose: () => void;
  onSubmit: () => void;
}

export function CreateTaskDialog({
  open,
  boards,
  value,
  onChange,
  onClose,
  onSubmit,
}: CreateTaskDialogProps) {
  const selectedBoard = boards.find((board) => board.id === value.boardId) ?? boards[0] ?? null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!value.title.trim() || !selectedBoard) {
      return;
    }
    onSubmit();
  }

  return (
    <DialogShell
      description="Capture a task with the right board and column immediately, without relying on browser prompts."
      eyebrow="Quick Capture"
      footer={
        <>
          <button className="ghost-button" onClick={onClose} type="button">
            Cancel
          </button>
          <button
            className="primary-button"
            disabled={!value.title.trim() || !selectedBoard}
            form="create-task-form"
            type="submit"
          >
            Create Task
          </button>
        </>
      }
      onClose={onClose}
      open={open}
      title="New Task"
      width="wide"
    >
      <form className="dialog__form dialog__form--wide" id="create-task-form" onSubmit={handleSubmit}>
        <label className="dialog__field dialog__field--wide">
          <span>Heading</span>
          <input
            autoFocus
            onChange={(event) =>
              onChange({
                ...value,
                title: event.target.value,
              })
            }
            placeholder="What needs to happen next?"
            value={value.title}
          />
        </label>

        <div className="dialog__grid">
          <label className="dialog__field">
            <span>Board</span>
            <select
              onChange={(event) => {
                const boardId = event.target.value;
                const board = boards.find((item) => item.id === boardId) ?? null;
                onChange({
                  ...value,
                  boardId,
                  columnId: board?.columns[0]?.id ?? "",
                });
              }}
              value={value.boardId}
            >
              {boards.map((board) => (
                <option key={board.id} value={board.id}>
                  {board.name}
                </option>
              ))}
            </select>
          </label>

          <label className="dialog__field">
            <span>Column</span>
            <select
              onChange={(event) =>
                onChange({
                  ...value,
                  columnId: event.target.value,
                })
              }
              value={value.columnId}
            >
              {selectedBoard?.columns.map((column) => (
                <option key={column.id} value={column.id}>
                  {column.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </form>
    </DialogShell>
  );
}
