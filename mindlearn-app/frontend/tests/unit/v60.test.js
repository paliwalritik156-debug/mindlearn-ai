import { describe, it, expect } from "vitest"
import { buildReport, heat, heatLabel, classSummary, dailyStreak, fmtSecs } from "../../src/v60lib.js"
import { dayKey } from "../../src/core.js"
const DAY = 86400000
describe("v60", () => {
  it("report caps and counts 7 days", () => {
    const now = Date.now()
    const r = buildReport([{ topic: "Algebra", attempts: 10, correct: 12 }, { topic: "X", attempts: 0, correct: 0 }], [{ at: now }, { at: now - 8 * DAY }], 3, now)
    expect(r.topics).toEqual([{ t: "Algebra", a: 10, c: 10 }]); expect(r.actions7).toBe(1); expect(r.streak).toBe(3)
  })
  it("heat colours + labels", () => { expect(heat(10)).toBe("#ef4444"); expect(heat(90)).toBe("#22c55e"); expect(heat(null)).toBe("#64748b"); expect(heatLabel(50)).toBe("weak") })
  it("class summary", () => {
    expect(classSummary({ n: 0 })).toContain("No students")
    expect(classSummary({ n: 2, topics: [{ topic: "Algebra", acc: 33, attempts: 15 }, { topic: "Optics", acc: 90, attempts: 9 }] })).toContain("Algebra (33%)")
  })
  it("daily streak counts consecutive days, tolerates not-yet-today", () => {
    const now = Date.now(), m = { [dayKey(now - DAY)]: { ok: true }, [dayKey(now - 2 * DAY)]: { ok: false } }
    expect(dailyStreak(m, now)).toBe(2); m[dayKey(now)] = { ok: true }; expect(dailyStreak(m, now)).toBe(3); expect(dailyStreak({}, now)).toBe(0)
  })
  it("fmtSecs", () => { expect(fmtSecs(12.4)).toBe("12s"); expect(fmtSecs(75)).toBe("1m 15s"); expect(fmtSecs(null)).toBe("") })
})
