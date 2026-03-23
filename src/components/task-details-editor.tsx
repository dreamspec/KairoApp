import { lazy, Suspense, useEffect, useState } from "react";
import {
  FolderKanban,
  Paperclip,
  PlaySquare,
  RefreshCcw,
  Trash2,
  Upload,
} from "lucide-react";

import { useDebouncedEffect } from "../hooks/use-debounced-effect";
import type { Attachment, Board, Task } from "../lib/types";
import {
  cn,
  formatFileSize,
  formatRelativeDate,
  getYouTubeEmbedUrl,
} from "../lib/utils";

const TaskRichEditor = lazy(() => import("./task-rich-editor"));

export interface TaskDraft {
  title: string;
  content: Record<string, unknown> | null;
  boardId: string;
  columnId: string;
  youtubeUrl: string;
}

interface TaskDetailsEditorProps {
  boards: Board[];
  layout?: "drawer" | "expanded";
  task: Task;
  onAttachFiles: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onLocalChange: (taskId: string, patch: Partial<Task>) => void;
  onOpenAttachment: (attachmentId: string) => void;
  onPersist: (taskId: string, draft: TaskDraft) => void;
  onRelinkAttachment: (attachmentId: string) => void;
  onRemoveAttachment: (attachmentId: string) => void;
}

