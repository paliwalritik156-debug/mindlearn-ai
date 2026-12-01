import { useState } from "react"
import { askText, parseJSONLoose, toast, Spin, getOutLang } from "./lib.jsx"
import { levelsPrompt, parseLevels } from "./v61lib.js"

const TABS = [["kid", "🧒 For a kid"], ["school", "🎒 Class 11-12"], ["topper", "🏆 Topper level"]]
export default function Explain3Tab(){
  const [topic, setTopic] = useState(""), [out, setOut] = useState(null), [tab, setTab] = useState("school"), [busy, setBusy] = useState(false)
  const go = async ()=>{
    if(topic.trim().length < 2) return toast("Enter a topic")
    setBusy(true)
    try{ const l = parseLevels(parseJSONLoose(await askText(levelsPrompt(topic.trim(), getOutLang() !== "en")))); if(!l) throw new Error("x"); setOut(l); setTab("school") }
    catch(e){ toast("Couldn't explain it. Please try again.") }
    setBusy(false)
  }
  return (
    <div className="card tb" data-testid="explain3">
      <h3>🎚️ Explain in 3 Levels</h3>
      <p>One topic, three levels. Start at the level that makes sense to you, then move up.</p>
      <label>Topic<input value={topic} onChange={e=>setTopic(e.target.value)} onKeyDown={e=>{ if(e.key === "Enter") go() }} maxLength={120} placeholder="e.g. Electromagnetic induction" data-testid="e3-input" /></label>
      <div className="duel-actions"><button type="button" className="btn btn-p" onClick={go} disabled={busy}>{busy ? <Spin /> : "Explain"}</button></div>
      {out && (
        <>
          <div className="room-opts">{TABS.map(([k, l])=><button type="button" key={k} className={"chip" + (tab === k ? " on" : "")} onClick={()=>setTab(k)}>{l}</button>)}</div>
          <div className="pd-ans" data-testid="e3-out"><p>{out[tab]}</p></div>
          <p className="coach-note">If the "For a kid" version makes sense but "Class 11-12" doesn't, the gap in between is your real problem. Put that in your doubts.</p>
        </>
      )}
    </div>
  )
}
