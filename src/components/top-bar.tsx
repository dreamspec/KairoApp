import { Monitor, Moon, Plus, Search, Sun } from "lucide-react";
import type { RefObject } from "react";

import { cn } from "../lib/utils";
import type { SearchResult, ThemePreference } from "../lib/types";

interface TopBarProps {
  searchInputRef: RefObject<HTMLInputElement | null>;
  query: string;
  results: SearchResult[];
  themePreference: ThemePreference;
  onQueryChange: (query: string) => void;
  onSelectResult: (result: SearchResult) => void;
  onThemeChange: (theme: ThemePreference) => void;
  onCreateTask: () => void;
}

export function TopBar({
  searchInputRef,
  query,
  results,
  themePreference,
  onQueryChange,
  onSelectResult,
  onThemeChange,
  onCreateTask,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar__search">
        <Search className="topbar__search-icon" size={16} />
        <input
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search tasks and notes"
          ref={searchInputRef}
          value={query}
        />
        <span className="topbar__shortcut">Cmd K</span>

        {(query.trim() || results.length > 0) && (
          <div className="search-panel">
            {results.length === 0 ? (
              <p className="search-panel__empty">No matches yet.</p>
            ) : (
              results.map((result) => (
                <button
                  className="search-panel__item"
                  key={`${result.entityType}-${result.entityId}`}
                  onClick={() => onSelectResult(result)}
                  type="button"
                >
                  <div>
                    <strong>{result.title}</strong>
                    <p>{result.snippet || "Open item"}</p>
                  </div>
                  <span>{result.entityType === "task" ? "Task" : "Note"}</span>
                </button>
              ))
            )}
          </div>
        )}
      </div>

      <div className="topbar__actions">
        <div className="theme-toggle" role="group" aria-label="Theme preference">
          {[
            { value: "light" as const, icon: Sun },
            { value: "system" as const, icon: Monitor },
            { value: "dark" as const, icon: Moon },
          ].map(({ value, icon: Icon }) => (
            <button
              className={cn("theme-toggle__button", themePreference === value && "is-active")}
              key={value}
              onClick={() => onThemeChange(value)}
              type="button"
            >
              <Icon size={15} />
              {value}
            </button>
          ))}
        </div>

        <button className="primary-button" onClick={onCreateTask} type="button">
          <Plus size={16} />
          New Task
        </button>
      </div>
    </header>
  );
}
