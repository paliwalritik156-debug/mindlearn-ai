import { useState } from "react"
import { askText, parseJSONLoose, toast, Spin, getOutLang } from "./lib.jsx"
import { WRITE_MARKS, writePrompt, parseWrite } from "./v61lib.js"
import { wordCount } from "./interviewlib.js"

export default function AnswerWriteTab(){
  const [q, setQ] = useState(""), [marks, setMarks] = useState(5), [ans, setAns] = useState(""), [fb, setFb] = useState(null), [busy, setBusy] = useState(false)
  const want = marks === 3 ? "50-80" : marks === 5 ? "100-150" : "200-300"
  const go = async ()=>{
    if(q.trim().length < 5) return toast("Write the question first")
    if(wordCount(ans) < 15) return toast("Write a longer answer (at least 15 words)")
    setBusy(true); setFb(null)
    try{ const f = parseWrite(parseJSONLoose(await askText(writePrompt({ q, marks, answer: ans, hi: getOutLang() !== "en" }))), marks); if(!f) throw new Error("x"); setFb(f) }
    catch(e){ toast("Couldn't check your answer. Please try again.") }
    setBusy(false)
  }
  return (
    <div className="card tb" data-testid="answerwrite">
      <h3>📝 Answer Writing Trainer</h3>
      <p>Write a long answer and the AI will act like an examiner: it gives marks, points out gaps and suggests a better structure.</p>
      <label>Question<input value={q} onChange={e=>setQ(e.target.value)} maxLength={400} placeholder="e.g. Explain the process of photosynthesis" data-testid="aw-q" /></label>
      <div className="room-opts">Marks: {WRITE_MARKS.map(m=><button type="button" key={m} className={"chip" + (marks === m ? " on" : "")} onClick={()=>setMarks(m)}>{m}</button>)} <small>(~{want} words)</small></div>
      <label>Your answer<textarea className="input" rows={9} value={ans} onChange={e=>setAns(e.target.value)} maxLength={4000} data-testid="aw-ans" /></label>
      <small>{wordCount(ans)} words</small>
      <div className="duel-actions"><button type="button" className="btn btn-p" onClick={go} disabled={busy}>{busy ? <Spin /> : "Get my marks"}</button></div>
      {fb && (
        <div className="pd-ans" data-testid="aw-fb">
          <p><b>Marks: {fb.score}/{fb.marks}</b></p>
          {fb.structure && <p><b>Structure:</b> {fb.structure}</p>}
          {fb.missing.length > 0 && <><p><b>Points you missed:</b></p><ul>{fb.missing.map((m, i)=><li key={i}>{m}</li>)}</ul></>}
          {fb.improved && <><p><b>Better version:</b></p>{fb.improved.split("\n").map((l, i)=><p key={i}>{l}</p>)}</>}
          {fb.tip && <p>💡 {fb.tip}</p>}
        </div>
      )}
      {fb && <p className="coach-note">This is an AI estimate. A real examiner may give different marks. Have your teacher check it too.</p>}
    </div>
  )
}
