// Pure helpers for v59: mind map, exam predictor, handwriting check.
const clip = (s, n)=>String(s || "").replace(/\s+/g, " ").trim().slice(0, n)

export const mindMapPrompt = (focus, hi)=>`Make a MIND MAP of the uploaded document${focus ? ` focusing on: ${focus}` : ""}. Use ONLY the document. Return ONLY JSON: {"title":"central topic, max 5 words","branches":[{"name":"main idea, max 4 words","children":[{"name":"sub idea, max 5 words","note":"one short line explaining it"}]}]}. 4 to 7 branches, 2 to 5 children each.${hi ? " Write in simple Hinglish." : ""}`
export function parseMindMap(d){
  const arr = Array.isArray(d?.branches) ? d.branches : []
  const branches = arr.map(b=>({
    name: clip(b?.name, 36),
    children: (Array.isArray(b?.children) ? b.children : []).map(c=>typeof c === "string" ? { name: clip(c, 40), note: "" } : { name: clip(c?.name, 40), note: clip(c?.note, 160) }).filter(c=>c.name).slice(0, 5),
  })).filter(b=>b.name).slice(0, 7)
  return branches.length >= 2 ? { title: clip(d?.title, 40) || "Mind map", branches } : null
}
/* radial layout: returns {nodes:[{id,label,note,x,y,lvl,b}], edges:[{from,to,b}]} inside a W x H box */
export function layoutMap(map, W = 900, H = 640){
  const cx = W / 2, cy = H / 2, r1 = Math.min(W, H) * 0.26, r2 = Math.min(W, H) * 0.47
  const nodes = [{ id: "root", label: map.title, note: "", x: cx, y: cy, lvl: 0, b: -1 }], edges = []
  const nb = map.branches.length
  map.branches.forEach((b, i)=>{
    const a = -Math.PI / 2 + i / nb * Math.PI * 2
    const id = "b" + i
    nodes.push({ id, label: b.name, note: "", x: cx + Math.cos(a) * r1 * 1.25, y: cy + Math.sin(a) * r1, lvl: 1, b: i })
    edges.push({ from: "root", to: id, b: i })
    const n = b.children.length, spread = Math.min(1.1, 0.42 * Math.max(1, n - 0.2))
    b.children.forEach((c, j)=>{
      const aa = a + (n === 1 ? 0 : (j / (n - 1) - 0.5) * spread)
      const cid = id + "c" + j
      nodes.push({ id: cid, label: c.name, note: c.note, x: cx + Math.cos(aa) * r2 * 1.5, y: cy + Math.sin(aa) * r2 * 1.02, lvl: 2, b: i })
      edges.push({ from: id, to: cid, b: i })
    })
  })
  nodes.forEach(n=>{ n.x = Math.max(70, Math.min(W - 70, n.x)); n.y = Math.max(22, Math.min(H - 22, n.y)) })
  return { nodes, edges }
}
export const nodeCards = (map)=>map.branches.flatMap(b=>b.children.filter(c=>c.note).map(c=>({ q: `${map.title}: ${c.name}?`, a: c.note })))

export const predictorPrompt = (focus, hi)=>`You are an exam paper setter. From the uploaded document${focus ? ` (focus: ${focus})` : ""}, predict the 8 most likely exam questions, based on what is emphasised, repeated, defined or numerically heavy in it. Return ONLY JSON: {"items":[{"topic":"2-3 words","question":"the likely question","chance":"high|medium|low","why":"one short reason from the document"}]}. Order by chance. Use ONLY the document.${hi ? " Write in simple Hinglish." : ""}`
export function parsePredictor(d){
  const arr = Array.isArray(d?.items) ? d.items : Array.isArray(d) ? d : []
  const rank = { high: 0, medium: 1, low: 2 }
  return arr.map(x=>({ topic: clip(x?.topic, 30), question: clip(x?.question, 220), chance: rank[String(x?.chance).toLowerCase()] !== undefined ? String(x.chance).toLowerCase() : "medium", why: clip(x?.why, 160) }))
    .filter(x=>x.question.length > 8).sort((a, b)=>rank[a.chance] - rank[b.chance]).slice(0, 10)
}

export const gradeMarks = [2, 3, 5, 10]
export function gradeNote(question, marks){ return [question ? `Question: ${clip(question, 300)}` : "", `Maximum marks: ${marks}`].filter(Boolean).join(". ") }
export function weekCard(s){ return { kind: "week", big: `${s.actions}`, sub: `study actions this week · ${s.streak}-day streak`, who: s.avg == null ? "" : `quiz avg ${s.avg}%` } }
