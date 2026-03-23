import {
  startTransition,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  addAttachment,
  bootstrap,
  createBoard,
  createColumn,
  createNote,
  createTask,
  deleteNote,
  deleteTask,
  exportDatabase,
  importDatabase,
  openAttachment,
  pickAttachmentPaths,
  pickExportPath,
  pickImportPath,
  pickSingleFile,
  relinkAttachment,
  reorderTasks,
  removeAttachment,
  saveSettings,
  search,
  updateNote,
  updateTask,
} from "./lib/api";
import type {
  AppSettings,
  BootstrapState,
  Note,
  SearchResult,
  Task,
  ThemePreference,
  ViewMode,
} from "./lib/types";
import { AllTasksView } from "./components/all-tasks-view";
import { BoardView } from "./components/board-view";
import { ConfirmDialog } from "./components/confirm-dialog";
import { CreateTaskDialog } from "./components/create-task-dialog";
import { NotesView } from "./components/notes-view";
import { Sidebar } from "./components/sidebar";
import { SimpleInputDialog } from "./components/simple-input-dialog";
import { type TaskDraft } from "./components/task-details-editor";
import { TaskDrawer } from "./components/task-drawer";
import { TaskExpandedDialog } from "./components/task-expanded-dialog";
import { TopBar } from "./components/top-bar";

type TaskComposerState = {
  open: boolean;
  title: string;
  boardId: string;
  columnId: string;
};

type DeleteDialogState =
  | {
      kind: "task" | "note";
      id: string;
      title: string;
      description: string;
      confirmLabel: string;
    }
  | null;

function getInitialTheme() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function snapshotToState(snapshot: BootstrapState) {
  const initialBoardId = snapshot.settings.lastBoardId ?? snapshot.boards[0]?.id ?? null;
  const initialView = snapshot.settings.lastView;
  return {
    activeBoardId: initialBoardId,
    activeView: initialView,
    data: snapshot,
    selectedNoteId:
      snapshot.notes.find((note) => note.kind === "scratchpad")?.id ?? snapshot.notes[0]?.id ?? null,
    selectedTaskId: null,
  };
}

