import { useCallback, useEffect, useState } from "react"
import { api, toast, Spin, useLocalState, weakStats, printDoc, esc } from "./lib.jsx"
import { normCode } from "./circlelib.js"
import { streakOf } from "./core.js"
import { buildReport, heat, heatLabel, classSummary } from "./v60lib.js"

function readLS(k, d){ try{ return JSON.parse(localStorage.getItem(k) || "null") ?? d }catch(e){ return d } }

export default function ClassroomTab(){
  const [name, setName] = useLocalState("ml_duel_name", "")
  const [mine, setMine] = useState(null), [open, setOpen] = useState(null), [ov, setOv] = useState(null)
  const [cname, setCname] = useState(""), [code, setCode] = useState(""), [busy, setBusy] = useState(false), [agree, setAgree] = useState(false)
  const loadMine = useCallback(()=>api.get("/class/mine", { silent: true }).then(r=>{ const l = Array.isArray(r.data) ? r.data : []; setMine(l); return l }).catch(()=>{ setMine([]); return [] }), [])
  useEffect(()=>{ loadMine().then(l=>{ if(l.length) setOpen(l[0].code) }) }, [])
  const cur = (mine || []).find(m=>m.code === open)
  useEffect(()=>{
    setOv(null); if(!cur) return
    if(cur.role === "teacher") api.get(`/class/${cur.code}/overview`, { silent: true }).then(r=>setOv(Array.isArray(r.data?.topics) && Array.isArray(r.data?.students) ? r.data : null)).catch(()=>{})
    else { const a = readLS("ml_activity", []); api.post(`/class/${cur.code}/report`, buildReport(weakStats(), a, streakOf(a)), { silent: true }).catch(()=>{}) }
  }, [open, mine])
  const create = async ()=>{
    if(cname.trim().length < 2) return toast("Class ka naam likho")
    setBusy(true)
    try{ const { data } = await api.post("/class/create", { name: cname.trim(), display: name.trim() }); setCname(""); await loadMine(); setOpen(data.code); toast(`Class ban gayi! Code: ${data.code}`, "success") }
    catch(e){ toast(e?.response?.data?.detail || "Class nahi bani") }
    setBusy(false)
  }
  const join = async ()=>{
    const c = normCode(code); if(c.length !== 6) return toast("6 akshar ka code daalo")
    if(!agree) return toast("Pehle neeche wala checkbox tick karo")
    setBusy(true)
    try{ await api.post("/class/join", { code: c, display: name.trim() }); setCode(""); await loadMine(); setOpen(c); toast("Class join ho gayi 🎉", "success") }
    catch(e){ toast(e?.response?.data?.detail || "Join nahi ho payi") }
    setBusy(false)
  }
  const leave = async c=>{
    const m = (mine || []).find(x=>x.code === c)
    if(!window.confirm(m?.role === "teacher" ? "Class delete ho jayegi (sab students ke liye). Pakka?" : "Class chhod du?")) return
    try{ await api.post(`/class/${c}/leave`, {}); setOpen(null); setOv(null); await loadMine() }catch(e){ toast("Nahi ho paya") }
  }
  const invite = async c=>{
    const text = `Join my class on MindLearn AI! Code: ${c}  (MindLearn AI → Classroom → Join)  https://mindlearn-ai.vercel.app`
    try{ if(navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)){ await navigator.share({ text }); return } }catch(e){ if(e?.name === "AbortError") return }
    try{ await navigator.clipboard.writeText(text); toast("Invite copy ho gaya", "success") }catch(e){ window.prompt("Copy this:", text) }
  }
  const pdf = ()=>printDoc("Class report: " + ov.name, `<h2>${esc(ov.name)}</h2><p>${ov.n} students</p><h3>Topics (weakest first)</h3><table border="1" cellpadding="6" style="border-collapse:collapse"><tr><th>Topic</th><th>Accuracy</th><th>Weak students</th></tr>${ov.topics.map(t=>`<tr><td>${esc(t.topic)}</td><td>${t.acc}%</td><td>${t.weak_students}/${t.students}</td></tr>`).join("")}</table><h3>Students</h3><table border="1" cellpadding="6" style="border-collapse:collapse"><tr><th>Name</th><th>Accuracy</th><th>Actions (7d)</th><th>Streak</th></tr>${ov.students.map(s=>`<tr><td>${esc(s.display)}</td><td>${s.acc == null ? "-" : s.acc + "%"}</td><td>${s.actions7}</td><td>${s.streak}</td></tr>`).join("")}</table>`)
  return (
    <div className="card tb" data-testid="classroom">
      <h3>🏫 Classroom</h3>
      <p>Teacher class code banate hain, students join karte hain, aur teacher ko dikhta hai ki class kin topics me weak hai.</p>
      <label>Tumhara naam<input value={name} onChange={e=>setName(e.target.value)} maxLength={24} placeholder="Ritik" /></label>
      {mine === null && <Spin />}
      {mine && mine.length > 0 && <div className="room-opts">{mine.map(m=><button type="button" key={m.code} className={"chip" + (open === m.code ? " on" : "")} onClick={()=>setOpen(m.code)}>{m.role === "teacher" ? "👩‍🏫 " : "🎒 "}{m.name}</button>)}</div>}
      {cur && (
        <div className="circle-board" data-testid="class-view">
          <div className="coach-plan-head"><h4 style={{ margin: 0 }}>{cur.name}</h4><span>Code <b>{cur.code}</b> · {cur.members} students</span></div>
          {cur.role === "teacher" ? (ov ? (
            <>
              <p className="coach-note" data-testid="class-summary">{classSummary(ov)}</p>
              <h4>Topic heatmap</h4>
              {ov.topics.length ? ov.topics.map(t=>(
                <div className="cl-row" key={t.topic} data-testid="cl-topic"><span className="cl-name">{t.topic}</span>
                  <div className="cl-bar"><i style={{ width: Math.max(4, t.acc) + "%", background: heat(t.acc) }} /></div>
                  <b style={{ color: heat(t.acc) }}>{t.acc}%</b><small>{t.weak_students}/{t.students} weak · {heatLabel(t.acc)}</small></div>
              )) : <p className="coach-note">Students jab quiz denge tab yahan data aayega.</p>}
              <h4>Students</h4>
              {ov.students.map((s, i)=><div className="circle-row" key={i}><b>{s.display}</b><span>{s.acc == null ? "—" : s.acc + "%"}</span><span>{s.actions7} actions</span><span>🔥{s.streak}</span></div>)}
              <div className="duel-actions"><button type="button" className="btn btn-sm" onClick={()=>invite(cur.code)}>📨 Invite students</button><button type="button" className="btn btn-sm" onClick={pdf}>🖨 Print / PDF</button></div>
            </>
          ) : <Spin />) : (
            <p className="coach-note" data-testid="student-note">Tumhari class me teacher ko sirf ye dikhta hai: tumhara naam, topic-wise sahi/galat ka hisaab, pichhle 7 din ki activity ka count aur streak. Email, chat ya jawab nahi dikhte. Ye data tab update hota hai jab tum Classroom kholte ho.</p>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={()=>leave(cur.code)}>{cur.role === "teacher" ? "Class delete karo" : "Class chhodo"}</button>
        </div>
      )}
      <div className="duel-actions" style={{ marginTop: 14, alignItems: "end", flexWrap: "wrap" }}>
        <label style={{ flex: 1, minWidth: 160 }}>Teacher: nayi class<input value={cname} onChange={e=>setCname(e.target.value)} maxLength={24} placeholder="Class 11 Physics" /></label>
        <button type="button" className="btn btn-p" onClick={create} disabled={busy}>Class banao</button>
      </div>
      <div className="duel-actions" style={{ alignItems: "end", flexWrap: "wrap" }}>
        <label style={{ flex: 1, minWidth: 160 }}>Student: class code<input value={code} onChange={e=>setCode(normCode(e.target.value))} maxLength={6} placeholder="ABC234" data-testid="class-code" /></label>
        <button type="button" className="btn btn-p" onClick={join} disabled={busy}>Join</button>
      </div>
      <label className="dbt-check"><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)} data-testid="class-agree" /> Main samajhta hu ki teacher ko mera naam, topic-wise accuracy, weekly activity aur streak dikhega.</label>
    </div>
  )
}
