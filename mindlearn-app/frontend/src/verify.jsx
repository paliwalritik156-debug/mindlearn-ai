import { useEffect, useState } from "react"
import { api, toast } from "./lib.jsx"

export function verifyId(){ const m = /^#\/verify\/([\w-]{16,80})$/.exec(location.hash); return m ? m[1] : null }

/* page opened from the email link */
export default function VerifyPage({ id }){
  const [st, setSt] = useState("work"), [msg, setMsg] = useState("")
  useEffect(()=>{
    api.post("/verify/confirm", { token: id }, { silent: true }).then(()=>setSt("ok")).catch(e=>{ setMsg(e?.response?.data?.detail || "Link check nahi ho paya. Thodi der baad try karo."); setSt("err") })
  }, [id])
  return (
    <main className="static-page share-page" style={{ maxWidth: 560, margin: "0 auto", padding: "110px 18px 60px" }} data-testid="verify-page">
      <div className="card" role="status">
        {st === "work" && <p>Email verify ho raha hai…</p>}
        {st === "ok" && <><h2 style={{ marginTop: 0 }}>✅ Email verify ho gaya</h2><p>Ab tum Classroom bhi bana sakte ho. Shukriya!</p></>}
        {st === "err" && <><h2 style={{ marginTop: 0 }}>Link kaam nahi kar raha</h2><p>{msg}</p></>}
        <a className="btn btn-p" href="/#/" onClick={()=>{ location.hash = "" }}>MindLearn kholo</a>
      </div>
    </main>
  )
}

/* banner on the dashboard for accounts that still need to confirm their email */
export function VerifyBanner(){
  const [s, setS] = useState(null), [busy, setBusy] = useState(false), [sent, setSent] = useState(false)
  useEffect(()=>{ api.get("/verify/status", { silent: true }).then(r=>setS(r.data)).catch(()=>{}) }, [])
  if(!s || s.verified !== false) return null
  const resend = async ()=>{
    setBusy(true)
    try{ const { data } = await api.post("/verify/send", {}, { silent: true }); setSent(true); toast(data.sent ? "Verification email bhej diya. Inbox/spam dekho." : "Abhi email bhejna band hai. Baad me try karo.", data.sent ? "success" : undefined) }
    catch(e){ toast(e?.response?.data?.detail || "Nahi bhej paaye. Thodi der baad try karo.") }
    setBusy(false)
  }
  return (
    <div className="att-nudge" data-testid="verify-banner" role="status">
      📧 Apna email verify karo. Email me aaye link pe click karo (spam bhi dekho). {sent ? "Bhej diya ✓" : <button type="button" className="btn btn-sm" onClick={resend} disabled={busy} style={{ marginLeft: 8 }}>Dobara bhejo</button>}
    </div>
  )
}
