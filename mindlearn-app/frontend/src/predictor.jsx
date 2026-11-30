import { useState } from "react"
import { askText, parseJSONLoose, toast, Spin, getOutLang, useLocalState } from "./lib.jsx"
import { predictorPrompt, parsePredictor } from "./v59lib.js"

const TAG = { high: "🔥 High", medium: "⚡ Medium", low: "💤 Low" }
export default function PredictorTab(){
  const [focus, setFocus] = useState("")
  const [items, setItems] = useLocalState("ml_predict", [])
  const [busy, setBusy] = useState(false)
  const make = async ()=>{
    setBusy(true)
    try{
      const l = parsePredictor(parseJSONLoose(await askText(predictorPrompt(focus.trim(), getOutLang() !== "en"))))
      if(!l.length) throw new Error("none"); setItems(l)
    }catch(e){ toast("Predict nahi ho paya. PDF upload hai? Dobara try karo.") }
    setBusy(false)
  }
  return (
    <div className="card tb" data-testid="predictor">
      <h3>🔮 Exam Predictor</h3>
      <p>Tumhare PDF me jo cheezein zyada zor dekar likhi hain, unse AI andaza lagata hai ki kaunse sawal aa sakte hain.</p>
      <label>Focus (optional)<input value={focus} onChange={e=>setFocus(e.target.value)} maxLength={80} placeholder="e.g. Unit 2" /></label>
      <div className="duel-actions"><button type="button" className="btn btn-p" onClick={make} disabled={busy}>{busy ? <Spin /> : items.length ? "Dobara predict" : "Predict questions"}</button></div>
      {items.map((x, i)=>(
        <div key={i} className={"pr-item " + x.chance} data-testid="pr-item"><span className="pr-tag">{TAG[x.chance]}</span><b>{x.question}</b>{x.topic && <small>Topic: {x.topic}</small>}{x.why && <small>Kyun: {x.why}</small>}</div>
      ))}
      {items.length > 0 && <p className="coach-note">Ye sirf andaza hai, guarantee nahi. Poora syllabus padhna zaroori hai. Predictor bas time kam ho to priority batata hai.</p>}
    </div>
  )
}
