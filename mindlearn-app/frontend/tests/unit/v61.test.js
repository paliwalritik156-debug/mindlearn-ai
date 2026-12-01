import { describe, it, expect } from "vitest"
import { parseSyllabus, progress, paceText, toggleTopic, addDoubt, pendingCount, parseLevels, parseWrite, parseFacts, nextDeck, phaseOf, parentSnapshot } from "../../src/v61lib.js"
const DAY = 86400000
describe("v61", () => {
  const syl = parseSyllabus({ units: [{ name: "Mechanics", topics: ["Force", { name: "Work" }, ""] }, { name: "", topics: ["x"] }, { name: "Optics", topics: ["Lens"] }] })
  it("syllabus parse + progress + pace", () => {
    expect(syl.units.length).toBe(2); expect(syl.units[0].topics.length).toBe(2); expect(parseSyllabus({})).toBeNull()
    let s = toggleTopic(syl, 0, 0); expect(progress(s)).toEqual({ total: 3, done: 1, left: 2, pct: 33 })
    expect(syl.units[0].topics[0].done).toBe(false)
    expect(paceText(s, 4)).toContain("1 topic a day"); expect(paceText(s, null)).toContain("exam date"); expect(paceText(s, 0)).toContain("already over")
    s = toggleTopic(toggleTopic(s, 0, 1), 1, 0); expect(paceText(s, 5)).toContain("complete")
    expect(paceText(syl, 1)).not.toContain("tight"); const big = { units: [{ id: "a", name: "A", topics: Array.from({ length: 12 }, (_, i)=>({ t: "t" + i, done: false })) }] }; expect(paceText(big, 2)).toContain("tight")
  })
  it("doubts dedupe and count", () => {
    let l = addDoubt([], "Why is the sky blue?"); expect(l.length).toBe(1); l = addDoubt(l, "why is the sky blue?"); expect(l.length).toBe(1)
    expect(addDoubt(l, "hi")).toBe(l); l[0].done = true; expect(pendingCount(l)).toBe(0)
  })
  it("levels and write feedback", () => {
    expect(parseLevels({ kid: "a", school: "b" })).toBeNull(); expect(parseLevels({ kid: "a", school: "b", topper: "c" }).topper).toBe("c")
    const f = parseWrite({ score: 9.7, structure: "ok", missing: ["x", ""], improved: "- a", tip: "t" }, 5); expect(f.score).toBe(5); expect(f.missing).toEqual(["x"]); expect(parseWrite(null, 5)).toBeNull()
    expect(parseWrite({ score: -2 }, 3).score).toBe(0); expect(parseWrite({ score: 2.4 }, 5).score).toBe(2.5)
  })
  it("fact cards + deck loop", () => {
    const c = parseFacts({ cards: [{ front: "F=?", back: "ma", kind: "formula" }, { front: "x", back: "" }, { front: "Year", back: "1947", kind: "weird" }] })
    expect(c.length).toBe(2); expect(c[1].kind).toBe("fact")
    expect(nextDeck([1, 2, 3], false)).toEqual([2, 3, 1]); expect(nextDeck([1, 2, 3], true)).toEqual([2, 3]); expect(nextDeck([1], true)).toEqual([])
  })
  it("phase by days left", () => { expect([null, 10, 3, 2, 1, 0, -1].map(phaseOf)).toEqual(["prep", "prep", "d3", "d3", "d1", "d0", "prep"]) })
  it("parent snapshot has no private data", () => {
    const now = Date.now(), s = parentSnapshot({ name: "  Ritik  ", weak: [{ topic: "Algebra", attempts: 5, acc: 30 }, { topic: "Optics", attempts: 1, acc: 0 }, { topic: "Ok", attempts: 9, acc: 90 }], activity: [{ at: now }, { at: now - DAY }, { at: now - 9 * DAY }], scores: [{ date: new Date(now).toISOString(), pct: 80 }], streak: 2, now })
    expect(s.name).toBe("Ritik"); expect(s.actions).toBe(2); expect(s.avg).toBe(80); expect(s.weak).toEqual([{ topic: "Algebra", acc: 30 }]); expect(s.days.length).toBe(7); expect(s.days[6]).toBe(1); expect(Object.keys(s)).not.toContain("email")
  })
})
