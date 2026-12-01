import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatDailyNoteFocusLine } from "../src/engine/daily-note-format.ts";

describe("daily note focus line formatter", () => {
  it("formats with and without task label", () => {
    const s = new Date(2026, 11, 1, 14, 5, 0).getTime();
    const e = new Date(2026, 11, 1, 14, 30, 0).getTime();

    assert.equal(formatDailyNoteFocusLine(s, e, 25), "- 🍅 14:05–14:30 · 25m");
    assert.equal(formatDailyNoteFocusLine(s, e, 25, "  Draft   proposal "), "- 🍅 14:05–14:30 · 25m · Draft proposal");
  });
});
