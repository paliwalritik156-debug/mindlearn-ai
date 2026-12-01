import { useEffect, useRef, useState } from "react"
import { api, toast, Spin, useLocalState } from "./lib.jsx"
import { dailyStreak, fmtSecs } from "./v60lib.js"
import { dayKey } from "./core.js"
import { shareCard } from "./sharecard.js"

export default function DailyTab(){
  const [name] = useLocalState("ml_duel_name", "")
  const [hist, setHist] = useLocalState("ml_daily", {})
  const [d, setD] = useState(null), [err, setErr] = useState(""), [board, setBoard] = useState(null)
  const [sel, setSel] = useState(null), [busy, setBusy] = useState(false), [t, setT] = useState(0)
  const t0 = useRef(Date.now())
  const loadBoard = ()=>api.get("/daily/board", { silent: true }).then(r=>setBoard(Array.isArray(r.data?.top) ? r.data : null)).catch(()=>{})
  useEffect(()=>{
    api.get("/daily", { silent: true }).then(r=>{ if(!Array.isArray(r.data?.options)) throw new Error("shape"); setD(r.data); t0.current = Date.now(); if(r.data.done) loadBoard() })
      .catch(e=>setErr(e?.response?.data?.detail || "Today's challenge didn't load. Please try again in a bit."))
  }, [])
  useEffect(()=>{ if(!d || d.done) return; const id = setInterval(()=>setT(Math.round((Date.now() - t0.current) / 1000)), 1000); return ()=>clearInterval(id) }, [d])
  const submit = async ()=>{
    if(sel == null) return
    setBusy(true)
    try{
      const { data } = await api.post("/daily/answer", { choice: sel, display: name.trim() })
      setD(x=>({ ...x, done: true, result: { ...data, choice: sel } }))
      setHist(h=>({ ...h, [dayKey(Date.now())]: { ok: data.correct } })); loadBoard()
    }catch(e){ toast(e?.response?.data?.detail || "Couldn't submit your answer") }
    setBusy(false)
  }
  const res = d?.result, streak = dailyStreak(hist)
  return (
    <div className="card tb" data-testid="daily">
      <h3>🔥 Daily Challenge</h3>
      <p>A new question every day, the same for everyone. The faster you answer correctly, the higher you rank. Streak: <b>{streak}</b> days</p>
      {!d && !err && <Spin />}
      {err && <p className="coach-note">{err}</p>}
      {d && (
        <div className="dc-q">
          <div className="dc-meta"><span>{d.topic}</span>{!d.done && <span data-testid="dc-timer">⏱ {fmtSecs(t)}</span>}</div>
          <h4>{d.q}</h4>
          {d.options.map((o, i)=>{
            const st = res ? (i === res.answer ? " right" : i === res.choice ? " wrong" : "") : sel === i ? " on" : ""
            return <button type="button" key={i} className={"dc-opt" + st} disabled={d.done} onClick={()=>setSel(i)} data-testid={"dc-opt-" + i}><b>{"ABCD"[i]}</b> {o}</button>
          })}
          {!d.done && <button type="button" className="btn btn-p" onClick={submit} disabled={sel == null || busy}>{busy ? <Spin /> : "Submit"}</button>}
        </div>
      )}
      {res && (
        <div className="dc-res" data-testid="dc-res">
          <b>{res.correct ? `✅ Correct! ${fmtSecs(res.secs)}${res.rank ? ` · today's rank #${res.rank}` : ""}` : "❌ Wrong. Try again tomorrow."}</b>
          <p>{res.why}</p>
          <button type="button" className="btn btn-sm" onClick={async ()=>{ const r = await shareCard({ kind: "daily", big: res.correct ? "✓" : "✗", sub: res.correct ? `Daily Challenge in ${fmtSecs(res.secs)}` : "Daily Challenge", who: `${streak}-day streak` }, "daily.png"); if(r === "downloaded") toast("Image downloaded") }}>📤 Share</button>
        </div>
      )}
      {board && (
        <div className="dc-board" data-testid="dc-board">
          <h4>Fastest today</h4>
          {board.top.length ? board.top.map((m, i)=><div key={i} className={"circle-row" + (m.me ? " me" : "")}><span>{["🥇", "🥈", "🥉"][i] || i + 1}</span><b>{m.display}</b><span>{fmtSecs(m.secs)}</span></div>) : <p className="coach-note">Nobody has answered correctly yet.</p>}
          <p className="coach-note">{board.answered} people tried it, {board.correct} got it right. Only your display name is shown (the same name you use in Study circles).</p>
        </div>
      )}
      {d && <p className="coach-note">The question is written by AI and can occasionally be wrong. Time is measured by the server clock.</p>}
    </div>
  )
}
