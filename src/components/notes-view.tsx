import { FilePlus2, StickyNote, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";

import { useDebouncedEffect } from "../hooks/use-debounced-effect";
import type { Note } from "../lib/types";
import { cn, formatRelativeDate } from "../lib/utils";

interface NotesViewProps {
  notes: Note[];
  selectedNoteId: string | null;
  onCreateNote: () => void;
  onDeleteNote: (noteId: string) => void;
  onLocalChange: (noteId: string, patch: Partial<Note>) => void;
  onPersist: (noteId: string, title: string | null, content: string) => void;
  onSelectNote: (noteId: string) => void;
}

export function NotesView({
  notes,
  selectedNoteId,
  onCreateNote,
  onDeleteNote,
  onLocalChange,
  onPersist,
  onSelectNote,
}: NotesViewProps) {
  const selectedNote =
    notes.find((note) => note.id === selectedNoteId) ??
    notes.find((note) => note.kind === "scratchpad") ??
    notes[0] ??
    null;

  const [title, setTitle] = useState<string>("");
  const [content, setContent] = useState<string>("");

  useEffect(() => {
    if (!selectedNote) {
      return;
    }

    setTitle(selectedNote.title ?? "");
    setContent(selectedNote.content);
  }, [selectedNote]);

  useDebouncedEffect(
    () => {
      if (!selectedNote) {
        return;
      }

      const nextTitle = selectedNote.kind === "scratchpad" ? "Scratchpad" : title.trim() || "Untitled note";
      const unchanged =
        (selectedNote.title ?? "") === nextTitle &&
        selectedNote.content === content;

      if (!unchanged) {
        onPersist(selectedNote.id, nextTitle, content);
      }
    },
    450,
    [selectedNote?.id, title, content],
  );

  if (!selectedNote) {
    return null;
  }

  return (
    <section className="notes-view">
      <div className="notes-view__sidebar">
        <div className="notes-view__sidebar-header">
          <div>
            <p className="eyebrow">Mini App</p>
            <h2>Notes</h2>
          </div>
          <button className="primary-button is-small" onClick={onCreateNote} type="button">
            <FilePlus2 size={14} />
            New
          </button>
        </div>

        <div className="notes-view__list">
          {notes.map((note) => (
            <button
              className={cn("notes-view__item", selectedNote.id === note.id && "is-active")}
              key={note.id}
              onClick={() => onSelectNote(note.id)}
              type="button"
            >
              <StickyNote size={14} />
              <div>
                <strong>{note.kind === "scratchpad" ? "Scratchpad" : note.title || "Untitled note"}</strong>
                <p>{formatRelativeDate(note.updatedAt)}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      <div className="notes-view__editor-pane">
        <div className="notes-view__editor-header">
          <div>
            <p className="eyebrow">{selectedNote.kind === "scratchpad" ? "Instant capture" : "Saved note"}</p>
            {selectedNote.kind === "scratchpad" ? (
              <h3>Scratchpad</h3>
            ) : (
              <input
                className="notes-view__title"
                onChange={(event) => {
                  const nextValue = event.target.value;
                  setTitle(nextValue);
                  onLocalChange(selectedNote.id, { title: nextValue });
                }}
                placeholder="Untitled note"
                value={title}
              />
            )}
          </div>

          {selectedNote.kind !== "scratchpad" && (
            <button className="ghost-button danger" onClick={() => onDeleteNote(selectedNote.id)} type="button">
              <Trash2 size={15} />
              Delete
            </button>
          )}
        </div>

        <textarea
          className={cn(
            "notes-view__editor",
            selectedNote.kind === "scratchpad" && "is-mono",
          )}
          onChange={(event) => {
            const nextValue = event.target.value;
            setContent(nextValue);
            onLocalChange(selectedNote.id, { content: nextValue });
          }}
          placeholder="Paste anything here. Kairo will keep it locally."
          value={content}
        />
      </div>
    </section>
  );
}
