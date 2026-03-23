use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
};

use chrono::Utc;
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::{json, Value};
use tauri::{AppHandle, Manager};
use uuid::Uuid;

use crate::models::{
    AppSettings, Attachment, Board, BootstrapState, Column, CreateBoardInput, CreateColumnInput,
    CreateNoteInput, CreateTaskInput, Note, SaveSettingsInput, SearchResult, Task, TaskPlacement,
    UpdateBoardInput, UpdateColumnInput, UpdateNoteInput, UpdateTaskInput,
};

pub type AppResult<T> = Result<T, String>;

pub struct Database {
    db_path: PathBuf,
    conn: Connection,
}

impl Database {
    pub fn new(app: &AppHandle) -> AppResult<Self> {
        let app_dir = app
            .path()
            .app_data_dir()
            .map_err(|error| format!("Failed to resolve app data directory: {error}"))?;

        fs::create_dir_all(&app_dir)
            .map_err(|error| format!("Failed to create app data directory: {error}"))?;

        let db_path = app_dir.join("kairo.sqlite3");
        let conn = Self::connect(&db_path)?;
        let mut db = Self { db_path, conn };
        db.migrate()?;
        db.seed_defaults()?;
        Ok(db)
    }

    fn connect(path: &Path) -> AppResult<Connection> {
        let conn = Connection::open(path)
            .map_err(|error| format!("Failed to open SQLite database: {error}"))?;

        conn.execute_batch(
            "
            PRAGMA foreign_keys = ON;
            PRAGMA journal_mode = DELETE;
            PRAGMA synchronous = NORMAL;
            PRAGMA temp_store = MEMORY;
            ",
        )
        .map_err(|error| format!("Failed to initialize SQLite pragmas: {error}"))?;

        Ok(conn)
    }