export default function App() {
  const [data, setData] = useState<BootstrapState | null>(null);
  const [activeView, setActiveView] = useState<ViewMode>("board");
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [systemTheme, setSystemTheme] = useState<"light" | "dark">(getInitialTheme);
  const [taskComposer, setTaskComposer] = useState<TaskComposerState>({
    open: false,
    title: "",
    boardId: "",
    columnId: "",
  });
  const [boardDialogOpen, setBoardDialogOpen] = useState(false);
  const [boardNameDraft, setBoardNameDraft] = useState("Focus");
  const [columnDialogOpen, setColumnDialogOpen] = useState(false);
  const [columnNameDraft, setColumnNameDraft] = useState("Review");
  const [deleteDialog, setDeleteDialog] = useState<DeleteDialogState>(null);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  async function loadSnapshot() {
    setLoading(true);
    setError(null);

    try {
      const snapshot = await bootstrap();
      const nextState = snapshotToState(snapshot);
      startTransition(() => {
        setData(nextState.data);
        setActiveBoardId(nextState.activeBoardId);
        setActiveView(nextState.activeView);
        setSelectedNoteId(nextState.selectedNoteId);
        setSelectedTaskId(nextState.selectedTaskId);
        setExpandedTaskId(null);
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSnapshot();
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };

    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, []);

  useEffect(() => {
    if (!data) {
      return;
    }

    const themePreference = data.settings.themePreference;
    const theme = themePreference === "system" ? systemTheme : themePreference;
    document.documentElement.dataset.theme = theme;
  }, [data, systemTheme]);

  useEffect(() => {
    if (!statusMessage) {
      return;
    }

    const timeout = window.setTimeout(() => setStatusMessage(null), 2800);
    return () => window.clearTimeout(timeout);
  }, [statusMessage]);

  useEffect(() => {
    if (!deferredSearchQuery.trim()) {
      setSearchResults([]);
      return;
    }

    let active = true;
    void search(deferredSearchQuery)
      .then((results) => {
        if (active) {
          setSearchResults(results);
        }
      })
      .catch((reason) => {
        if (active) {
          setStatusMessage(reason instanceof Error ? reason.message : String(reason));
        }
      });

    return () => {
      active = false;
    };
  }, [deferredSearchQuery]);

  useEffect(() => {
    function handleKeydown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "n") {
        event.preventDefault();
        handleCreateTask();
      }
    }

    window.addEventListener("keydown", handleKeydown);
    return () => window.removeEventListener("keydown", handleKeydown);
  }, [data, activeBoardId]);

  if (loading) {
    return <div className="app-shell__loading">Loading Kairo…</div>;
  }

  if (error || !data) {
    return (
      <div className="app-shell__error">
        <h1>Kairo couldn’t start</h1>
        <p>{error ?? "Unknown boot error."}</p>
        <button className="primary-button" onClick={() => void loadSnapshot()} type="button">
          Retry
        </button>
      </div>
    );
  }

  const boards = data.boards;
  const activeBoard = boards.find((board) => board.id === activeBoardId) ?? boards[0] ?? null;
  const visibleTasks = activeBoard
    ? data.tasks
        .filter((task) => task.boardId === activeBoard.id && !task.archived)
        .sort((left, right) => left.sortOrder - right.sortOrder)
    : [];
  const selectedTask = data.tasks.find((task) => task.id === selectedTaskId) ?? null;
  const expandedTask = data.tasks.find((task) => task.id === expandedTaskId) ?? null;
  const themePreference = data.settings.themePreference;

  function handleSelectTask(taskId: string) {
    setSelectedTaskId(taskId);
  }

  function handleOpenExpandedTask(taskId: string, boardId?: string) {
    setSelectedTaskId(taskId);
    setExpandedTaskId(taskId);
    if (boardId) {
      setActiveBoardId(boardId);
    }
  }

  function replaceTask(nextTask: Task) {
    setData((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        tasks: current.tasks.map((task) => (task.id === nextTask.id ? nextTask : task)),
      };
    });
  }

  function replaceNote(nextNote: Note) {
    setData((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        notes: current.notes.map((note) => (note.id === nextNote.id ? nextNote : note)),
      };
    });
  }

  function patchSettings(nextSettings: AppSettings) {
    setData((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        settings: nextSettings,
      };
    });
  }

  async function persistView(nextView: ViewMode, nextBoardId: string | null = activeBoardId) {
    const settings = await saveSettings({
      lastBoardId: nextBoardId,
      lastView: nextView,
    });
    patchSettings(settings);
  }

  async function handleSelectBoard(boardId: string) {
    setActiveView("board");
    setActiveBoardId(boardId);
    setSelectedTaskId(null);
    setExpandedTaskId(null);
    await persistView("board", boardId);
  }

  async function handleSelectView(view: ViewMode) {
    if (!data) {
      return;
    }

    setActiveView(view);
    setSelectedTaskId(null);
    setExpandedTaskId(null);
    if (view === "notes") {
      setSelectedNoteId(data.notes.find((note) => note.kind === "scratchpad")?.id ?? data.notes[0]?.id ?? null);
    }
    await persistView(view, activeBoardId);
  }

  function handleCreateBoard() {
    setBoardNameDraft("Focus");
    setBoardDialogOpen(true);
  }

  async function handleSubmitBoard() {
    if (!boardNameDraft.trim()) {
      return;
    }

    try {
      const board = await createBoard({ name: boardNameDraft.trim() });
      setData((current) => (current ? { ...current, boards: [...current.boards, board] } : current));
      setBoardDialogOpen(false);
      setStatusMessage(`Created ${board.name}.`);
      await handleSelectBoard(board.id);
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  function handleCreateColumn() {
    if (!activeBoard) {
      return;
    }

    setColumnNameDraft("Review");
    setColumnDialogOpen(true);
  }

  async function handleSubmitColumn() {
    if (!activeBoard || !columnNameDraft.trim()) {
      return;
    }

    try {
      await createColumn({ boardId: activeBoard.id, name: columnNameDraft.trim() });
      setColumnDialogOpen(false);
      await loadSnapshot();
      setStatusMessage(`Added column to ${activeBoard.name}.`);
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  function handleCreateTask(columnId?: string) {
    const fallbackBoard = activeBoard ?? boards[0];
    if (!fallbackBoard) {
      return;
    }

    const fallbackColumnId = columnId ?? fallbackBoard.columns[0]?.id ?? "";
    if (!fallbackColumnId) {
      setStatusMessage("Add a column to this board before creating a task.");
      return;
    }

    setTaskComposer({
      open: true,
      title: "",
      boardId: fallbackBoard.id,
      columnId: fallbackColumnId,
    });
  }

  async function handleSubmitTask() {
    if (!taskComposer.title.trim()) {
      return;
    }

    try {
      const task = await createTask({
        boardId: taskComposer.boardId,
        columnId: taskComposer.columnId || null,
        title: taskComposer.title.trim(),
      });
      setData((current) => (current ? { ...current, tasks: [...current.tasks, task] } : current));
      setTaskComposer({
        open: false,
        title: "",
        boardId: taskComposer.boardId,
        columnId: taskComposer.columnId,
      });
      setActiveView("board");
      setActiveBoardId(taskComposer.boardId);
      setSelectedTaskId(task.id);
      await persistView("board", taskComposer.boardId);
      setStatusMessage("Task created.");
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  function handleReorderBoardTasks(nextBoardTasks: Task[]) {
    if (!activeBoard || !data) {
      return;
    }

    const nextTasks = data.tasks
      .filter((task) => task.boardId !== activeBoard.id)
      .concat(nextBoardTasks);

    setData((current) => (current ? { ...current, tasks: nextTasks } : current));

    void reorderTasks(
      nextBoardTasks.map((task) => ({
        taskId: task.id,
        boardId: task.boardId,
        columnId: task.columnId,
        sortOrder: task.sortOrder,
      })),
    ).catch(async (reason) => {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
      await loadSnapshot();
    });
  }

  function handleLocalTaskChange(taskId: string, patch: Partial<Task>) {
    setData((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        tasks: current.tasks.map((task) => (task.id === taskId ? { ...task, ...patch } : task)),
      };
    });
  }

  function handleLocalNoteChange(noteId: string, patch: Partial<Note>) {
    setData((current) => {
      if (!current) {
        return current;
      }

      return {
        ...current,
        notes: current.notes.map((note) => (note.id === noteId ? { ...note, ...patch } : note)),
      };
    });
  }

  async function handlePersistTask(
    taskId: string,
    draft: TaskDraft,
  ) {
    if (!data) {
      return;
    }

    const currentTask = data.tasks.find((task) => task.id === taskId);
    if (!currentTask) {
      return;
    }

    try {
      const nextTask = await updateTask({
        id: taskId,
        title: draft.title.trim() || "Untitled task",
        content: draft.content,
        boardId: draft.boardId,
        columnId: draft.columnId,
        youtubeUrl: draft.youtubeUrl.trim() || null,
        archived: currentTask.archived,
      });
      replaceTask(nextTask);
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handleDeleteTask(taskId: string) {
    setDeleteDialog({
      kind: "task",
      id: taskId,
      title: "Delete this task?",
      description: "This removes the task, its rich notes, and attachment references from Kairo.",
      confirmLabel: "Delete Task",
    });
  }

  async function deleteTaskNow(taskId: string) {
    try {
      await deleteTask(taskId);
      setData((current) =>
        current
          ? { ...current, tasks: current.tasks.filter((task) => task.id !== taskId) }
          : current,
      );
      if (expandedTaskId === taskId) {
        setExpandedTaskId(null);
      }
      setSelectedTaskId(null);
      setStatusMessage("Task deleted.");
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handleAttachFiles(taskId: string) {
    try {
      const paths = await pickAttachmentPaths();
      if (paths.length === 0) {
        return;
      }

      for (const path of paths) {
        const attachment = await addAttachment(taskId, path);
        setData((current) => {
          if (!current) {
            return current;
          }

          return {
            ...current,
            tasks: current.tasks.map((task) =>
              task.id === taskId
                ? { ...task, attachments: [...task.attachments, attachment] }
                : task,
            ),
          };
        });
      }
      setStatusMessage("Attachment linked.");
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handleRelinkAttachment(attachmentId: string) {
    try {
      const nextPath = await pickSingleFile();
      if (!nextPath) {
        return;
      }

      const attachment = await relinkAttachment(attachmentId, nextPath);
      setData((current) => {
        if (!current) {
          return current;
        }

        return {
          ...current,
          tasks: current.tasks.map((task) => ({
            ...task,
            attachments: task.attachments.map((item) =>
              item.id === attachment.id ? attachment : item,
            ),
          })),
        };
      });
      setStatusMessage("Attachment relinked.");
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handleRemoveAttachment(attachmentId: string) {
    try {
      await removeAttachment(attachmentId);
      setData((current) => {
        if (!current) {
          return current;
        }

        return {
          ...current,
          tasks: current.tasks.map((task) => ({
            ...task,
            attachments: task.attachments.filter((item) => item.id !== attachmentId),
          })),
        };
      });
      setStatusMessage("Attachment removed.");
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handleOpenAttachment(attachmentId: string) {
    try {
      await openAttachment(attachmentId);
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handleCreateNote() {
    try {
      const note = await createNote({ title: "Untitled note" });
      setData((current) => (current ? { ...current, notes: [...current.notes, note] } : current));
      setActiveView("notes");
      setSelectedNoteId(note.id);
      setStatusMessage("Saved note created.");
      await persistView("notes", activeBoardId);
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handlePersistNote(noteId: string, title: string | null, content: string) {
    try {
      const note = await updateNote({ id: noteId, title, content });
      replaceNote(note);
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handleDeleteNote(noteId: string) {
    if (!data) {
      return;
    }

    setDeleteDialog({
      kind: "note",
      id: noteId,
      title: "Delete this note?",
      description: "This removes the saved note from your local Kairo database.",
      confirmLabel: "Delete Note",
    });
  }

  async function deleteNoteNow(noteId: string) {
    if (!data) {
      return;
    }

    try {
      await deleteNote(noteId);
      const scratchpadId = data.notes.find((note) => note.kind === "scratchpad")?.id ?? null;
      setData((current) =>
        current
          ? { ...current, notes: current.notes.filter((note) => note.id !== noteId) }
          : current,
      );
      setSelectedNoteId(scratchpadId);
      setStatusMessage("Note deleted.");
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handleConfirmDelete() {
    if (!deleteDialog) {
      return;
    }

    const currentDialog = deleteDialog;
    setDeleteDialog(null);

    if (currentDialog.kind === "task") {
      await deleteTaskNow(currentDialog.id);
      return;
    }

    await deleteNoteNow(currentDialog.id);
  }

  async function handleThemeChange(themePreference: ThemePreference) {
    try {
      const settings = await saveSettings({
        themePreference,
      });
      patchSettings(settings);
      setStatusMessage(`Theme set to ${themePreference}.`);
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handleSelectSearchResult(result: SearchResult) {
    setSearchQuery("");
    setSearchResults([]);
    setExpandedTaskId(null);

    if (result.entityType === "task" && result.boardId) {
      setActiveBoardId(result.boardId);
      setActiveView("board");
      setSelectedTaskId(result.entityId);
      await persistView("board", result.boardId);
    }

    if (result.entityType === "note") {
      setActiveView("notes");
      setSelectedNoteId(result.entityId);
      await persistView("notes", activeBoardId);
    }
  }

  async function handleImport() {
    try {
      const path = await pickImportPath();
      if (!path) {
        return;
      }

      const snapshot = await importDatabase(path);
      const nextState = snapshotToState(snapshot);
      startTransition(() => {
        setData(nextState.data);
        setActiveBoardId(nextState.activeBoardId);
        setActiveView(nextState.activeView);
        setSelectedNoteId(nextState.selectedNoteId);
        setSelectedTaskId(nextState.selectedTaskId);
        setExpandedTaskId(null);
      });
      setStatusMessage("Imported backup successfully.");
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  async function handleExport() {
    try {
      const path = await pickExportPath();
      if (!path) {
        return;
      }

      await exportDatabase(path);
      setStatusMessage("Kairo backup exported.");
    } catch (reason) {
      setStatusMessage(reason instanceof Error ? reason.message : String(reason));
    }
  }

  return (
    <div className="app-shell">
      <Sidebar
        activeBoardId={activeBoardId}
        activeView={activeView}
        boards={boards}
        onCreateBoard={handleCreateBoard}
        onExport={() => void handleExport()}
        onImport={() => void handleImport()}
        onSelectBoard={(boardId) => void handleSelectBoard(boardId)}
        onSelectView={(view) => void handleSelectView(view)}
        statusMessage={statusMessage}
      />

      <main className="main-content">
        <TopBar
          onCreateTask={handleCreateTask}
          onQueryChange={setSearchQuery}
          onSelectResult={(result) => void handleSelectSearchResult(result)}
          onThemeChange={(theme) => void handleThemeChange(theme)}
          query={searchQuery}
          results={searchResults}
          searchInputRef={searchInputRef}
          themePreference={themePreference}
        />

        <div className="main-content__body">
          {activeView === "board" && activeBoard ? (
            <BoardView
              board={activeBoard}
              onCreateColumn={handleCreateColumn}
              onCreateTask={handleCreateTask}
              onOpenTask={handleOpenExpandedTask}
              onReorder={handleReorderBoardTasks}
              onSelectTask={handleSelectTask}
              selectedTaskId={selectedTaskId}
              tasks={visibleTasks}
            />
          ) : null}

          {activeView === "all" ? (
            <AllTasksView
              boards={boards}
              onOpenTask={(taskId) => {
                const task = data.tasks.find((item) => item.id === taskId);
                if (!task) {
                  return;
                }
                handleOpenExpandedTask(task.id, task.boardId);
              }}
              onSelectTask={(taskId) => {
                const task = data.tasks.find((item) => item.id === taskId);
                if (!task) {
                  return;
                }
                handleSelectTask(task.id);
                setActiveBoardId(task.boardId);
              }}
              tasks={data.tasks.filter((task) => !task.archived)}
            />
          ) : null}

          {activeView === "notes" ? (
            <NotesView
              notes={data.notes}
              onCreateNote={() => void handleCreateNote()}
              onDeleteNote={(noteId) => void handleDeleteNote(noteId)}
              onLocalChange={handleLocalNoteChange}
              onPersist={(noteId, title, content) => void handlePersistNote(noteId, title, content)}
              onSelectNote={setSelectedNoteId}
              selectedNoteId={selectedNoteId}
            />
          ) : null}
        </div>
      </main>

      <TaskDrawer
        boards={boards}
        onAttachFiles={(taskId) => void handleAttachFiles(taskId)}
        onClose={() => setSelectedTaskId(null)}
        onDeleteTask={(taskId) => void handleDeleteTask(taskId)}
        onLocalChange={handleLocalTaskChange}
        onOpenAttachment={(attachmentId) => void handleOpenAttachment(attachmentId)}
        onPersist={(taskId, draft) => void handlePersistTask(taskId, draft)}
        onRelinkAttachment={(attachmentId) => void handleRelinkAttachment(attachmentId)}
        onRemoveAttachment={(attachmentId) => void handleRemoveAttachment(attachmentId)}
        task={expandedTaskId ? null : selectedTask}
      />

      <TaskExpandedDialog
        boards={boards}
        onAttachFiles={(taskId) => void handleAttachFiles(taskId)}
        onClose={() => setExpandedTaskId(null)}
        onDeleteTask={(taskId) => void handleDeleteTask(taskId)}
        onLocalChange={handleLocalTaskChange}
        onOpenAttachment={(attachmentId) => void handleOpenAttachment(attachmentId)}
        onPersist={(taskId, draft) => void handlePersistTask(taskId, draft)}
        onRelinkAttachment={(attachmentId) => void handleRelinkAttachment(attachmentId)}
        onRemoveAttachment={(attachmentId) => void handleRemoveAttachment(attachmentId)}
        open={expandedTaskId !== null}
        task={expandedTask}
      />

      <CreateTaskDialog
        boards={boards}
        onChange={(nextValue) =>
          setTaskComposer((current) => ({
            ...current,
            ...nextValue,
          }))
        }
        onClose={() =>
          setTaskComposer((current) => ({
            ...current,
            open: false,
            title: "",
          }))
        }
        onSubmit={() => void handleSubmitTask()}
        open={taskComposer.open}
        value={{
          title: taskComposer.title,
          boardId: taskComposer.boardId,
          columnId: taskComposer.columnId,
        }}
      />

      <SimpleInputDialog
        description="Create a fresh space for a part of your life, ideas, or planning flow."
        eyebrow="New Board"
        label="Board name"
        onChange={setBoardNameDraft}
        onClose={() => setBoardDialogOpen(false)}
        onSubmit={() => void handleSubmitBoard()}
        open={boardDialogOpen}
        placeholder="Focus"
        submitLabel="Create Board"
        title="Add a Board"
        value={boardNameDraft}
      />

      <SimpleInputDialog
        description="Add another stage to this board so you can shape your workflow the way you like."
        eyebrow="New Column"
        label="Column name"
        onChange={setColumnNameDraft}
        onClose={() => setColumnDialogOpen(false)}
        onSubmit={() => void handleSubmitColumn()}
        open={columnDialogOpen}
        placeholder="Review"
        submitLabel="Add Column"
        title="Add a Column"
        value={columnNameDraft}
      />

      <ConfirmDialog
        confirmLabel={deleteDialog?.confirmLabel ?? "Delete"}
        description={deleteDialog?.description ?? ""}
        onClose={() => setDeleteDialog(null)}
        onConfirm={() => void handleConfirmDelete()}
        open={Boolean(deleteDialog)}
        title={deleteDialog?.title ?? ""}
      />
    </div>
  );
}
