import { useEffect, useState } from "react"
import { api, toast, Spin, useLocalState, weakStats } from "./lib.jsx"
import { streakOf } from "./core.js"
import { parentSnapshot } from "./v61lib.js"

const BASE = "https://mindlearn-ai.vercel.app/#/parent/"
function readLS(k, d){ try{ return JSON.parse(localStorage.getItem(k) || "null") ?? d }catch(e){ return d } }
export function mySnapshot(name){ const a = readLS("ml_activity", []); return parentSnapshot({ name, weak: weakStats(), activity: a, scores: readLS("ml_scores", []), streak: streakOf(a) }) }

export default function ParentLinkTab(){
  const [token, setToken] = useLocalState("ml_parent_token", "")
  const [name, setName] = useLocalState("ml_duel_name", "")
  const [busy, setBusy] = useState(false)
  const push = async ()=>{ setBusy(true); try{ const { data } = await api.post("/parent/link", { snapshot: mySnapshot(name.trim() || "Student") }); setToken(data.token); return data.token }catch(e){ toast(e?.response?.data?.detail || "Couldn't create the link"); return "" }finally{ setBusy(false) } }
  useEffect(()=>{ if(token) api.post("/parent/link", { snapshot: mySnapshot(name.trim() || "Student") }, { silent: true }).catch(()=>{}) }, [])
  const stop = async ()=>{ if(!window.confirm("Stop sharing? The old link will stop working.")) return; try{ await api.delete("/parent/link"); setToken(""); toast("Sharing stopped") }catch(e){ toast("That didn't work") } }
  const url = token ? BASE + token : ""
  const share = async ()=>{
    const text = `My study progress this week: ${url}`
    try{ if(navigator.share){ await navigator.share({ text }); return } }catch(e){ if(e?.name === "AbortError") return }
    try{ await navigator.clipboard.writeText(text); toast("Link copied. Send it on WhatsApp.", "success") }catch(e){ window.prompt("Copy this:", text) }
  }
  return (
    <div className="card tb" data-testid="parentlink">
      <h3>👨‍👩‍👧 Parent Link</h3>
      <p>Create a private link. Family or a mentor can see this week's progress without logging in. You can turn it off any time.</p>
      <label>Name to show<input value={name} onChange={e=>setName(e.target.value)} maxLength={24} placeholder="Ritik" /></label>
      <p className="coach-note">The link shows only your name, this week's actions and quizzes, average score, streak, daily activity and up to 5 weak topics. It does not show your email, chats, PDFs or answers.</p>
      {!token ? <button type="button" className="btn btn-p" onClick={push} disabled={busy}>{busy ? <Spin /> : "Create link"}</button> : (
        <>
          <input readOnly value={url} onFocus={e=>e.target.select()} data-testid="pl-url" />
          <div className="duel-actions"><button type="button" className="btn btn-p" onClick={share}>📤 Share</button><button type="button" className="btn" onClick={push} disabled={busy}>🔄 Update now</button><button type="button" className="btn btn-ghost" onClick={stop}>Stop sharing</button></div>
          <p className="coach-note">It updates when you open this page or tap "Update now".</p>
        </>
      )}
    </div>
  )
}
