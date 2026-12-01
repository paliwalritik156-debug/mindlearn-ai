// Pure helpers for v60: class reports + daily challenge.
import { DAY, dayKey } from "./core.js"
/* what a student's browser shares with a teacher: per-topic attempts/correct, 7-day activity count, streak */
export function buildReport(weak, activity, streak, now = Date.now()){
  const topics = (weak || []).filter(w=>w.attempts > 0).slice(0, 30).map(w=>({ t: String(w.topic || "General").slice(0, 40), a: w.attempts, c: Math.min(w.correct, w.attempts) }))
  const actions7 = (activity || []).filter(a=>a.at >= now - 7 * DAY).length
  return { topics, actions7, streak: streak || 0 }
}
/* heatmap colour: red (weak) -> amber -> green */
export function heat(acc){
  if(acc == null) return "#64748b"
  if(acc < 40) return "#ef4444"
  if(acc < 60) return "#f97316"
  if(acc < 75) return "#eab308"
  return "#22c55e"
}
export const heatLabel = acc=>acc == null ? "no data" : acc < 40 ? "very weak" : acc < 60 ? "weak" : acc < 75 ? "ok" : "strong"
export function classSummary(ov){
  if(!ov || !ov.n) return "No students have joined yet."
  const w = (ov.topics || []).filter(t=>t.acc != null && t.acc < 60 && t.attempts >= 3).slice(0, 3)
  return w.length ? `The class is weak in these topics: ${w.map(t=>`${t.topic} (${t.acc}%)`).join(", ")}. Teach these first.` : "No major weak topics right now (or there isn't enough data yet)."
}
/* daily streak from {date:{ok}} map: consecutive days with an answer (correct or not counts as showing up) */
export function dailyStreak(map, now = Date.now()){
  let n = 0, t = now
  if(!map?.[dayKey(t)]) t -= DAY
  while(map?.[dayKey(t)]){ n++; t -= DAY }
  return n
}
export const fmtSecs = s=>s == null ? "" : s < 60 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`
