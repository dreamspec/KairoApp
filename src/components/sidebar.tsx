import {
  ArchiveRestore,
  ClipboardList,
  Columns3,
  FolderKanban,
  NotebookPen,
  Plus,
  Upload,
} from "lucide-react";

import { cn } from "../lib/utils";
import type { Board, ViewMode } from "../lib/types";

interface SidebarProps {
  boards: Board[];
  activeView: ViewMode;
  activeBoardId: string | null;
  statusMessage: string | null;
  onSelectBoard: (boardId: string) => void;
  onSelectView: (view: ViewMode) => void;
  onCreateBoard: () => void;
  onImport: () => void;
  onExport: () => void;
}

export function Sidebar({
  boards,
  activeView,
  activeBoardId,
  statusMessage,
  onSelectBoard,
  onSelectView,
  onCreateBoard,
  onImport,
  onExport,
}: SidebarProps) {
  const inboxBoard = boards.find((board) => board.kind === "inbox") ?? boards[0] ?? null;

  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <div className="sidebar__brand-mark">K</div>
        <div>
          <p className="sidebar__eyebrow">Personal HQ</p>
          <h1>Kairo</h1>
        </div>
      </div>

      <div className="sidebar__section">
        <button
          className={cn("sidebar__item", activeView === "board" && activeBoardId === inboxBoard?.id && "is-active")}
          onClick={() => inboxBoard && onSelectBoard(inboxBoard.id)}
          type="button"
        >
          <ClipboardList size={16} />
          Inbox
        </button>
        <button
          className={cn("sidebar__item", activeView === "all" && "is-active")}
          onClick={() => onSelectView("all")}
          type="button"
        >
          <Columns3 size={16} />
          All Tasks
        </button>
        <button
          className={cn("sidebar__item", activeView === "notes" && "is-active")}
          onClick={() => onSelectView("notes")}
          type="button"
        >
          <NotebookPen size={16} />
          Notes
        </button>
      </div>

      <div className="sidebar__section">
        <div className="sidebar__section-header">
          <span>Boards</span>
          <button className="sidebar__action" onClick={onCreateBoard} type="button">
            <Plus size={14} />
          </button>
        </div>

        <div className="sidebar__board-list">
          {boards.map((board) => (
            <button
              className={cn(
                "sidebar__item",
                activeView === "board" && activeBoardId === board.id && "is-active",
              )}
              key={board.id}
              onClick={() => onSelectBoard(board.id)}
              type="button"
            >
              <FolderKanban size={16} />
              <span>{board.name}</span>
              <span
                aria-hidden="true"
                className="sidebar__board-dot"
                style={{ background: board.color ?? "var(--accent)" }}
              />
            </button>
          ))}
        </div>
      </div>

      <div className="sidebar__footer">
        <div className="sidebar__footer-actions">
          <button className="sidebar__ghost" onClick={onExport} type="button">
            <ArchiveRestore size={15} />
            Export
          </button>
          <button className="sidebar__ghost" onClick={onImport} type="button">
            <Upload size={15} />
            Import
          </button>
        </div>

        <div className="sidebar__status">
          <span>Status</span>
          <p>{statusMessage ?? "Ready for deep work."}</p>
        </div>
      </div>
    </aside>
  );
}