    fn migrate(&mut self) -> AppResult<()> {
        self.conn
            .execute_batch(
                "
                CREATE TABLE IF NOT EXISTS boards (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    kind TEXT NOT NULL CHECK(kind IN ('inbox', 'board')),
                    color TEXT,
                    sort_order INTEGER NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS columns (
                    id TEXT PRIMARY KEY,
                    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
                    name TEXT NOT NULL,
                    sort_order INTEGER NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS tasks (
                    id TEXT PRIMARY KEY,
                    board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
                    column_id TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
                    title TEXT NOT NULL,
                    content_json TEXT NOT NULL,
                    sort_order INTEGER NOT NULL,
                    archived INTEGER NOT NULL DEFAULT 0,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS attachments (
                    id TEXT PRIMARY KEY,
                    task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
                    path TEXT NOT NULL,
                    file_name TEXT NOT NULL,
                    file_size INTEGER,
                    mime_type TEXT,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS notes (
                    id TEXT PRIMARY KEY,
                    kind TEXT NOT NULL CHECK(kind IN ('scratchpad', 'saved')),
                    title TEXT,
                    content TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS settings (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_columns_board_id ON columns(board_id, sort_order);
                CREATE INDEX IF NOT EXISTS idx_tasks_board_id ON tasks(board_id, column_id, sort_order);
                CREATE INDEX IF NOT EXISTS idx_attachments_task_id ON attachments(task_id);
                CREATE UNIQUE INDEX IF NOT EXISTS idx_notes_scratchpad ON notes(kind) WHERE kind = 'scratchpad';

                CREATE VIRTUAL TABLE IF NOT EXISTS search_index USING fts5(
                    entity_type,
                    entity_id UNINDEXED,
                    title,
                    content
                );
                ",
            )
            .map_err(|error| format!("Failed to run migrations: {error}"))?;

        if !self.column_exists("tasks", "youtube_url")? {
            // Keep local schema upgrades additive so existing databases migrate in place.
            self.conn
                .execute("ALTER TABLE tasks ADD COLUMN youtube_url TEXT", [])
                .map_err(|error| format!("Failed to add tasks.youtube_url column: {error}"))?;
        }

        Ok(())
    }

    fn seed_defaults(&mut self) -> AppResult<()> {
        let existing_boards: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM boards", [], |row| row.get(0))
            .map_err(|error| format!("Failed to inspect board seed state: {error}"))?;

        if existing_boards == 0 {
            let tx = self
                .conn
                .transaction()
                .map_err(|error| format!("Failed to start board seed transaction: {error}"))?;
            let board_specs = [
                ("Inbox", "inbox", Some("#FFB36B"), 0_i64),
                ("Personal", "board", Some("#7FC7FF"), 1_i64),
                ("Ideas", "board", Some("#A8F0A1"), 2_i64),
            ];
            let column_specs = ["Backlog", "In Progress", "Done"];
            let now = now();

            for (name, kind, color, sort_order) in board_specs {
                let board_id = new_id();
                tx.execute(
                    "
                    INSERT INTO boards (id, name, kind, color, sort_order, created_at, updated_at)
                    VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
                    ",
                    params![board_id, name, kind, color, sort_order, now],
                )
                .map_err(|error| format!("Failed to seed board '{name}': {error}"))?;

                for (column_index, column_name) in column_specs.iter().enumerate() {
                    tx.execute(
                        "
                        INSERT INTO columns (id, board_id, name, sort_order, created_at, updated_at)
                        VALUES (?1, ?2, ?3, ?4, ?5, ?5)
                        ",
                        params![
                            new_id(),
                            board_id,
                            column_name,
                            column_index as i64,
                            now
                        ],
                    )
                    .map_err(|error| format!("Failed to seed column '{column_name}': {error}"))?;
                }
            }

            tx.commit()
                .map_err(|error| format!("Failed to finalize board seed transaction: {error}"))?;
        }

        let scratchpad_exists: Option<String> = self
            .conn
            .query_row(
                "SELECT id FROM notes WHERE kind = 'scratchpad' LIMIT 1",
                [],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| format!("Failed to inspect scratchpad note: {error}"))?;

        if scratchpad_exists.is_none() {
            let now = now();
            self.conn
                .execute(
                    "
                    INSERT INTO notes (id, kind, title, content, created_at, updated_at)
                    VALUES (?1, 'scratchpad', 'Scratchpad', '', ?2, ?2)
                    ",
                    params![new_id(), now],
                )
                .map_err(|error| format!("Failed to seed scratchpad note: {error}"))?;
        }

        self.ensure_setting("themePreference", "system")?;
        let inbox_board_id = self
            .conn
            .query_row(
                "SELECT id FROM boards WHERE kind = 'inbox' ORDER BY sort_order ASC LIMIT 1",
                [],
                |row| row.get::<_, String>(0),
            )
            .optional()
            .map_err(|error| format!("Failed to resolve inbox board: {error}"))?;

        if let Some(board_id) = inbox_board_id {
            self.ensure_setting("lastBoardId", &board_id)?;
        }
        self.ensure_setting("lastView", "board")?;

        self.rebuild_search_index()?;

        Ok(())
    }

    pub fn bootstrap(&self) -> AppResult<BootstrapState> {
        Ok(BootstrapState {
            boards: self.load_boards()?,
            tasks: self.load_tasks()?,
            notes: self.load_notes()?,
            settings: self.load_settings()?,
        })
    }

    pub fn create_board(&mut self, input: CreateBoardInput) -> AppResult<Board> {
        let now = now();
        let board_id = new_id();
        let next_sort_order = self.next_board_sort_order()?;
        let tx = self
            .conn
            .transaction()
            .map_err(|error| format!("Failed to start create board transaction: {error}"))?;
        tx.execute(
            "
            INSERT INTO boards (id, name, kind, color, sort_order, created_at, updated_at)
            VALUES (?1, ?2, 'board', ?3, ?4, ?5, ?5)
            ",
            params![board_id, input.name, input.color, next_sort_order, now],
        )
        .map_err(|error| format!("Failed to create board: {error}"))?;

        for (sort_order, name) in ["Backlog", "In Progress", "Done"].iter().enumerate() {
            tx.execute(
                "
                INSERT INTO columns (id, board_id, name, sort_order, created_at, updated_at)
                VALUES (?1, ?2, ?3, ?4, ?5, ?5)
                ",
                params![new_id(), board_id, name, sort_order as i64, now],
            )
            .map_err(|error| format!("Failed to seed board column '{name}': {error}"))?;
        }

        tx.commit()
            .map_err(|error| format!("Failed to finalize board creation: {error}"))?;

        self.load_board(&board_id)?
            .ok_or_else(|| "Created board could not be reloaded".to_string())
    }

    pub fn update_board(&mut self, input: UpdateBoardInput) -> AppResult<Board> {
        let now = now();
        self.conn
            .execute(
                "UPDATE boards SET name = ?2, color = ?3, updated_at = ?4 WHERE id = ?1",
                params![input.id, input.name, input.color, now],
            )
            .map_err(|error| format!("Failed to update board: {error}"))?;

        self.load_board(&input.id)?
            .ok_or_else(|| "Board not found after update".to_string())
    }

    pub fn delete_board(&mut self, id: &str) -> AppResult<()> {
        let board_kind: Option<String> = self
            .conn
            .query_row("SELECT kind FROM boards WHERE id = ?1", [id], |row| row.get(0))
            .optional()
            .map_err(|error| format!("Failed to inspect board before delete: {error}"))?;

        let Some(kind) = board_kind else {
            return Err("Board not found".to_string());
        };

        if kind == "inbox" {
            return Err("The Inbox board cannot be deleted".to_string());
        }

        let task_count: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM tasks WHERE board_id = ?1", [id], |row| row.get(0))
            .map_err(|error| format!("Failed to inspect board tasks before delete: {error}"))?;

        if task_count > 0 {
            return Err("Move or delete tasks from this board before deleting it".to_string());
        }

        self.conn
            .execute("DELETE FROM boards WHERE id = ?1", [id])
            .map_err(|error| format!("Failed to delete board: {error}"))?;

        Ok(())
    }

    pub fn create_column(&mut self, input: CreateColumnInput) -> AppResult<Column> {
        let now = now();
        let column_id = new_id();
        let sort_order = self.next_column_sort_order(&input.board_id)?;
        self.conn
            .execute(
                "
                INSERT INTO columns (id, board_id, name, sort_order, created_at, updated_at)
                VALUES (?1, ?2, ?3, ?4, ?5, ?5)
                ",
                params![column_id, input.board_id, input.name, sort_order, now],
            )
            .map_err(|error| format!("Failed to create column: {error}"))?;

        self.load_column(&column_id)?
            .ok_or_else(|| "Created column could not be reloaded".to_string())
    }

    pub fn update_column(&mut self, input: UpdateColumnInput) -> AppResult<Column> {
        let now = now();
        self.conn
            .execute(
                "UPDATE columns SET name = ?2, updated_at = ?3 WHERE id = ?1",
                params![input.id, input.name, now],
            )
            .map_err(|error| format!("Failed to update column: {error}"))?;

        self.load_column(&input.id)?
            .ok_or_else(|| "Column not found after update".to_string())
    }

    pub fn delete_column(&mut self, id: &str) -> AppResult<()> {
        let task_count: i64 = self
            .conn
            .query_row("SELECT COUNT(*) FROM tasks WHERE column_id = ?1", [id], |row| row.get(0))
            .map_err(|error| format!("Failed to inspect column tasks before delete: {error}"))?;

        if task_count > 0 {
            return Err("Move or delete tasks from this column before deleting it".to_string());
        }

        self.conn
            .execute("DELETE FROM columns WHERE id = ?1", [id])
            .map_err(|error| format!("Failed to delete column: {error}"))?;

        Ok(())
    }

    pub fn create_task(&mut self, input: CreateTaskInput) -> AppResult<Task> {
        let now = now();
        let task_id = new_id();
        let column_id = match input.column_id {
            Some(id) => id,
            None => self
                .first_column_for_board(&input.board_id)?
                .ok_or_else(|| "This board has no columns yet".to_string())?,
        };
        let sort_order = self.next_task_sort_order(&column_id)?;
        let content = json!({
            "type": "doc",
            "content": [
                {
                    "type": "paragraph"
                }
            ]
        });

        self.conn
            .execute(
                "
                INSERT INTO tasks (
                    id, board_id, column_id, title, content_json, youtube_url, sort_order, archived, created_at, updated_at
                )
                VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, ?8)
                ",
                params![
                    task_id,
                    input.board_id,
                    column_id,
                    input.title,
                    content.to_string(),
                    Option::<String>::None,
                    sort_order,
                    now
                ],
            )
            .map_err(|error| format!("Failed to create task: {error}"))?;

        self.upsert_task_search(&task_id)?;

        self.load_task(&task_id)?
            .ok_or_else(|| "Created task could not be reloaded".to_string())
    }

    pub fn update_task(&mut self, input: UpdateTaskInput) -> AppResult<Task> {
        let now = now();
        let serialized_content = input
            .content
            .unwrap_or_else(|| json!({ "type": "doc", "content": [] }))
            .to_string();

        self.conn
            .execute(
                "
                UPDATE tasks
                SET title = ?2, content_json = ?3, board_id = ?4, column_id = ?5, youtube_url = ?6, archived = ?7, updated_at = ?8
                WHERE id = ?1
                ",
                params![
                    input.id,
                    input.title,
                    serialized_content,
                    input.board_id,
                    input.column_id,
                    input.youtube_url,
                    if input.archived { 1 } else { 0 },
                    now
                ],
            )
            .map_err(|error| format!("Failed to update task: {error}"))?;

        self.upsert_task_search(&input.id)?;

        self.load_task(&input.id)?
            .ok_or_else(|| "Task not found after update".to_string())
    }

    pub fn reorder_tasks(&mut self, items: Vec<TaskPlacement>) -> AppResult<()> {
        let tx = self
            .conn
            .transaction()
            .map_err(|error| format!("Failed to start reorder transaction: {error}"))?;
        let now = now();

        for item in items {
            tx.execute(
                "
                UPDATE tasks
                SET board_id = ?2, column_id = ?3, sort_order = ?4, updated_at = ?5
                WHERE id = ?1
                ",
                params![item.task_id, item.board_id, item.column_id, item.sort_order, now],
            )
            .map_err(|error| format!("Failed to reorder task: {error}"))?;
        }

        tx.commit()
            .map_err(|error| format!("Failed to finalize task reorder: {error}"))?;

        Ok(())
    }

    pub fn delete_task(&mut self, id: &str) -> AppResult<()> {
        self.conn
            .execute("DELETE FROM tasks WHERE id = ?1", [id])
            .map_err(|error| format!("Failed to delete task: {error}"))?;
        self.remove_search_entry("task", id)?;
        Ok(())
    }

    pub fn create_note(&mut self, input: CreateNoteInput) -> AppResult<Note> {
        let now = now();
        let note_id = new_id();
        let title = input.title.unwrap_or_else(|| "Untitled note".to_string());

        self.conn
            .execute(
                "
                INSERT INTO notes (id, kind, title, content, created_at, updated_at)
                VALUES (?1, 'saved', ?2, '', ?3, ?3)
                ",
                params![note_id, title, now],
            )
            .map_err(|error| format!("Failed to create note: {error}"))?;

        self.upsert_note_search(&note_id)?;

        self.load_note(&note_id)?
            .ok_or_else(|| "Created note could not be reloaded".to_string())
    }

    pub fn update_note(&mut self, input: UpdateNoteInput) -> AppResult<Note> {
        let now = now();
        self.conn
            .execute(
                "
                UPDATE notes
                SET title = ?2, content = ?3, updated_at = ?4
                WHERE id = ?1
                ",
                params![input.id, input.title, input.content, now],
            )
            .map_err(|error| format!("Failed to update note: {error}"))?;

        self.upsert_note_search(&input.id)?;

        self.load_note(&input.id)?
            .ok_or_else(|| "Note not found after update".to_string())
    }

    pub fn delete_note(&mut self, id: &str) -> AppResult<()> {
        let note_kind: Option<String> = self
            .conn
            .query_row("SELECT kind FROM notes WHERE id = ?1", [id], |row| row.get(0))
            .optional()
            .map_err(|error| format!("Failed to inspect note before delete: {error}"))?;

        let Some(kind) = note_kind else {
            return Err("Note not found".to_string());
        };

        if kind == "scratchpad" {
            return Err("The scratchpad note cannot be deleted".to_string());
        }

        self.conn
            .execute("DELETE FROM notes WHERE id = ?1", [id])
            .map_err(|error| format!("Failed to delete note: {error}"))?;
        self.remove_search_entry("note", id)?;
        Ok(())
    }

    pub fn save_settings(&mut self, input: SaveSettingsInput) -> AppResult<AppSettings> {
        if let Some(theme_preference) = input.theme_preference {
            self.save_setting("themePreference", &theme_preference)?;
        }

        if let Some(last_board_id) = input.last_board_id {
            self.save_setting("lastBoardId", &last_board_id)?;
        }

        if let Some(last_view) = input.last_view {
            self.save_setting("lastView", &last_view)?;
        }

        self.load_settings()
    }

    pub fn search(&self, query: &str) -> AppResult<Vec<SearchResult>> {
        let trimmed = query.trim();
        if trimmed.is_empty() {
            return Ok(Vec::new());
        }

        let matcher = trimmed
            .split_whitespace()
            .map(|token| format!("{}*", token.replace('"', "\"\"")))
            .collect::<Vec<_>>()
            .join(" ");

        let mut statement = self
            .conn
            .prepare(
                "
                SELECT entity_type, entity_id, title,
                    snippet(search_index, 3, '', '', ' ... ', 18) AS snippet
                FROM search_index
                WHERE search_index MATCH ?1
                ORDER BY bm25(search_index)
                LIMIT 20
                ",
            )
            .map_err(|error| format!("Failed to prepare search query: {error}"))?;

        let results = statement
            .query_map([matcher], |row| {
                let entity_type: String = row.get(0)?;
                let entity_id: String = row.get(1)?;
                let title: String = row.get(2)?;
                let snippet: String = row.get(3)?;
                let (board_id, column_id, note_kind) = self.search_context(&entity_type, &entity_id)?;

                Ok(SearchResult {
                    entity_type,
                    entity_id,
                    title,
                    snippet,
                    board_id,
                    column_id,
                    note_kind,
                })
            })
            .map_err(|error| format!("Failed to execute search query: {error}"))?;

        let mut items = Vec::new();
        for result in results {
            items.push(result.map_err(|error| format!("Failed to decode search result: {error}"))?);
        }

        Ok(items)
    }

    pub fn pick_attachment_paths(&self) -> AppResult<Vec<String>> {
        let files = rfd::FileDialog::new().set_title("Attach files to task").pick_files();
        Ok(files
            .unwrap_or_default()
            .into_iter()
            .map(|path| path.display().to_string())
            .collect())
    }

    pub fn pick_single_file(&self) -> AppResult<Option<String>> {
        Ok(rfd::FileDialog::new()
            .set_title("Choose a file")
            .pick_file()
            .map(|path| path.display().to_string()))
    }

    pub fn add_attachment(&mut self, task_id: &str, path: &str) -> AppResult<Attachment> {
        let attachment_id = new_id();
        let file_path = PathBuf::from(path);
        let file_name = file_path
            .file_name()
            .and_then(|value| value.to_str())
            .ok_or_else(|| "Invalid attachment path".to_string())?
            .to_string();
        let metadata = fs::metadata(&file_path)
            .map_err(|error| format!("Failed to read attachment metadata: {error}"))?;
        let file_size = metadata.len() as i64;
        let mime_type = infer_mime_type(&file_path);
        let now = now();

        self.conn
            .execute(
                "
                INSERT INTO attachments (id, task_id, path, file_name, file_size, mime_type, created_at)
                VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
                ",
                params![attachment_id, task_id, path, file_name, file_size, mime_type, now],
            )
            .map_err(|error| format!("Failed to add attachment: {error}"))?;

        self.load_attachment(&attachment_id)?
            .ok_or_else(|| "Attachment could not be reloaded".to_string())
    }

    pub fn open_attachment(&self, attachment_id: &str) -> AppResult<()> {
        let path: Option<String> = self
            .conn
            .query_row(
                "SELECT path FROM attachments WHERE id = ?1",
                [attachment_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| format!("Failed to resolve attachment path: {error}"))?;

        let Some(path) = path else {
            return Err("Attachment not found".to_string());
        };

        let file_path = PathBuf::from(&path);
        if !file_path.exists() {
            return Err("This file is no longer available at its saved path".to_string());
        }

        open::that(file_path).map_err(|error| format!("Failed to open attachment: {error}"))?;
        Ok(())
    }

    pub fn relink_attachment(&mut self, attachment_id: &str, new_path: &str) -> AppResult<Attachment> {
        let file_path = PathBuf::from(new_path);
        let metadata = fs::metadata(&file_path)
            .map_err(|error| format!("Failed to read new attachment metadata: {error}"))?;
        let file_name = file_path
            .file_name()
            .and_then(|value| value.to_str())
            .ok_or_else(|| "Invalid replacement path".to_string())?
            .to_string();
        let mime_type = infer_mime_type(&file_path);

        self.conn
            .execute(
                "
                UPDATE attachments
                SET path = ?2, file_name = ?3, file_size = ?4, mime_type = ?5
                WHERE id = ?1
                ",
                params![
                    attachment_id,
                    new_path,
                    file_name,
                    metadata.len() as i64,
                    mime_type
                ],
            )
            .map_err(|error| format!("Failed to relink attachment: {error}"))?;

        self.load_attachment(attachment_id)?
            .ok_or_else(|| "Attachment not found after relink".to_string())
    }

    pub fn remove_attachment(&mut self, attachment_id: &str) -> AppResult<()> {
        self.conn
            .execute("DELETE FROM attachments WHERE id = ?1", [attachment_id])
            .map_err(|error| format!("Failed to remove attachment: {error}"))?;
        Ok(())
    }

    pub fn pick_export_path(&self) -> AppResult<Option<String>> {
        Ok(rfd::FileDialog::new()
            .set_title("Export Kairo database")
            .set_file_name("kairo-backup.sqlite3")
            .save_file()
            .map(|path| path.display().to_string()))
    }

    pub fn export_database(&self, path: &str) -> AppResult<()> {
        let export_path = PathBuf::from(path);
        if export_path.exists() {
            fs::remove_file(&export_path)
                .map_err(|error| format!("Failed to replace existing export file: {error}"))?;
        }

        let escaped_path = export_path.display().to_string().replace('\'', "''");
        self.conn
            .execute_batch(&format!("VACUUM INTO '{escaped_path}'"))
            .map_err(|error| format!("Failed to export database snapshot: {error}"))?;
        Ok(())
    }

    pub fn pick_import_path(&self) -> AppResult<Option<String>> {
        Ok(rfd::FileDialog::new()
            .set_title("Import Kairo database")
            .add_filter("SQLite database", &["sqlite3", "db", "sqlite"])
            .pick_file()
            .map(|path| path.display().to_string()))
    }

    pub fn import_database(&mut self, path: &str) -> AppResult<BootstrapState> {
        let source_path = PathBuf::from(path);
        if !source_path.exists() {
            return Err("The selected import file does not exist".to_string());
        }

        let backup_dir = self
            .db_path
            .parent()
            .ok_or_else(|| "Database path has no parent directory".to_string())?
            .join("backups");
        fs::create_dir_all(&backup_dir)
            .map_err(|error| format!("Failed to create backup directory: {error}"))?;
        let backup_path = backup_dir.join(format!(
            "kairo-backup-{}.sqlite3",
            Utc::now().format("%Y%m%d-%H%M%S")
        ));

        let placeholder =
            Connection::open_in_memory().map_err(|error| format!("Failed to prepare import: {error}"))?;
        let previous_connection = std::mem::replace(&mut self.conn, placeholder);
        drop(previous_connection);

        fs::copy(&self.db_path, &backup_path)
            .map_err(|error| format!("Failed to backup current database before import: {error}"))?;
        fs::copy(&source_path, &self.db_path)
            .map_err(|error| format!("Failed to copy imported database into place: {error}"))?;

        self.conn = Self::connect(&self.db_path)?;
        self.migrate()?;
        self.seed_defaults()?;
        self.bootstrap()
    }

    fn load_boards(&self) -> AppResult<Vec<Board>> {
        let mut board_statement = self
            .conn
            .prepare(
                "
                SELECT id, name, kind, color, sort_order, created_at, updated_at
                FROM boards
                ORDER BY sort_order ASC, created_at ASC
                ",
            )
            .map_err(|error| format!("Failed to prepare board query: {error}"))?;

        let mut boards = Vec::new();
        let board_rows = board_statement
            .query_map([], |row| {
                Ok(Board {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    kind: row.get(2)?,
                    color: row.get(3)?,
                    sort_order: row.get(4)?,
                    created_at: row.get(5)?,
                    updated_at: row.get(6)?,
                    columns: Vec::new(),
                })
            })
            .map_err(|error| format!("Failed to execute board query: {error}"))?;

        for board in board_rows {
            boards.push(board.map_err(|error| format!("Failed to decode board row: {error}"))?);
        }

        let mut column_statement = self
            .conn
            .prepare(
                "
                SELECT id, board_id, name, sort_order, created_at, updated_at
                FROM columns
                ORDER BY sort_order ASC, created_at ASC
                ",
            )
            .map_err(|error| format!("Failed to prepare column query: {error}"))?;
        let column_rows = column_statement
            .query_map([], |row| {
                Ok(Column {
                    id: row.get(0)?,
                    board_id: row.get(1)?,
                    name: row.get(2)?,
                    sort_order: row.get(3)?,
                    created_at: row.get(4)?,
                    updated_at: row.get(5)?,
                })
            })
            .map_err(|error| format!("Failed to execute column query: {error}"))?;

        let mut column_map: HashMap<String, Vec<Column>> = HashMap::new();
        for column in column_rows {
            let column = column.map_err(|error| format!("Failed to decode column row: {error}"))?;
            column_map
                .entry(column.board_id.clone())
                .or_default()
                .push(column);
        }

        for board in &mut boards {
            board.columns = column_map.remove(&board.id).unwrap_or_default();
        }

        Ok(boards)
    }

    fn load_tasks(&self) -> AppResult<Vec<Task>> {
        let attachments = self.load_attachments_by_task()?;
        let mut statement = self
            .conn
            .prepare(
                "
                SELECT id, board_id, column_id, title, content_json, youtube_url, sort_order, archived, created_at, updated_at
                FROM tasks
                ORDER BY board_id ASC, column_id ASC, sort_order ASC, created_at ASC
                ",
            )
            .map_err(|error| format!("Failed to prepare task query: {error}"))?;

        let rows = statement
            .query_map([], |row| {
                let content_json: String = row.get(4)?;
                Ok(Task {
                    id: row.get(0)?,
                    board_id: row.get(1)?,
                    column_id: row.get(2)?,
                    title: row.get(3)?,
                    content: serde_json::from_str(&content_json).unwrap_or_else(|_| json!({})),
                    youtube_url: row.get(5)?,
                    sort_order: row.get(6)?,
                    archived: row.get::<_, i64>(7)? == 1,
                    created_at: row.get(8)?,
                    updated_at: row.get(9)?,
                    attachments: Vec::new(),
                })
            })
            .map_err(|error| format!("Failed to execute task query: {error}"))?;

        let mut tasks = Vec::new();
        for row in rows {
            let mut task = row.map_err(|error| format!("Failed to decode task row: {error}"))?;
            task.attachments = attachments.get(&task.id).cloned().unwrap_or_default();
            tasks.push(task);
        }

        Ok(tasks)
    }

    fn load_notes(&self) -> AppResult<Vec<Note>> {
        let mut statement = self
            .conn
            .prepare(
                "
                SELECT id, kind, title, content, created_at, updated_at
                FROM notes
                ORDER BY CASE kind WHEN 'scratchpad' THEN 0 ELSE 1 END, updated_at DESC
                ",
            )
            .map_err(|error| format!("Failed to prepare notes query: {error}"))?;

        let rows = statement
            .query_map([], |row| {
                Ok(Note {
                    id: row.get(0)?,
                    kind: row.get(1)?,
                    title: row.get(2)?,
                    content: row.get(3)?,
                    created_at: row.get(4)?,
                    updated_at: row.get(5)?,
                })
            })
            .map_err(|error| format!("Failed to execute notes query: {error}"))?;

        let mut notes = Vec::new();
        for note in rows {
            notes.push(note.map_err(|error| format!("Failed to decode note row: {error}"))?);
        }

        Ok(notes)
    }

    fn load_settings(&self) -> AppResult<AppSettings> {
        let mut statement = self
            .conn
            .prepare("SELECT key, value FROM settings")
            .map_err(|error| format!("Failed to prepare settings query: {error}"))?;
        let rows = statement
            .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
            .map_err(|error| format!("Failed to execute settings query: {error}"))?;

        let mut values = HashMap::new();
        for row in rows {
            let (key, value) = row.map_err(|error| format!("Failed to decode settings row: {error}"))?;
            values.insert(key, value);
        }

        Ok(AppSettings {
            theme_preference: values
                .get("themePreference")
                .cloned()
                .unwrap_or_else(|| "system".to_string()),
            last_board_id: values.get("lastBoardId").cloned(),
            last_view: values
                .get("lastView")
                .cloned()
                .unwrap_or_else(|| "board".to_string()),
        })
    }

    fn load_board(&self, board_id: &str) -> AppResult<Option<Board>> {
        Ok(self
            .load_boards()?
            .into_iter()
            .find(|board| board.id == board_id))
    }

    fn load_column(&self, column_id: &str) -> AppResult<Option<Column>> {
        for board in self.load_boards()? {
            if let Some(column) = board.columns.into_iter().find(|column| column.id == column_id) {
                return Ok(Some(column));
            }
        }
        Ok(None)
    }

    fn load_task(&self, task_id: &str) -> AppResult<Option<Task>> {
        Ok(self
            .load_tasks()?
            .into_iter()
            .find(|task| task.id == task_id))
    }

    fn load_note(&self, note_id: &str) -> AppResult<Option<Note>> {
        Ok(self
            .load_notes()?
            .into_iter()
            .find(|note| note.id == note_id))
    }

    fn load_attachment(&self, attachment_id: &str) -> AppResult<Option<Attachment>> {
        Ok(self
            .load_attachments_by_task()?
            .into_values()
            .flatten()
            .find(|attachment| attachment.id == attachment_id))
    }

    fn load_attachments_by_task(&self) -> AppResult<HashMap<String, Vec<Attachment>>> {
        let mut statement = self
            .conn
            .prepare(
                "
                SELECT id, task_id, path, file_name, file_size, mime_type, created_at
                FROM attachments
                ORDER BY created_at ASC
                ",
            )
            .map_err(|error| format!("Failed to prepare attachment query: {error}"))?;

        let rows = statement
            .query_map([], |row| {
                let path: String = row.get(2)?;
                Ok(Attachment {
                    id: row.get(0)?,
                    task_id: row.get(1)?,
                    path: path.clone(),
                    file_name: row.get(3)?,
                    file_size: row.get(4)?,
                    mime_type: row.get(5)?,
                    missing: !PathBuf::from(path).exists(),
                    created_at: row.get(6)?,
                })
            })
            .map_err(|error| format!("Failed to execute attachment query: {error}"))?;

        let mut map: HashMap<String, Vec<Attachment>> = HashMap::new();
        for row in rows {
            let attachment = row.map_err(|error| format!("Failed to decode attachment row: {error}"))?;
            map.entry(attachment.task_id.clone())
                .or_default()
                .push(attachment);
        }

        Ok(map)
    }

    fn next_board_sort_order(&self) -> AppResult<i64> {
        let count: i64 = self
            .conn
            .query_row("SELECT COALESCE(MAX(sort_order), -1) + 1 FROM boards", [], |row| row.get(0))
            .map_err(|error| format!("Failed to compute next board sort order: {error}"))?;
        Ok(count)
    }

    fn column_exists(&self, table_name: &str, column_name: &str) -> AppResult<bool> {
        let mut statement = self
            .conn
            .prepare(&format!("PRAGMA table_info({table_name})"))
            .map_err(|error| format!("Failed to inspect table '{table_name}': {error}"))?;
        let rows = statement
            .query_map([], |row| row.get::<_, String>(1))
            .map_err(|error| format!("Failed to inspect columns for '{table_name}': {error}"))?;

        for row in rows {
            if row.map_err(|error| format!("Failed to read column for '{table_name}': {error}"))?
                == column_name
            {
                return Ok(true);
            }
        }

        Ok(false)
    }

    fn next_column_sort_order(&self, board_id: &str) -> AppResult<i64> {
        let order: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM columns WHERE board_id = ?1",
                [board_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("Failed to compute next column sort order: {error}"))?;
        Ok(order)
    }

    fn next_task_sort_order(&self, column_id: &str) -> AppResult<i64> {
        let order: i64 = self
            .conn
            .query_row(
                "SELECT COALESCE(MAX(sort_order), -1) + 1 FROM tasks WHERE column_id = ?1",
                [column_id],
                |row| row.get(0),
            )
            .map_err(|error| format!("Failed to compute next task sort order: {error}"))?;
        Ok(order)
    }

    fn first_column_for_board(&self, board_id: &str) -> AppResult<Option<String>> {
        self.conn
            .query_row(
                "SELECT id FROM columns WHERE board_id = ?1 ORDER BY sort_order ASC LIMIT 1",
                [board_id],
                |row| row.get(0),
            )
            .optional()
            .map_err(|error| format!("Failed to resolve board column: {error}"))
    }

    fn ensure_setting(&self, key: &str, value: &str) -> AppResult<()> {
        self.conn
            .execute(
                "
                INSERT INTO settings (key, value)
                VALUES (?1, ?2)
                ON CONFLICT(key) DO NOTHING
                ",
                params![key, value],
            )
            .map_err(|error| format!("Failed to seed setting '{key}': {error}"))?;
        Ok(())
    }

    fn save_setting(&self, key: &str, value: &str) -> AppResult<()> {
        self.conn
            .execute(
                "
                INSERT INTO settings (key, value)
                VALUES (?1, ?2)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value
                ",
                params![key, value],
            )
            .map_err(|error| format!("Failed to save setting '{key}': {error}"))?;
        Ok(())
    }

    fn rebuild_search_index(&mut self) -> AppResult<()> {
        self.conn
            .execute("DELETE FROM search_index", [])
            .map_err(|error| format!("Failed to clear search index: {error}"))?;

        let task_ids: Vec<String> = {
            let mut statement = self
                .conn
                .prepare("SELECT id FROM tasks")
                .map_err(|error| format!("Failed to prepare task id query: {error}"))?;
            let rows = statement
                .query_map([], |row| row.get(0))
                .map_err(|error| format!("Failed to execute task id query: {error}"))?;
            let mut items = Vec::new();
            for row in rows {
                items.push(row.map_err(|error| format!("Failed to decode task id row: {error}"))?);
            }
            items
        };

        for task_id in task_ids {
            self.upsert_task_search(&task_id)?;
        }

        let note_ids: Vec<String> = {
            let mut statement = self
                .conn
                .prepare("SELECT id FROM notes")
                .map_err(|error| format!("Failed to prepare note id query: {error}"))?;
            let rows = statement
                .query_map([], |row| row.get(0))
                .map_err(|error| format!("Failed to execute note id query: {error}"))?;
            let mut items = Vec::new();
            for row in rows {
                items.push(row.map_err(|error| format!("Failed to decode note id row: {error}"))?);
            }
            items
        };

        for note_id in note_ids {
            self.upsert_note_search(&note_id)?;
        }

        Ok(())
    }

    fn upsert_task_search(&self, task_id: &str) -> AppResult<()> {
        let task = self
            .load_task(task_id)?
            .ok_or_else(|| "Task not found while updating search index".to_string())?;
        let title = task.title.clone();
        let mut content = collect_text(&task.content);
        if let Some(youtube_url) = task.youtube_url {
            if !content.is_empty() {
                content.push('\n');
            }
            content.push_str(&youtube_url);
        }
        self.upsert_search_entry("task", &task.id, &title, &content)
    }

    fn upsert_note_search(&self, note_id: &str) -> AppResult<()> {
        let note = self
            .load_note(note_id)?
            .ok_or_else(|| "Note not found while updating search index".to_string())?;
        let title = note
            .title
            .clone()
            .unwrap_or_else(|| "Untitled note".to_string());
        self.upsert_search_entry("note", &note.id, &title, &note.content)
    }

    fn upsert_search_entry(
        &self,
        entity_type: &str,
        entity_id: &str,
        title: &str,
        content: &str,
    ) -> AppResult<()> {
        self.remove_search_entry(entity_type, entity_id)?;
        self.conn
            .execute(
                "
                INSERT INTO search_index (entity_type, entity_id, title, content)
                VALUES (?1, ?2, ?3, ?4)
                ",
                params![entity_type, entity_id, title, content],
            )
            .map_err(|error| format!("Failed to upsert search entry: {error}"))?;
        Ok(())
    }

    fn remove_search_entry(&self, entity_type: &str, entity_id: &str) -> AppResult<()> {
        self.conn
            .execute(
                "DELETE FROM search_index WHERE entity_type = ?1 AND entity_id = ?2",
                params![entity_type, entity_id],
            )
            .map_err(|error| format!("Failed to remove search entry: {error}"))?;
        Ok(())
    }

    fn search_context(
        &self,
        entity_type: &str,
        entity_id: &str,
    ) -> Result<(Option<String>, Option<String>, Option<String>), rusqlite::Error> {
        match entity_type {
            "task" => {
                let context = self
                    .conn
                    .query_row(
                        "SELECT board_id, column_id FROM tasks WHERE id = ?1",
                        [entity_id],
                        |row| Ok((Some(row.get(0)?), Some(row.get(1)?), None)),
                    )
                    .optional()?;
                Ok(context.unwrap_or((None, None, None)))
            }
            "note" => {
                let kind = self
                    .conn
                    .query_row("SELECT kind FROM notes WHERE id = ?1", [entity_id], |row| {
                        row.get::<_, String>(0)
                    })
                    .optional()?;
                Ok((None, None, kind))
            }
            _ => Ok((None, None, None)),
        }
    }
}

fn collect_text(value: &Value) -> String {
    let mut fragments = Vec::new();
    collect_text_recursive(value, &mut fragments);
    fragments.join(" ").trim().to_string()
}

fn collect_text_recursive(value: &Value, fragments: &mut Vec<String>) {
    match value {
        Value::Null => {}
        Value::Bool(boolean) => fragments.push(boolean.to_string()),
        Value::Number(number) => fragments.push(number.to_string()),
        Value::String(text) => fragments.push(text.to_string()),
        Value::Array(values) => {
            for entry in values {
                collect_text_recursive(entry, fragments);
            }
        }
        Value::Object(values) => {
            for (key, entry) in values {
                if key == "type" {
                    continue;
                }
                collect_text_recursive(entry, fragments);
            }
        }
    }
}

fn now() -> String {
    Utc::now().to_rfc3339()
}

fn new_id() -> String {
    Uuid::new_v4().to_string()
}

fn infer_mime_type(path: &Path) -> Option<String> {
    let extension = path.extension()?.to_str()?.to_ascii_lowercase();
    let mime = match extension.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "pdf" => "application/pdf",
        "md" => "text/markdown",
        "txt" => "text/plain",
        "json" => "application/json",
        "csv" => "text/csv",
        "zip" => "application/zip",
        "mov" => "video/quicktime",
        "mp4" => "video/mp4",
        "mp3" => "audio/mpeg",
        _ => "application/octet-stream",
    };

    Some(mime.to_string())
}
