export class SourceError extends Error {
  constructor(message: string, readonly sourceId: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class HttpError extends SourceError {
  constructor(sourceId: string, readonly url: string, readonly status: number) {
    super(`HTTP ${status} for ${url}`, sourceId);
  }
}

/** Anti-bot challenge (e.g. Cloudflare "Just a moment..."). Triggers the renderer fallback. */
export class BlockedError extends SourceError {
  constructor(sourceId: string, readonly url: string) {
    super(`Blocked by anti-bot challenge at ${url}`, sourceId);
  }
}

/** The site's HTML/JSON no longer matches what the adapter expects. Means: the adapter needs a fix. */
export class StructureChangedError extends SourceError {
  constructor(sourceId: string, readonly operation: string, readonly field: string, readonly tried: string[]) {
    super(`[${sourceId}] ${operation}: could not find "${field}" (tried: ${tried.join(" | ") || "n/a"})`, sourceId);
  }
}

export class ContentLockedError extends SourceError {}
