/** Bump when the Extension/NovelSource contract changes in a breaking way. */
export const CORE_API_VERSION = 1;

export interface SourceMeta {
  /** Stable id, never change it once users have a library (e.g. "novelbin"). */
  id: string;
  name: string;
  lang: string;
  /** Default site origin. Can be overridden per user via settings.baseUrl (domains change often). */
  baseUrl: string;
  /** Must equal CORE_API_VERSION or the registry refuses to load the extension. */
  apiVersion: number;
  /** Extension's own version; bump on every selector fix. */
  version: number;
  /** Minimum delay between requests to the same host. */
  minIntervalMs?: number;
  capabilities: { popular?: boolean; dynamicContent?: boolean };
}

export type NovelStatus = "ongoing" | "completed" | "hiatus" | "unknown";

export interface Page<T> {
  items: T[];
  hasNextPage: boolean;
}

/** `url` is always site-relative (path + query) so domain changes don't break saved libraries. */
export interface NovelSummary {
  sourceId: string;
  url: string;
  title: string;
  coverUrl?: string;
}

export interface NovelDetails extends NovelSummary {
  author?: string;
  description?: string;
  genres: string[];
  status: NovelStatus;
}

export interface ChapterRef {
  sourceId: string;
  url: string;
  title: string;
  /** Parsed chapter number when the site exposes one. */
  number?: number;
  uploadedAt?: string;
}

export interface ChapterContent {
  sourceId: string;
  url: string;
  title: string;
  paragraphs: string[];
  nextUrl?: string;
}

export interface HealthIssue {
  sourceId: string;
  operation: string;
  field: string;
  level: "degraded" | "broken";
  detail: string;
}

export interface SelfTestStep {
  step: string;
  ok: boolean;
  ms: number;
  error?: string;
  structureChanged?: boolean;
}

export interface SelfTestReport {
  sourceId: string;
  ok: boolean;
  steps: SelfTestStep[];
}
