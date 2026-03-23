import type { Task } from "./types";

export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function formatRelativeDate(value: string) {
  const date = new Date(value);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function formatFileSize(size: number | null) {
  if (size === null) {
    return "Unknown size";
  }

  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  if (size < 1024 * 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  }

  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

export function taskPlainText(task: Task) {
  const fragments: string[] = [];

  function walk(value: unknown) {
    if (!value) {
      return;
    }

    if (typeof value === "string") {
      fragments.push(value);
      return;
    }

    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }

    if (typeof value === "object") {
      for (const entry of Object.values(value)) {
        walk(entry);
      }
    }
  }

  walk(task.content);
  return fragments.join(" ").trim();
}

function sanitizeYouTubeId(value: string | null) {
  if (!value) {
    return null;
  }

  return /^[a-zA-Z0-9_-]{11}$/.test(value) ? value : null;
}

export function extractYouTubeVideoId(input: string | null | undefined) {
  const value = input?.trim();
  if (!value) {
    return null;
  }

  const directId = sanitizeYouTubeId(value);
  if (directId) {
    return directId;
  }

  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, "");

    if (host === "youtu.be") {
      return sanitizeYouTubeId(url.pathname.split("/").filter(Boolean)[0] ?? null);
    }

    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      if (url.pathname === "/watch") {
        return sanitizeYouTubeId(url.searchParams.get("v"));
      }

      const [, firstSegment, secondSegment] = url.pathname.split("/");
      if (firstSegment === "embed" || firstSegment === "shorts" || firstSegment === "live") {
        return sanitizeYouTubeId(secondSegment ?? null);
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function getYouTubeEmbedUrl(input: string | null | undefined) {
  const videoId = extractYouTubeVideoId(input);
  return videoId ? `https://www.youtube-nocookie.com/embed/${videoId}` : null;
}
