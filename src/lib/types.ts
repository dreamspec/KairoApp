export type ThemePreference = "system" | "light" | "dark";
export type ViewMode = "board" | "all" | "notes";
export type BoardKind = "inbox" | "board";
export type NoteKind = "scratchpad" | "saved";

export interface Attachment {
  id: string;
  taskId: string;
  path: string;
  fileName: string;
  fileSize: number | null;
  mimeType: string | null;
  missing: boolean;
  createdAt: string;
}

export interface Task {
  id: string;
  boardId: string;
  columnId: string;
  title: string;
  content: Record<string, unknown> | null;
  youtubeUrl: string | null;
  sortOrder: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
  attachments: Attachment[];
}

export interface Column {
  id: string;
  boardId: string;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface Board {
  id: string;
  name: string;
  kind: BoardKind;
  color: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  columns: Column[];
}

export interface Note {
  id: string;
  kind: NoteKind;
  title: string | null;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  themePreference: ThemePreference;
  lastBoardId: string | null;
  lastView: ViewMode;
}

export interface BootstrapState {
  boards: Board[];
  tasks: Task[];
  notes: Note[];
  settings: AppSettings;
}

export interface SearchResult {
  entityType: "task" | "note";
  entityId: string;
  title: string;
  snippet: string;
  boardId: string | null;
  columnId: string | null;
  noteKind: NoteKind | null;
}

export interface CreateBoardInput {
  name: string;
  color?: string | null;
}

export interface UpdateBoardInput {
  id: string;
  name: string;
  color?: string | null;
}

export interface CreateColumnInput {
  boardId: string;
  name: string;
}

export interface UpdateColumnInput {
  id: string;
  name: string;
}

export interface CreateTaskInput {
  boardId: string;
  columnId?: string | null;
  title: string;
}

export interface UpdateTaskInput {
  id: string;
  title: string;
  content: Record<string, unknown> | null;
  boardId: string;
  columnId: string;
  youtubeUrl: string | null;
  archived: boolean;
}

export interface TaskPlacement {
  taskId: string;
  boardId: string;
  columnId: string;
  sortOrder: number;
}

export interface UpdateNoteInput {
  id: string;
  title: string | null;
  content: string;
}

export interface CreateNoteInput {
  title?: string | null;
}

export interface SaveSettingsInput {
  themePreference?: ThemePreference;
  lastBoardId?: string | null;
  lastView?: ViewMode;
}
