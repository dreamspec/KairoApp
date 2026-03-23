mod db;
mod models;

use std::sync::Mutex;

use db::{AppResult, Database};
use models::{
    AppSettings, Attachment, Board, BootstrapState, Column, CreateBoardInput, CreateColumnInput,
    CreateNoteInput, CreateTaskInput, Note, SaveSettingsInput, SearchResult, Task, TaskPlacement,
    UpdateBoardInput, UpdateColumnInput, UpdateNoteInput, UpdateTaskInput,
};
use tauri::{Manager, State};

struct AppState {
    database: Mutex<Database>,
}

#[tauri::command]
fn bootstrap(state: State<'_, AppState>) -> AppResult<BootstrapState> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .bootstrap()
}

#[tauri::command]
fn create_board(state: State<'_, AppState>, input: CreateBoardInput) -> AppResult<Board> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .create_board(input)
}

#[tauri::command]
fn update_board(state: State<'_, AppState>, input: UpdateBoardInput) -> AppResult<Board> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .update_board(input)
}

#[tauri::command]
fn delete_board(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .delete_board(&id)
}

#[tauri::command]
fn create_column(state: State<'_, AppState>, input: CreateColumnInput) -> AppResult<Column> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .create_column(input)
}

#[tauri::command]
fn update_column(state: State<'_, AppState>, input: UpdateColumnInput) -> AppResult<Column> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .update_column(input)
}

#[tauri::command]
fn delete_column(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .delete_column(&id)
}

#[tauri::command]
fn create_task(state: State<'_, AppState>, input: CreateTaskInput) -> AppResult<Task> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .create_task(input)
}

#[tauri::command]
fn update_task(state: State<'_, AppState>, input: UpdateTaskInput) -> AppResult<Task> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .update_task(input)
}

#[tauri::command]
fn reorder_tasks(state: State<'_, AppState>, items: Vec<TaskPlacement>) -> AppResult<()> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .reorder_tasks(items)
}

#[tauri::command]
fn delete_task(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .delete_task(&id)
}

#[tauri::command]
fn create_note(state: State<'_, AppState>, input: CreateNoteInput) -> AppResult<Note> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .create_note(input)
}

#[tauri::command]
fn update_note(state: State<'_, AppState>, input: UpdateNoteInput) -> AppResult<Note> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .update_note(input)
}

#[tauri::command]
fn delete_note(state: State<'_, AppState>, id: String) -> AppResult<()> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .delete_note(&id)
}

#[tauri::command]
fn save_settings(state: State<'_, AppState>, input: SaveSettingsInput) -> AppResult<AppSettings> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .save_settings(input)
}

#[tauri::command]
fn search(state: State<'_, AppState>, query: String) -> AppResult<Vec<SearchResult>> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .search(&query)
}

#[tauri::command]
fn pick_attachment_paths(state: State<'_, AppState>) -> AppResult<Vec<String>> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .pick_attachment_paths()
}

#[tauri::command]
fn pick_single_file(state: State<'_, AppState>) -> AppResult<Option<String>> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .pick_single_file()
}

#[tauri::command]
fn add_attachment(
    state: State<'_, AppState>,
    task_id: String,
    path: String,
) -> AppResult<Attachment> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .add_attachment(&task_id, &path)
}

#[tauri::command]
fn open_attachment(state: State<'_, AppState>, attachment_id: String) -> AppResult<()> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .open_attachment(&attachment_id)
}

#[tauri::command]
fn relink_attachment(
    state: State<'_, AppState>,
    attachment_id: String,
    new_path: String,
) -> AppResult<Attachment> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .relink_attachment(&attachment_id, &new_path)
}

#[tauri::command]
fn remove_attachment(state: State<'_, AppState>, attachment_id: String) -> AppResult<()> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .remove_attachment(&attachment_id)
}

#[tauri::command]
fn pick_export_path(state: State<'_, AppState>) -> AppResult<Option<String>> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .pick_export_path()
}

#[tauri::command]
fn export_database(state: State<'_, AppState>, path: String) -> AppResult<()> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .export_database(&path)
}

#[tauri::command]
fn pick_import_path(state: State<'_, AppState>) -> AppResult<Option<String>> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .pick_import_path()
}

#[tauri::command]
fn import_database(state: State<'_, AppState>, path: String) -> AppResult<BootstrapState> {
    state
        .database
        .lock()
        .map_err(|_| "Failed to acquire app state lock".to_string())?
        .import_database(&path)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let database = Database::new(app.handle()).map_err(std::io::Error::other)?;
            app.manage(AppState {
                database: Mutex::new(database),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            bootstrap,
            create_board,
            update_board,
            delete_board,
            create_column,
            update_column,
            delete_column,
            create_task,
            update_task,
            reorder_tasks,
            delete_task,
            create_note,
            update_note,
            delete_note,
            save_settings,
            search,
            pick_attachment_paths,
            pick_single_file,
            add_attachment,
            open_attachment,
            relink_attachment,
            remove_attachment,
            pick_export_path,
            export_database,
            pick_import_path,
            import_database
        ])
        .run(tauri::generate_context!())
        .expect("error while running Kairo");
}

fn main() {
    run();
}
