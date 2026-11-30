import { describe, it, expect } from "vitest"
import { parseMindMap, layoutMap, nodeCards, parsePredictor, gradeNote, weekCard, predictorPrompt } from "../../src/v59lib.js"
const raw = { title: "Photosynthesis", branches: [{ name: "Light reactions", children: [{ name: "Thylakoid", note: "Where light is absorbed" }, "ATP"] }, { name: "Calvin cycle", children: [{ name: "Stroma", note: "Fixes CO2" }] }, { name: "", children: [] }] }
describe("v59", () => {
  it("parses a mind map and drops junk", () => {
    const m = parseMindMap(raw); expect(m.branches.length).toBe(2); expect(m.branches[0].children[1].name).toBe("ATP")
    expect(parseMindMap({ branches: [{ name: "only" }] })).toBeNull(); expect(parseMindMap(null)).toBeNull()
  })
  it("layout keeps nodes inside the box and links every child", () => {
    const { nodes, edges } = layoutMap(parseMindMap(raw), 900, 640)
    expect(nodes.length).toBe(1 + 2 + 3); expect(edges.length).toBe(5)
    nodes.forEach(n=>{ expect(n.x).toBeGreaterThanOrEqual(70); expect(n.x).toBeLessThanOrEqual(830); expect(n.y).toBeGreaterThanOrEqual(22); expect(n.y).toBeLessThanOrEqual(618) })
  })
  it("flashcards only from nodes with notes", () => { const c = nodeCards(parseMindMap(raw)); expect(c.length).toBe(2); expect(c[0].a).toBe("Where light is absorbed") })
  it("predictor sorts by chance and defaults unknown", () => {
    const l = parsePredictor({ items: [{ question: "Define osmosis in detail", chance: "low" }, { question: "State Newton's second law", chance: "HIGH", why: "stressed" }, { question: "x" }, { question: "Explain the Calvin cycle", chance: "weird" }] })
    expect(l.map(x=>x.chance)).toEqual(["high", "medium", "low"]); expect(parsePredictor("junk")).toEqual([])
    expect(predictorPrompt("Unit 2", true)).toContain("Hinglish")
  })
  it("grade note + week card", () => {
    expect(gradeNote("Define force", 5)).toBe("Question: Define force. Maximum marks: 5"); expect(gradeNote("", 3)).toBe("Maximum marks: 3")
    expect(weekCard({ actions: 12, streak: 4, avg: null }).who).toBe("")
  })
})
