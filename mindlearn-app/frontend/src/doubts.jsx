import { useState } from "react"
import { askText, toast, Spin, getOutLang, useLocalState, VoiceInput } from "./lib.jsx"
import { addDoubt, pendingCount, doubtPrompt } from "./v61lib.js"

export default function DoubtsTab(){
  const [list, setList] = useLocalState("ml_doubts", [])
  const [text, setText] = useState(""), [busy, setBusy] = useState(null), [show, setShow] = useState("pending")
  const add = ()=>{ const n = addDoubt(list, text); if(n === list) return toast(text.trim().length < 5 ? "Add a bit more detail to your doubt" : "This doubt is already in your inbox"); setList(n); setText("") }
  const solve = async d=>{
    setBusy(d.id)
    try{ const a = await askText(doubtPrompt(d.q, getOutLang() !== "en")); if(!a || a.length < 10) throw new Error("x"); setList(l=>l.map(x=>x.id === d.id ? { ...x, a } : x)) }
    catch(e){ toast("Couldn't solve it. Please try again.") }
    setBusy(null)
  }
  const mark = (id, done)=>setList(l=>l.map(x=>x.id === id ? { ...x, done } : x))
  const shown = list.filter(d=>show === "pending" ? !d.done : d.done)
  return (
    <div className="card tb" data-testid="doubts">
      <h3>📥 Doubt Inbox</h3>
      <p>Drop a doubt here whenever it comes up, then solve them one by one later so nothing gets forgotten. Pending: <b data-testid="d-pending">{pendingCount(list)}</b></p>
      <label>New doubt<textarea className="input" rows={2} maxLength={400} value={text} onChange={e=>setText(e.target.value)} placeholder="e.g. Why does the Calvin cycle need ATP?" data-testid="d-input" /></label>
      <div className="duel-actions"><button type="button" className="btn btn-p" onClick={add}>Add to inbox</button><VoiceInput onResult={t=>setText(x=>(x ? x + " " : "") + t)} /></div>
      <div className="room-opts"><button type="button" className={"chip" + (show === "pending" ? " on" : "")} onClick={()=>setShow("pending")}>Pending</button><button type="button" className={"chip" + (show === "done" ? " on" : "")} onClick={()=>setShow("done")}>Solved</button></div>
      {!shown.length && <p className="coach-note">{show === "pending" ? "No pending doubts." : "No solved doubts yet."}</p>}
      {shown.map(d=>(
        <div className="dbx-item" key={d.id} data-testid="d-item">
          <b>{d.q}</b>
          {d.a && <div className="pd-ans">{d.a.split("\n").map((l, i)=><p key={i}>{l}</p>)}</div>}
          <div className="duel-actions">
            {!d.done && <button type="button" className="btn btn-sm btn-p" onClick={()=>solve(d)} disabled={busy === d.id}>{busy === d.id ? <Spin /> : d.a ? "Solve again" : "Solve with AI"}</button>}
            {!d.done ? <button type="button" className="btn btn-sm" onClick={()=>mark(d.id, true)}>✓ Understood</button> : <button type="button" className="btn btn-sm" onClick={()=>mark(d.id, false)}>Move back to pending</button>}
            <button type="button" className="btn btn-sm btn-ghost" onClick={()=>setList(l=>l.filter(x=>x.id !== d.id))} aria-label="Delete doubt">🗑</button>
          </div>
        </div>
      ))}
      <p className="coach-note">AI answers can be wrong. Confirm important doubts with a teacher or your textbook.</p>
    </div>
  )
}
