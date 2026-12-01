import { useEffect, useState } from "react"
import { useLocalState } from "./lib.jsx"
import { daysLeft } from "./coach.js"
import { CHECKLISTS, phaseOf, BREATH } from "./v61lib.js"

export default function ExamDayTab(){
  const [coach] = useLocalState("ml_coach", {})
  const dl = daysLeft(coach?.date)
  const [phase, setPhase] = useState(phaseOf(dl))
  const [ticks, setTicks] = useLocalState("ml_examday", {})
  const L = CHECKLISTS[phase]
  const [b, setB] = useState(null)      // breathing: {i, left}
  useEffect(()=>{
    if(!b) return
    const id = setTimeout(()=>{
      if(b.left > 1) setB({ ...b, left: b.left - 1 })
      else { const n = b.i + 1; setB(n >= BREATH.length * 4 ? null : { i: n, left: BREATH[n % BREATH.length][1] }) }
    }, 1000)
    return ()=>clearTimeout(id)
  }, [b])
  const step = b ? BREATH[b.i % BREATH.length] : null
  return (
    <div className="card tb" data-testid="examday">
      <h3>🎒 Exam Day Checklist</h3>
      <p>{dl == null ? "Set your exam date in Exam Coach and the right checklist will open automatically." : dl < 0 ? "Your exam is over. Now wait for results and plan what comes next." : `${dl} days until your exam.`}</p>
      <div className="room-opts">{Object.entries(CHECKLISTS).map(([k, v])=><button type="button" key={k} className={"chip" + (phase === k ? " on" : "")} onClick={()=>setPhase(k)}>{v.title}</button>)}</div>
      <div className="ed-list">
        {L.items.map(it=>{ const key = phase + ":" + it; return <label key={key} className="syl-topic"><input type="checkbox" checked={!!ticks[key]} onChange={()=>setTicks(t=>({ ...t, [key]: !t[key] }))} data-testid="ed-check" /> <span style={ticks[key] ? { textDecoration: "line-through", opacity: .6 } : null}>{it}</span></label> })}
      </div>
      <div className="ed-breath" data-testid="ed-breath">
        <div className={"ed-circle" + (b ? " on s" + (b.i % 3) : "")}>{step ? <><b>{step[0]}</b><span>{b.left}</span></> : "😌"}</div>
        <button type="button" className="btn" onClick={()=>setB(b ? null : { i: 0, left: BREATH[0][1] })}>{b ? "Stop" : "2-minute calm breathing (4-4-6)"}</button>
      </div>
      <p className="coach-note">Feeling nervous is normal. This checklist is a guide; always follow your exam's official instructions first.</p>
    </div>
  )
}
