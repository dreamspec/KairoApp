import { X } from "lucide-react";

import type { Board, Task } from "../lib/types";
import { formatRelativeDate } from "../lib/utils";
import { TaskDetailsEditor, type TaskDraft } from "./task-details-editor";

interface TaskDrawerProps {
  boards: Board[];
  task: Task | null;
  onAttachFiles: (taskId: string) => void;
  onClose: () => void;
  onDeleteTask: (taskId: string) => void;
  onLocalChange: (taskId: string, patch: Partial<Task>) => void;
  onOpenAttachment: (attachmentId: string) => void;
  onPersist: (taskId: string, draft: TaskDraft) => void;
  onRelinkAttachment: (attachmentId: string) => void;
  onRemoveAttachment: (attachmentId: string) => void;
}

export function TaskDrawer({
  boards,
  task,
  onAttachFiles,
  onClose,
  onDeleteTask,
  onLocalChange,
  onOpenAttachment,
  onPersist,
  onRelinkAttachment,
  onRemoveAttachment,
}: TaskDrawerProps) {
  if (!task) {
    return null;
  }

  return (
    <aside className="task-drawer">
      <div className="task-drawer__header">
        <div>
          <p className="eyebrow">Task Details</p>
          <span className="task-drawer__meta">{formatRelativeDate(task.updatedAt)}</span>
        </div>
        <button className="icon-button" onClick={onClose} type="button">
          <X size={18} />
        </button>
      </div>

      <TaskDetailsEditor
        boards={boards}
        onAttachFiles={onAttachFiles}
        onDeleteTask={onDeleteTask}
        onLocalChange={onLocalChange}
        onOpenAttachment={onOpenAttachment}
        onPersist={onPersist}
        onRelinkAttachment={onRelinkAttachment}
        onRemoveAttachment={onRemoveAttachment}
        task={task}
      />
    </aside>
  );
}
