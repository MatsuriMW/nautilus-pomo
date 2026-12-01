export function formatDailyNoteFocusLine(
  startMs: number,
  endMs: number,
  minutes: number,
  label = "",
): string {
  const s = formatHHMM(startMs);
  const e = formatHHMM(endMs);
  const mins = Math.max(1, Math.round(minutes));
  const cleanLabel = label.trim().replace(/\s+/g, " ");
  return cleanLabel ? `- 🍅 ${s}–${e} · ${mins}m · ${cleanLabel}` : `- 🍅 ${s}–${e} · ${mins}m`;
}

function formatHHMM(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}
