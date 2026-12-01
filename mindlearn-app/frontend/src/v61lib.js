// Pure helpers for v61: syllabus, doubts, 3-level explainer, answer writing, fact flash, exam-day checklist, parent snapshot.
import { DAY } from "./core.js"
const clip = (s, n)=>String(s || "").replace(/\s+/g, " ").trim().slice(0, n)
const uid = ()=>Math.random().toString(36).slice(2, 9)

/* ---- syllabus ---- */
export const syllabusPrompt = ({ exam, subject, fromPdf, hi })=>fromPdf
  ? `List the syllabus structure of the uploaded document as units and topics. Use ONLY the document. Return ONLY JSON: {"units":[{"name":"unit/chapter","topics":["topic","topic"]}]}. Max 12 units, 3 to 12 topics each, short names.${hi ? " Names in simple Hinglish where natural." : ""}`
  : `List the standard syllabus for ${clip(exam, 40) || "the exam"}${subject ? `, subject: ${clip(subject, 40)}` : ""} as units and topics. Return ONLY JSON: {"units":[{"name":"unit/chapter","topics":["topic","topic"]}]}. Max 12 units, 3 to 12 topics each, short names. Do not invent topics you are not sure belong to it.`
export function parseSyllabus(d){
  const units = (Array.isArray(d?.units) ? d.units : []).map(u=>({
    id: uid(), name: clip(u?.name, 50),
    topics: (Array.isArray(u?.topics) ? u.topics : []).map(t=>clip(typeof t === "string" ? t : t?.name, 70)).filter(Boolean).slice(0, 15).map(t=>({ t, done: false })),
  })).filter(u=>u.name && u.topics.length).slice(0, 12)
  return units.length ? { units } : null
}
export function progress(s){
  const all = (s?.units || []).flatMap(u=>u.topics), done = all.filter(t=>t.done).length
  return { total: all.length, done, left: all.length - done, pct: all.length ? Math.round(done / all.length * 100) : 0 }
}
export function paceText(s, daysLeft){
  const p = progress(s)
  if(!p.total) return ""
  if(p.left === 0) return "🎉 Syllabus complete. Now revision and mock tests."
  if(daysLeft == null) return `${p.left} topics left. Set your exam date in Exam Coach to get a daily target.`
  if(daysLeft <= 0) return `${p.left} topics left, but your exam is here or already over. Do the most important topics first.`
  const per = p.left / daysLeft
  return `${p.left} topics left, ${daysLeft} days to go: do ${per <= 1 ? "1 topic" : Math.ceil(per) + " topics"} a day${per > 4 ? " (that is tight, so start with weak and important topics)" : ""}.`
}
export const toggleTopic = (s, uidx, tidx)=>({ units: s.units.map((u, i)=>i !== uidx ? u : { ...u, topics: u.topics.map((t, j)=>j === tidx ? { ...t, done: !t.done } : t) }) })

/* ---- doubts ---- */
export function addDoubt(list, text, now = Date.now()){
  const t = clip(text, 400); if(t.length < 5) return list
  if(list.some(d=>d.q.toLowerCase() === t.toLowerCase())) return list
  return [{ id: uid(), q: t, at: now, done: false, a: "" }, ...list].slice(0, 100)
}
export const pendingCount = list=>(list || []).filter(d=>!d.done).length
export const doubtPrompt = (q, hi)=>`A student has this doubt. Explain clearly in at most 8 short lines, with one simple example. If the uploaded document covers it, use it, otherwise answer from general knowledge and say so.${hi ? " Reply in simple Hinglish." : ""}\nDoubt: ${q}`

/* ---- 3 level explainer ---- */
export const levelsPrompt = (topic, hi)=>`Explain "${clip(topic, 120)}" at three levels. Return ONLY JSON: {"kid":"for a 10-year-old, with a simple everyday analogy, max 60 words","school":"for a class 11-12 student, max 90 words","topper":"for an exam topper: precise definitions, formulas/keywords, common traps, max 120 words"}.${hi ? " Write in simple Hinglish." : ""}`
export function parseLevels(d){
  const o = { kid: clip(d?.kid, 700), school: clip(d?.school, 900), topper: clip(d?.topper, 1100) }
  return o.kid && o.school && o.topper ? o : null
}

