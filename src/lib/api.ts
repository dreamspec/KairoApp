import { invoke } from "@tauri-apps/api/core";

import type {
  AppSettings,
  Attachment,
  Board,
  BootstrapState,
  Column,
  CreateBoardInput,
  CreateColumnInput,
  CreateNoteInput,
  CreateTaskInput,
  Note,
  SaveSettingsInput,
  SearchResult,
  Task,
  TaskPlacement,
  UpdateBoardInput,
  UpdateColumnInput,
  UpdateNoteInput,
  UpdateTaskInput,
} from "./types";

export function bootstrap() {
  return invoke<BootstrapState>("bootstrap");
}

export function createBoard(input: CreateBoardInput) {
  return invoke<Board>("create_board", { input });
}

export function updateBoard(input: UpdateBoardInput) {
  return invoke<Board>("update_board", { input });
}

export function deleteBoard(id: string) {
  return invoke("delete_board", { id });
}

export function createColumn(input: CreateColumnInput) {
  return invoke<Column>("create_column", { input });
}

export function updateColumn(input: UpdateColumnInput) {
  return invoke<Column>("update_column", { input });
}

export function deleteColumn(id: string) {
  return invoke("delete_column", { id });
}

export function createTask(input: CreateTaskInput) {
  return invoke<Task>("create_task", { input });
}

export function updateTask(input: UpdateTaskInput) {
  return invoke<Task>("update_task", { input });
}

export function reorderTasks(items: TaskPlacement[]) {
  return invoke("reorder_tasks", { items });
}

export function deleteTask(id: string) {
  return invoke("delete_task", { id });
}

export function createNote(input: CreateNoteInput) {
  return invoke<Note>("create_note", { input });
}

export function updateNote(input: UpdateNoteInput) {
  return invoke<Note>("update_note", { input });
}

export function deleteNote(id: string) {
  return invoke("delete_note", { id });
}

export function saveSettings(input: SaveSettingsInput) {
  return invoke<AppSettings>("save_settings", { input });
}

export function search(query: string) {
  return invoke<SearchResult[]>("search", { query });
}

export function pickAttachmentPaths() {
  return invoke<string[]>("pick_attachment_paths");
}

export function addAttachment(taskId: string, path: string) {
  return invoke<Attachment>("add_attachment", { taskId, path });
}

export function openAttachment(attachmentId: string) {
  return invoke("open_attachment", { attachmentId });
}

export function relinkAttachment(attachmentId: string, newPath: string) {
  return invoke<Attachment>("relink_attachment", { attachmentId, newPath });
}

export function removeAttachment(attachmentId: string) {
  return invoke("remove_attachment", { attachmentId });
}

export function pickSingleFile() {
  return invoke<string | null>("pick_single_file");
}

export function pickExportPath() {
  return invoke<string | null>("pick_export_path");
}

export function exportDatabase(path: string) {
  return invoke("export_database", { path });
}

export function pickImportPath() {
  return invoke<string | null>("pick_import_path");
}

export function importDatabase(path: string) {
  return invoke<BootstrapState>("import_database", { path });
}
