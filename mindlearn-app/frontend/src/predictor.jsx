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
    }catch(e){ toast("Couldn't predict questions. Make sure a PDF is uploaded, then try again.") }
    setBusy(false)
  }
  return (
    <div className="card tb" data-testid="predictor">
      <h3>🔮 Exam Predictor</h3>
      <p>The AI looks at what your PDF stresses most and guesses which questions could come up.</p>
      <label>Focus (optional)<input value={focus} onChange={e=>setFocus(e.target.value)} maxLength={80} placeholder="e.g. Unit 2" /></label>
      <div className="duel-actions"><button type="button" className="btn btn-p" onClick={make} disabled={busy}>{busy ? <Spin /> : items.length ? "Predict again" : "Predict questions"}</button></div>
      {items.map((x, i)=>(
        <div key={i} className={"pr-item " + x.chance} data-testid="pr-item"><span className="pr-tag">{TAG[x.chance]}</span><b>{x.question}</b>{x.topic && <small>Topic: {x.topic}</small>}{x.why && <small>Why: {x.why}</small>}</div>
      ))}
      {items.length > 0 && <p className="coach-note">This is only a guess, not a guarantee. You still need to study the full syllabus. The predictor just helps you prioritise when time is short.</p>}
    </div>
  )
}