/* ---- answer writing ---- */
export const WRITE_MARKS = [3, 5, 10]
export const writePrompt = ({ q, marks, answer, hi })=>`You are a strict but fair examiner. Mark this ${marks}-mark answer.\nQuestion: ${clip(q, 400)}\nStudent answer:\n"""${String(answer || "").slice(0, 3500)}"""\nReturn ONLY JSON: {"score":number out of ${marks},"structure":"1-2 lines on intro/body/conclusion structure","missing":["key points or keywords missing"],"improved":"a better version of the answer outline in 4-6 short bullet lines","tip":"one tip to gain marks"}.${hi ? " Write feedback in simple Hinglish." : ""}`
export function parseWrite(d, marks){
  if(!d) return null
  const sc = Math.max(0, Math.min(marks, Math.round((+d.score || 0) * 2) / 2))
  return { score: sc, marks, structure: clip(d.structure, 300), missing: (Array.isArray(d.missing) ? d.missing : []).map(x=>clip(x, 100)).filter(Boolean).slice(0, 6), improved: String(d.improved || "").trim().slice(0, 1200), tip: clip(d.tip, 200) }
}

/* ---- fact flash ---- */
export const factPrompt = (focus, hi)=>`From the uploaded document${focus ? ` (focus: ${focus})` : ""}, extract 20 quick-revision cards: formulas, definitions, dates, key facts. Use ONLY the document. Return ONLY JSON: {"cards":[{"front":"what to recall (short)","back":"the answer (short)","kind":"formula|definition|date|fact"}]}.${hi ? " Write in simple Hinglish." : ""}`
export function parseFacts(d){
  return (Array.isArray(d?.cards) ? d.cards : []).map(c=>({ front: clip(c?.front, 120), back: clip(c?.back, 220), kind: ["formula", "definition", "date", "fact"].includes(c?.kind) ? c.kind : "fact" })).filter(c=>c.front && c.back).slice(0, 30)
}
/* known/again deck logic: 'again' cards go to the back of the queue, 'known' are removed */
export function nextDeck(queue, known){ const [h, ...rest] = queue; return known ? rest : [...rest, h] }

/* ---- exam day checklist ---- */
export const CHECKLISTS = {
  d3: { title: "3 days before", items: ["Don't start new topics, just revise", "Go through your formula sheet once, fully", "Take 1 timed mock paper", "5 questions on weak topics every day", "Confirm where your admit card and ID are", "Check the route to the exam centre"] },
  d1: { title: "The day before", items: ["Look only at formulas, dates and short notes", "Pack your bag: admit card, ID, 2 pens, pencil, water", "Lay out your clothes and set 2 alarms", "Sleep early; don't study anything new tonight", "Park plans for after the exam and focus only on the exam"] },
  d0: { title: "Exam morning", items: ["Eat a light breakfast and drink water", "Check your admit card and ID are in the bag", "Plan to reach 30 minutes early", "Read the whole paper once as soon as you get it", "Do what you know first; if you get stuck, move on"] },
  prep: { title: "Preparation time", items: ["Check the remaining topics in Syllabus Tracker", "Daily Challenge and SRS cards every day", "One mock every week", "Weak-Spot Radar topics first"] },
}
export function phaseOf(days){ return days == null || days > 3 ? "prep" : days >= 2 ? "d3" : days === 1 ? "d1" : days === 0 ? "d0" : "prep" }
export const BREATH = [["Breathe in", 4], ["Hold", 4], ["Breathe out", 6]]

/* ---- parent snapshot (no email, no content) ---- */
export function parentSnapshot({ name, weak, activity, scores, streak, now = Date.now() }){
  const since = now - 7 * DAY
  const acts = (activity || []).filter(a=>a.at >= since), wk = (scores || []).filter(s=>new Date(s.date).getTime() >= since)
  const days = Array.from({ length: 7 }, (_, i)=>{ const d0 = new Date(now - (6 - i) * DAY); d0.setHours(0, 0, 0, 0); const a = d0.getTime(); return (activity || []).filter(x=>x.at >= a && x.at < a + DAY).length })
  return {
    name: clip(name, 24) || "Student", actions: acts.length, quizzes: wk.length, streak: streak || 0, days,
    avg: wk.length ? Math.round(wk.reduce((a, s)=>a + (+s.pct || 0), 0) / wk.length) : null,
    weak: (weak || []).filter(w=>w.attempts >= 2 && w.acc < 60).slice(0, 5).map(w=>({ topic: clip(w.topic, 40), acc: w.acc })),
  }
}
