import { Maximize2 } from "lucide-react";

import type { Board, Task } from "../lib/types";
import { formatRelativeDate } from "../lib/utils";
import { DialogShell } from "./dialog-shell";
import { TaskDetailsEditor, type TaskDraft } from "./task-details-editor";

interface TaskExpandedDialogProps {
  open: boolean;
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

export function TaskExpandedDialog({
  open,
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
}: TaskExpandedDialogProps) {
  if (!task) {
    return null;
  }

  return (
    <DialogShell
      className="task-expanded-dialog"
      description="Review the task in a larger workspace, attach files, and watch linked YouTube videos without leaving Kairo."
      eyebrow="Expanded Task"
      onClose={onClose}
      open={open}
      title={task.title || "Untitled task"}
    >
      <div className="task-expanded-dialog__meta">
        <span>
          <Maximize2 size={14} />
          Full task workspace
        </span>
        <span>{formatRelativeDate(task.updatedAt)}</span>
      </div>

      <TaskDetailsEditor
        boards={boards}
        layout="expanded"
        onAttachFiles={onAttachFiles}
        onDeleteTask={onDeleteTask}
        onLocalChange={onLocalChange}
        onOpenAttachment={onOpenAttachment}
        onPersist={onPersist}
        onRelinkAttachment={onRelinkAttachment}
        onRemoveAttachment={onRemoveAttachment}
        task={task}
      />
    </DialogShell>
  );
}
