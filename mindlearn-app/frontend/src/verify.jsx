import { useEffect, useState } from "react"
import { api, toast } from "./lib.jsx"

export function verifyId(){ const m = /^#\/verify\/([\w-]{16,80})$/.exec(location.hash); return m ? m[1] : null }

/* page opened from the email link */
export default function VerifyPage({ id }){
  const [st, setSt] = useState("work"), [msg, setMsg] = useState("")
  useEffect(()=>{
    api.post("/verify/confirm", { token: id }, { silent: true }).then(()=>setSt("ok")).catch(e=>{ setMsg(e?.response?.data?.detail || "Couldn't check this link. Please try again in a bit."); setSt("err") })
  }, [id])
  return (
    <main className="static-page share-page" style={{ maxWidth: 560, margin: "0 auto", padding: "110px 18px 60px" }} data-testid="verify-page">
      <div className="card" role="status">
        {st === "work" && <p>Verifying your email…</p>}
        {st === "ok" && <><h2 style={{ marginTop: 0 }}>✅ Email verified</h2><p>You can now create a Classroom too. Thanks!</p></>}
        {st === "err" && <><h2 style={{ marginTop: 0 }}>This link isn't working</h2><p>{msg}</p></>}
        <a className="btn btn-p" href="/#/" onClick={()=>{ location.hash = "" }}>Open MindLearn</a>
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
    try{ const { data } = await api.post("/verify/send", {}, { silent: true }); setSent(true); toast(data.sent ? "Verification email sent. Check your inbox and spam folder." : "Email sending is paused right now. Please try later.", data.sent ? "success" : undefined) }
    catch(e){ toast(e?.response?.data?.detail || "Couldn't send it. Please try again in a bit.") }
    setBusy(false)
  }
  return (
    <div className="att-nudge" data-testid="verify-banner" role="status">
      📧 Verify your email. Click the link we emailed you (check spam too). {sent ? "Sent ✓" : <button type="button" className="btn btn-sm" onClick={resend} disabled={busy} style={{ marginLeft: 8 }}>Send again</button>}
    </div>
  )
}
