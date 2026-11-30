import { useState } from "react"
import { askText, parseJSONLoose, toast, Spin, getOutLang } from "./lib.jsx"
import { levelsPrompt, parseLevels } from "./v61lib.js"

const TABS = [["kid", "🧒 Bachche ko"], ["school", "🎒 Class 11-12"], ["topper", "🏆 Topper level"]]
export default function Explain3Tab(){
  const [topic, setTopic] = useState(""), [out, setOut] = useState(null), [tab, setTab] = useState("school"), [busy, setBusy] = useState(false)
  const go = async ()=>{
    if(topic.trim().length < 2) return toast("Topic likho")
    setBusy(true)
    try{ const l = parseLevels(parseJSONLoose(await askText(levelsPrompt(topic.trim(), getOutLang() !== "en")))); if(!l) throw new Error("x"); setOut(l); setTab("school") }
    catch(e){ toast("Explain nahi hua. Dobara try karo.") }
    setBusy(false)
  }
  return (
    <div className="card tb" data-testid="explain3">
      <h3>🎚️ Explain in 3 Levels</h3>
      <p>Ek topic, teen level. Jo samajh aaye wahi se shuru karo, fir upar jao.</p>
      <label>Topic<input value={topic} onChange={e=>setTopic(e.target.value)} onKeyDown={e=>{ if(e.key === "Enter") go() }} maxLength={120} placeholder="e.g. Electromagnetic induction" data-testid="e3-input" /></label>
      <div className="duel-actions"><button type="button" className="btn btn-p" onClick={go} disabled={busy}>{busy ? <Spin /> : "Samjhao"}</button></div>
      {out && (
        <>
          <div className="room-opts">{TABS.map(([k, l])=><button type="button" key={k} className={"chip" + (tab === k ? " on" : "")} onClick={()=>setTab(k)}>{l}</button>)}</div>
          <div className="pd-ans" data-testid="e3-out"><p>{out[tab]}</p></div>
          <p className="coach-note">Agar "Bachche ko" wala samajh aaya par "Class 11-12" nahi, to beech ka gap hi tumhari problem hai. Wahi doubt me daalo.</p>
        </>
      )}
    </div>
  )
}
