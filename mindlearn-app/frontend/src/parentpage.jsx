import { useEffect, useState } from "react"
import { api } from "./lib.jsx"

export function parentId(){ const m = /^#\/parent\/([\w-]{8,32})$/.exec(location.hash); return m ? m[1] : null }
export default function ParentPage({ id }){
  const [d, setD] = useState(null), [err, setErr] = useState("")
  useEffect(()=>{ window.scrollTo(0, 0); api.get("/parent/" + id, { silent: true }).then(r=>setD(r.data)).catch(()=>setErr("Ye link ab active nahi hai. Bachche se naya link maango.")) }, [id])
  const wrap = ch=><main className="static-page share-page" style={{ maxWidth: 640, margin: "0 auto", padding: "96px 18px 60px" }} data-testid="parent-page">{ch}</main>
  if(err) return wrap(<div className="card" role="alert">{err}</div>)
  if(!d) return wrap(<div className="card">Loading…</div>)
  const s = d.snapshot, max = Math.max(1, ...s.days), names = ["", "", "", "", "", "", ""]
  return wrap(
    <div className="card">
      <p className="pyq-note small" style={{ margin: 0 }}>MindLearn AI · weekly progress</p>
      <h1 style={{ fontFamily: "var(--font-display)", margin: "4px 0 12px" }}>{s.name} ki is hafte ki padhai</h1>
      <div className="rep-grid"><div><b>{s.actions}</b><span>study actions</span></div><div><b>{s.quizzes}</b><span>quizzes</span></div><div><b>{s.avg == null ? "—" : s.avg + "%"}</b><span>avg score</span></div><div><b>{s.streak}</b><span>day streak</span></div></div>
      <h4 className="rep-h">Roz ki activity (pichhle 7 din)</h4>
      <div className="rep-bars" role="img" aria-label="Daily activity">{s.days.map((n, i)=>(<div key={i}><i style={{ height: Math.max(4, n / max * 100) + "%" }} title={n + " actions"} /><span>{names[i] || (i === 6 ? "Aaj" : "")}</span></div>))}</div>
      <h4 className="rep-h">Inpe thoda dhyan chahiye</h4>
      {s.weak.length ? s.weak.map(w=><div className="rep-row" key={w.topic}><span>{w.topic}</span><b>{w.acc}%</b></div>) : <p className="profile-email">Abhi koi bada weak topic nahi dikh raha.</p>}
      <p className="coach-note" style={{ marginTop: 14 }}>Ye numbers bachche ke app se aate hain, andaza hain. Last update: {new Date(d.updated * 1000).toLocaleString()}.</p>
    </div>
  )
}
