import type { HealthIssue } from "./types.js";

export interface TrackedIssue extends HealthIssue {
  count: number;
  lastSeen: number;
}

/** Collects structure-change signals so the app can show "NovelBin needs an update". */
export class HealthMonitor {
  private issues = new Map<string, TrackedIssue>();

  report = (i: HealthIssue): void => {
    const key = `${i.sourceId}|${i.operation}|${i.field}|${i.level}`;
    const prev = this.issues.get(key);
    this.issues.set(key, { ...i, count: (prev?.count ?? 0) + 1, lastSeen: Date.now() });
  };

  all(): TrackedIssue[] {
    return [...this.issues.values()];
  }

  forSource(id: string): TrackedIssue[] {
    return this.all().filter((i) => i.sourceId === id);
  }

  status(id: string): "ok" | "degraded" | "broken" {
    const list = this.forSource(id);
    if (list.some((i) => i.level === "broken")) return "broken";
    return list.length ? "degraded" : "ok";
  }

  clear(id?: string): void {
    if (!id) return void this.issues.clear();
    for (const [k, v] of this.issues) if (v.sourceId === id) this.issues.delete(k);
  }
}