function normalizeYoutubeUrl(value: string) {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function AttachmentRow({
  attachment,
  onOpen,
  onRelink,
  onRemove,
}: {
  attachment: Attachment;
  onOpen: () => void;
  onRelink: () => void;
  onRemove: () => void;
}) {
  return (
    <div className={cn("attachment-row", attachment.missing && "is-missing")}>
      <div>
        <strong>{attachment.fileName}</strong>
        <p>
          {formatFileSize(attachment.fileSize)} · {attachment.mimeType ?? "Unknown"}
        </p>
      </div>

      <div className="attachment-row__actions">
        <button className="secondary-button is-small" onClick={onOpen} type="button">
          Open
        </button>
        {attachment.missing && (
          <button className="secondary-button is-small" onClick={onRelink} type="button">
            <RefreshCcw size={14} />
            Relink
          </button>
        )}
        <button className="ghost-button is-small" onClick={onRemove} type="button">
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}

export function TaskDetailsEditor({
  boards,
  layout = "drawer",
  task,
  onAttachFiles,
  onDeleteTask,
  onLocalChange,
  onOpenAttachment,
  onPersist,
  onRelinkAttachment,
  onRemoveAttachment,
}: TaskDetailsEditorProps) {
  const [draft, setDraft] = useState<TaskDraft>({
    title: "",
    content: null,
    boardId: "",
    columnId: "",
    youtubeUrl: "",
  });

  useEffect(() => {
    setDraft({
      title: task.title,
      content: task.content,
      boardId: task.boardId,
      columnId: task.columnId,
      youtubeUrl: task.youtubeUrl ?? "",
    });
  }, [task]);

  const activeBoard = boards.find((board) => board.id === draft.boardId) ?? null;
  const embedUrl = getYouTubeEmbedUrl(draft.youtubeUrl);
  const hasYoutubeUrl = draft.youtubeUrl.trim().length > 0;

  useEffect(() => {
    if (!activeBoard || activeBoard.columns.some((column) => column.id === draft.columnId)) {
      return;
    }

    const nextColumnId = activeBoard.columns[0]?.id ?? "";
    setDraft((current) => ({
      ...current,
      columnId: nextColumnId,
    }));
  }, [activeBoard, draft.columnId]);

  useDebouncedEffect(
    () => {
      const unchanged =
        task.title === draft.title &&
        task.boardId === draft.boardId &&
        task.columnId === draft.columnId &&
        (task.youtubeUrl ?? null) === normalizeYoutubeUrl(draft.youtubeUrl) &&
        JSON.stringify(task.content ?? null) === JSON.stringify(draft.content ?? null);

      if (!unchanged) {
        onPersist(task.id, draft);
      }
    },
    500,
    [
      task.id,
      draft.title,
      draft.boardId,
      draft.columnId,
      draft.youtubeUrl,
      JSON.stringify(draft.content ?? null),
    ],
  );

  function updateDraft(nextPatch: Partial<TaskDraft>) {
    const nextDraft = { ...draft, ...nextPatch };
    setDraft(nextDraft);

    const localPatch: Partial<Task> = {};

    if (nextPatch.title !== undefined) {
      localPatch.title = nextPatch.title;
    }

    if (nextPatch.content !== undefined) {
      localPatch.content = nextPatch.content;
    }

    if (nextPatch.boardId !== undefined) {
      localPatch.boardId = nextPatch.boardId;
    }

    if (nextPatch.columnId !== undefined) {
      localPatch.columnId = nextPatch.columnId;
    }

    if (nextPatch.youtubeUrl !== undefined) {
      localPatch.youtubeUrl = normalizeYoutubeUrl(nextPatch.youtubeUrl);
    }

    if (Object.keys(localPatch).length > 0) {
      onLocalChange(task.id, localPatch);
    }
  }

  return (
    <div className={cn("task-details", layout === "expanded" && "task-details--expanded")}>
      <div className="task-details__main">
        <label className="task-drawer__field">
          <span>Heading</span>
          <input
            onChange={(event) => updateDraft({ title: event.target.value })}
            placeholder="Untitled task"
            value={draft.title}
          />
        </label>

        <div className={cn("task-drawer__grid", layout === "expanded" && "task-details__grid")}>
          <label className="task-drawer__field">
            <span>Board</span>
            <select
              onChange={(event) => {
                const nextBoardId = event.target.value;
                const nextBoard = boards.find((board) => board.id === nextBoardId);
                updateDraft({
                  boardId: nextBoardId,
                  columnId: nextBoard?.columns[0]?.id ?? "",
                });
              }}
              value={draft.boardId}
            >
              {boards.map((board) => (
                <option key={board.id} value={board.id}>
                  {board.name}
                </option>
              ))}
            </select>
          </label>

          <label className="task-drawer__field">
            <span>Column</span>
            <select
              onChange={(event) => updateDraft({ columnId: event.target.value })}
              value={draft.columnId}
            >
              {activeBoard?.columns.map((column) => (
                <option key={column.id} value={column.id}>
                  {column.name}
                </option>
              ))}
            </select>
          </label>

          <label
            className={cn(
              "task-drawer__field",
              layout === "expanded" && "task-details__field--wide",
            )}
          >
            <span>YouTube Link</span>
            <input
              onChange={(event) => updateDraft({ youtubeUrl: event.target.value })}
              placeholder="Paste a YouTube link for this task"
              value={draft.youtubeUrl}
            />
          </label>
        </div>

        <div className="task-drawer__section">
          <div className="task-drawer__section-header">
            <span>Description and Brainstorming</span>
            <div className="task-drawer__section-meta">
              <FolderKanban size={14} />
              Rich blocks
            </div>
          </div>

          <Suspense fallback={<div className="task-drawer__loading">Loading editor…</div>}>
            <TaskRichEditor
              content={draft.content}
              onChange={(content) => updateDraft({ content })}
            />
          </Suspense>
        </div>
      </div>

      <div className="task-details__sidebar">
        <div className="task-drawer__section">
          <div className="task-drawer__section-header">
            <span>YouTube Context</span>
            <div className="task-drawer__section-meta">
              <PlaySquare size={14} />
              Watch here
            </div>
          </div>

          {!hasYoutubeUrl ? (
            <div className="task-drawer__empty">
              <PlaySquare size={16} />
              Add a YouTube link to keep the video attached to this task.
            </div>
          ) : embedUrl ? (
            layout === "expanded" ? (
              <div className="task-video">
                <div className="task-video__frame">
                  <iframe
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    referrerPolicy="strict-origin-when-cross-origin"
                    src={embedUrl}
                    title={`YouTube video for ${draft.title || "task"}`}
                  />
                </div>
                <p className="task-video__hint">
                  Watch the linked video without leaving the expanded task view.
                </p>
              </div>
            ) : (
              <p className="task-video__hint">
                Double-click this task to open the full view and watch the embedded video here.
              </p>
            )
          ) : (
            <div className="task-video__invalid">
              Use a valid <code>youtube.com</code> or <code>youtu.be</code> link.
            </div>
          )}
        </div>

        <div className="task-drawer__section">
          <div className="task-drawer__section-header">
            <span>Files</span>
            <button
              className="secondary-button is-small"
              onClick={() => onAttachFiles(task.id)}
              type="button"
            >
              <Upload size={14} />
              Attach
            </button>
          </div>

          <div className="task-drawer__attachments">
            {task.attachments.length === 0 ? (
              <div className="task-drawer__empty">
                <Paperclip size={16} />
                Link files from anywhere on your Mac.
              </div>
            ) : (
              task.attachments.map((attachment) => (
                <AttachmentRow
                  attachment={attachment}
                  key={attachment.id}
                  onOpen={() => onOpenAttachment(attachment.id)}
                  onRelink={() => onRelinkAttachment(attachment.id)}
                  onRemove={() => onRemoveAttachment(attachment.id)}
                />
              ))
            )}
          </div>
        </div>

        <div className="task-drawer__footer">
          <div>
            <div className="task-drawer__code-meta">Task ID: {task.id.slice(0, 8)}</div>
            <div className="task-drawer__code-meta">{formatRelativeDate(task.updatedAt)}</div>
          </div>
          <button className="ghost-button danger" onClick={() => onDeleteTask(task.id)} type="button">
            <Trash2 size={15} />
            Delete Task
          </button>
        </div>
      </div>
    </div>
  );
}
