import { Layers3 } from "lucide-react";

import type { Board, Task } from "../lib/types";
import { formatRelativeDate, taskPlainText } from "../lib/utils";

interface AllTasksViewProps {
  boards: Board[];
  tasks: Task[];
  onOpenTask: (taskId: string) => void;
  onSelectTask: (taskId: string) => void;
}

export function AllTasksView({
  boards,
  tasks,
  onOpenTask,
  onSelectTask,
}: AllTasksViewProps) {
  return (
    <section className="overview">
      <div className="overview__header">
        <div>
          <p className="eyebrow">Overview</p>
          <h2>All Tasks</h2>
          <span>Your current workload across every board.</span>
        </div>
      </div>

      <div className="overview__groups">
        {boards.map((board) => {
          const boardTasks = tasks
            .filter((task) => task.boardId === board.id && !task.archived)
            .sort((left, right) => left.updatedAt.localeCompare(right.updatedAt))
            .reverse();

          return (
            <section className="overview__group" key={board.id}>
              <div className="overview__group-header">
                <div>
                  <h3>{board.name}</h3>
                  <span>{boardTasks.length} tasks</span>
                </div>
                <Layers3 size={16} />
              </div>

              {boardTasks.length === 0 ? (
                <div className="overview__empty">No tasks here yet.</div>
              ) : (
                boardTasks.map((task) => (
                  <button
                    className="overview__item"
                    key={task.id}
                    onDoubleClick={() => onOpenTask(task.id)}
                    onClick={() => onSelectTask(task.id)}
                    type="button"
                  >
                    <div>
                      <strong>{task.title}</strong>
                      <p>{taskPlainText(task) || "Open task to add details."}</p>
                    </div>
                    <span>{formatRelativeDate(task.updatedAt)}</span>
                  </button>
                ))
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
