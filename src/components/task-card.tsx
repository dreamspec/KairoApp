import type { ButtonHTMLAttributes } from "react";
import { FileStack, GripVertical, MessageSquareText, Paperclip } from "lucide-react";

import { cn, formatRelativeDate, taskPlainText } from "../lib/utils";
import type { Task } from "../lib/types";

interface TaskCardProps {
  task: Task;
  selected: boolean;
  dragHandleProps?: ButtonHTMLAttributes<HTMLButtonElement>;
  onClick: () => void;
  onDoubleClick?: () => void;
}

export function TaskCard({
  task,
  selected,
  dragHandleProps,
  onClick,
  onDoubleClick,
}: TaskCardProps) {
  const preview = taskPlainText(task);

  return (
    <button
      className={cn("task-card", selected && "is-selected")}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      type="button"
      {...dragHandleProps}
    >
      <div className="task-card__header">
        <div aria-hidden="true" className="task-card__grip">
          <GripVertical size={14} />
        </div>
        <div>
          <h3>{task.title}</h3>
          <p>{formatRelativeDate(task.updatedAt)}</p>
        </div>
      </div>

      {preview && (
        <div className="task-card__body">
          <MessageSquareText size={14} />
          <span>{preview}</span>
        </div>
      )}

      <div className="task-card__footer">
        <span>
          <Paperclip size={13} />
          {task.attachments.length}
        </span>
        <span>
          <FileStack size={13} />
          {task.archived ? "Archived" : "Active"}
        </span>
      </div>
    </button>
  );
}
