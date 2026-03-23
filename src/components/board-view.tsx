import {
  DndContext,
  DragOverlay,
  PointerSensor,
  closestCenter,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";

import type { Board, Task } from "../lib/types";
import { cn } from "../lib/utils";
import { TaskCard } from "./task-card";

interface BoardViewProps {
  board: Board;
  tasks: Task[];
  selectedTaskId: string | null;
  onCreateTask: (columnId?: string) => void;
  onCreateColumn: () => void;
  onOpenTask: (taskId: string) => void;
  onSelectTask: (taskId: string) => void;
  onReorder: (tasks: Task[]) => void;
}

function SortableTask({
  task,
  onOpenTask,
  selectedTaskId,
  onSelectTask,
}: {
  task: Task;
  onOpenTask: (taskId: string) => void;
  selectedTaskId: string | null;
  onSelectTask: (taskId: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
  });

  return (
    <div
      className={cn("task-card__sortable", isDragging && "is-dragging")}
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
    >
      <TaskCard
        dragHandleProps={{ ...attributes, ...listeners }}
        onClick={() => onSelectTask(task.id)}
        onDoubleClick={() => onOpenTask(task.id)}
        selected={selectedTaskId === task.id}
        task={task}
      />
    </div>
  );
}

function ColumnLane({
  board,
  columnId,
  selectedTaskId,
  tasks,
  title,
  onCreateTask,
  onOpenTask,
  onSelectTask,
}: {
  board: Board;
  columnId: string;
  selectedTaskId: string | null;
  tasks: Task[];
  title: string;
  onCreateTask: (columnId?: string) => void;
  onOpenTask: (taskId: string) => void;
  onSelectTask: (taskId: string) => void;
}) {
  const { isOver, setNodeRef } = useDroppable({
    id: `column:${columnId}`,
  });

  return (
    <section className={cn("column-lane", isOver && "is-over")} ref={setNodeRef}>
      <div className="column-lane__header">
        <div>
          <h2>{title}</h2>
          <span>{tasks.length} tasks</span>
        </div>
        <button className="column-lane__add" onClick={() => onCreateTask(columnId)} type="button">
          <Plus size={14} />
        </button>
      </div>

      <SortableContext items={tasks.map((task) => task.id)} strategy={rectSortingStrategy}>
        <div className="column-lane__tasks">
          {tasks.map((task) => (
            <SortableTask
              key={task.id}
              onOpenTask={onOpenTask}
              onSelectTask={onSelectTask}
              selectedTaskId={selectedTaskId}
              task={task}
            />
          ))}

          {tasks.length === 0 && (
            <button className="column-lane__empty" onClick={() => onCreateTask(columnId)} type="button">
              Drop here or add a task
            </button>
          )}
        </div>
      </SortableContext>
    </section>
  );
}

function normalizeBoardTasks(board: Board, tasks: Task[]) {
  return board.columns.flatMap((column) =>
    tasks
      .filter((task) => task.columnId === column.id)
      .sort((left, right) => left.sortOrder - right.sortOrder)
      .map((task, index) => ({
        ...task,
        boardId: board.id,
        columnId: column.id,
        sortOrder: index,
      })),
  );
}

export function BoardView({
  board,
  tasks,
  selectedTaskId,
  onCreateTask,
  onCreateColumn,
  onOpenTask,
  onSelectTask,
  onReorder,
}: BoardViewProps) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const orderedTasks = normalizeBoardTasks(board, tasks);
  const activeTask = orderedTasks.find((task) => task.id === activeTaskId) ?? null;
  const dragOverlay =
    typeof document === "undefined"
      ? null
      : createPortal(
          // dnd-kit computes DragOverlay coordinates in viewport space. Portaling it
          // to document.body keeps those fixed coordinates out of filtered/clipped ancestors.
          <DragOverlay className="task-drag-overlay" wrapperElement="div" zIndex={1000}>
            {activeTask ? (
              <div className="task-card__overlay">
                <TaskCard onClick={() => {}} selected={false} task={activeTask} />
              </div>
            ) : null}
          </DragOverlay>,
          document.body,
        );

  function tasksForColumn(columnId: string) {
    return orderedTasks.filter((task) => task.columnId === columnId);
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveTaskId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveTaskId(null);
    if (!event.over) {
      return;
    }

    const activeId = String(event.active.id);
    const overId = String(event.over.id);

    if (activeId === overId) {
      return;
    }

    const active = orderedTasks.find((task) => task.id === activeId);
    if (!active) {
      return;
    }

    const overTask = orderedTasks.find((task) => task.id === overId);
    const targetColumnId = overTask ? overTask.columnId : overId.replace("column:", "");
    if (!targetColumnId) {
      return;
    }

    const laneMap = Object.fromEntries(
      board.columns.map((column) => [
        column.id,
        tasksForColumn(column.id).map((task) => ({ ...task })),
      ]),
    );

    if (!laneMap[active.columnId] || !laneMap[targetColumnId]) {
      return;
    }

    if (active.columnId === targetColumnId) {
      const columnTasks = laneMap[targetColumnId];
      const fromIndex = columnTasks.findIndex((task) => task.id === activeId);
      const toIndex = overTask
        ? columnTasks.findIndex((task) => task.id === overTask.id)
        : columnTasks.length - 1;
      laneMap[targetColumnId] = arrayMove(columnTasks, fromIndex, Math.max(toIndex, 0));
    } else {
      const sourceTasks = laneMap[active.columnId].filter((task) => task.id !== activeId);
      const targetTasks = laneMap[targetColumnId];
      const insertIndex = overTask
        ? targetTasks.findIndex((task) => task.id === overTask.id)
        : targetTasks.length;
      const movedTask = { ...active, columnId: targetColumnId, boardId: board.id };
      targetTasks.splice(insertIndex < 0 ? targetTasks.length : insertIndex, 0, movedTask);
      laneMap[active.columnId] = sourceTasks;
      laneMap[targetColumnId] = targetTasks;
    }

    const nextTasks = board.columns.flatMap((column) =>
      laneMap[column.id].map((task, index) => ({
        ...task,
        boardId: board.id,
        columnId: column.id,
        sortOrder: index,
      })),
    );

    onReorder(nextTasks);
  }

  return (
    <section className="board-view">
      <div className="board-view__header">
        <div>
          <p className="eyebrow">Board</p>
          <h2>{board.name}</h2>
          <span>
            {orderedTasks.length} active tasks across {board.columns.length} columns
          </span>
        </div>

        <div className="board-view__actions">
          <button className="secondary-button" onClick={onCreateColumn} type="button">
            <Plus size={15} />
            Add Column
          </button>
          <button className="primary-button" onClick={() => onCreateTask()} type="button">
            <Plus size={15} />
            Add Task
          </button>
        </div>
      </div>

      <DndContext
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        onDragStart={handleDragStart}
        sensors={sensors}
      >
        <div className="board-view__columns">
          {board.columns.map((column) => (
            <ColumnLane
              board={board}
              columnId={column.id}
              key={column.id}
              onCreateTask={onCreateTask}
              onOpenTask={onOpenTask}
              onSelectTask={onSelectTask}
              selectedTaskId={selectedTaskId}
              tasks={tasksForColumn(column.id)}
              title={column.name}
            />
          ))}
        </div>
        {dragOverlay}
      </DndContext>
    </section>
  );
}
