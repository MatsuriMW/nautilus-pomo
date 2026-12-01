import { TFile, moment, type App } from "obsidian";
import { getNautilusSpiralApi } from "./nautilus-spiral.ts";
export { formatDailyNoteFocusLine } from "../engine/daily-note-format.ts";

export function resolveTodayDailyNotePath(app: App, nowMs = Date.now()): string {
  const spiralApi = getNautilusSpiralApi(app);
  if (typeof spiralApi?.todayPath === "function") {
    const spiralPath = String(spiralApi.todayPath() || "").trim();
    if (spiralPath) return spiralPath;
  }

  const internalPlugins = (app as unknown as {
    internalPlugins?: {
      plugins?: Record<string, { instance?: { options?: { folder?: string; format?: string } } }>;
    };
  }).internalPlugins;

  const opts = internalPlugins?.plugins?.["daily-notes"]?.instance?.options;
  const folder = String(opts?.folder || "").trim().replace(/\/+$/, "");
  const fmt = String(opts?.format || "YYYY-MM-DD").trim() || "YYYY-MM-DD";
  const momentFn = moment as unknown as (inp?: number) => { format: (f: string) => string };
  const fileName = `${momentFn(nowMs).format(fmt)}.md`;
  return folder ? `${folder}/${fileName}` : fileName;
}

export async function appendFocusToDailyNote(app: App, line: string, nowMs = Date.now()): Promise<boolean> {
  const path = resolveTodayDailyNotePath(app, nowMs);
  const file = app.vault.getAbstractFileByPath(path);
  if (!(file instanceof TFile)) {
    return false;
  }
  await app.vault.append(file, `\n${line}`);
  return true;
}
