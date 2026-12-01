import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { getLogicalTodayStartMs } from "../src/engine/day-boundary.ts";

describe("logical dayCutoff boundary", () => {
  it("aligns pre-cutoff late night hours to previous logical day", () => {
    // 2026-12-02 01:30 AM with dayCutoff = 6 -> logical day started 2026-12-01 06:00 AM
    const lateNight = new Date(2026, 11, 2, 1, 30, 0).getTime();
    const expectedPrev = new Date(2026, 11, 1, 6, 0, 0, 0).getTime();
    assert.equal(getLogicalTodayStartMs(lateNight, 6), expectedPrev);

    // 2026-12-02 08:30 AM with dayCutoff = 6 -> logical day started 2026-12-02 06:00 AM
    const morning = new Date(2026, 11, 2, 8, 30, 0).getTime();
    const expectedToday = new Date(2026, 11, 2, 6, 0, 0, 0).getTime();
    assert.equal(getLogicalTodayStartMs(morning, 6), expectedToday);
  });
});
