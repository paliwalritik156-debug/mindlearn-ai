import { useState } from "react"
import { askText, parseJSONLoose, toast, Spin, getOutLang, useLocalState } from "./lib.jsx"
import { syllabusPrompt, parseSyllabus, progress, paceText, toggleTopic } from "./v61lib.js"
import { daysLeft } from "./coach.js"

export default function SyllabusTab(){
  const [s, setS] = useLocalState("ml_syllabus", null)
  const [coach] = useLocalState("ml_coach", {})
  const [exam, setExam] = useState(coach?.exam || ""), [subject, setSubject] = useState(""), [busy, setBusy] = useState(false)
  const [open, setOpen] = useState({})
  const make = async fromPdf=>{
    if(!fromPdf && exam.trim().length < 2) return toast("Exam ka naam likho (jaise NEET, JEE, Class 10 Science)")
    setBusy(true)
    try{
      const d = parseSyllabus(parseJSONLoose(await askText(syllabusPrompt({ exam, subject, fromPdf, hi: getOutLang() !== "en" }))))
      if(!d) throw new Error("bad"); setS(d)
    }catch(e){ toast(fromPdf ? "PDF se syllabus nahi bana. PDF upload hai?" : "Syllabus nahi bana. Dobara try karo.") }
    setBusy(false)
  }
  const p = progress(s), dl = daysLeft(coach?.date)
  return (
    <div className="card tb" data-testid="syllabus">
      <h3>✅ Syllabus Tracker</h3>
      <p>Syllabus banao, har topic pe tick lagao, aur dekho kitna baaki hai aur roz kitna karna hai.</p>
      <div className="duel-actions" style={{ flexWrap: "wrap", alignItems: "end" }}>
        <label style={{ flex: 1, minWidth: 140 }}>Exam / class<input value={exam} onChange={e=>setExam(e.target.value)} maxLength={40} placeholder="NEET, JEE, Class 10" /></label>
        <label style={{ flex: 1, minWidth: 140 }}>Subject (optional)<input value={subject} onChange={e=>setSubject(e.target.value)} maxLength={40} placeholder="Physics" /></label>
      </div>
      <div className="duel-actions">
        <button type="button" className="btn btn-p" onClick={()=>make(false)} disabled={busy}>{busy ? <Spin /> : s ? "Naya syllabus" : "Syllabus banao"}</button>
        <button type="button" className="btn" onClick={()=>make(true)} disabled={busy}>📄 Mere PDF se</button>
        {s && <button type="button" className="btn btn-ghost" onClick={()=>{ if(window.confirm("Syllabus aur ticks hata du?")) setS(null) }}>Reset</button>}
      </div>
      {s && (
        <>
          <div className="syl-top" data-testid="syl-progress"><b>{p.pct}%</b><div className="cl-bar"><i style={{ width: p.pct + "%", background: "var(--v)" }} /></div><span>{p.done}/{p.total}</span></div>
          <p className="coach-note" data-testid="syl-pace">{paceText(s, dl)}</p>
          {s.units.map((u, i)=>{
            const done = u.topics.filter(t=>t.done).length, isOpen = open[u.id] ?? (done < u.topics.length && Object.keys(open).length === 0 && i === 0)
            return (
              <div className="syl-unit" key={u.id}>
                <button type="button" className="syl-head" onClick={()=>setOpen(o=>({ ...o, [u.id]: !isOpen }))} aria-expanded={isOpen}><span>{isOpen ? "▾" : "▸"} {u.name}</span><small>{done}/{u.topics.length}</small></button>
                {isOpen && u.topics.map((t, j)=>(<label className="syl-topic" key={j}><input type="checkbox" checked={t.done} onChange={()=>setS(toggleTopic(s, i, j))} data-testid="syl-check" /> <span style={t.done ? { textDecoration: "line-through", opacity: .6 } : null}>{t.t}</span></label>))}
              </div>
            )
          })}
          <p className="coach-note">Syllabus AI ne banaya hai. Apni official syllabus copy se ek baar match kar lo.</p>
        </>
      )}
    </div>
  )
}
