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
  const push = async ()=>{ setBusy(true); try{ const { data } = await api.post("/parent/link", { snapshot: mySnapshot(name.trim() || "Student") }); setToken(data.token); return data.token }catch(e){ toast(e?.response?.data?.detail || "Link nahi ban paya"); return "" }finally{ setBusy(false) } }
  useEffect(()=>{ if(token) api.post("/parent/link", { snapshot: mySnapshot(name.trim() || "Student") }, { silent: true }).catch(()=>{}) }, [])
  const stop = async ()=>{ if(!window.confirm("Link band kar du? Purana link kaam nahi karega.")) return; try{ await api.delete("/parent/link"); setToken(""); toast("Sharing band") }catch(e){ toast("Nahi ho paya") } }
  const url = token ? BASE + token : ""
  const share = async ()=>{
    const text = `Meri is hafte ki padhai ka progress: ${url}`
    try{ if(navigator.share){ await navigator.share({ text }); return } }catch(e){ if(e?.name === "AbortError") return }
    try{ await navigator.clipboard.writeText(text); toast("Link copy ho gaya, WhatsApp pe bhejo", "success") }catch(e){ window.prompt("Copy this:", text) }
  }
  return (
    <div className="card tb" data-testid="parentlink">
      <h3>👨‍👩‍👧 Parent Link</h3>
      <p>Ek private link banao. Ghar wale ya mentor bina login ke is hafte ka progress dekh sakte hain. Jab chaho band kar do.</p>
      <label>Naam jo dikhega<input value={name} onChange={e=>setName(e.target.value)} maxLength={24} placeholder="Ritik" /></label>
      <p className="coach-note">Link par sirf ye dikhta hai: naam, is hafte ke actions/quizzes, average score, streak, roz ka activity aur 5 tak weak topics. Email, chat, PDF ya jawab nahi.</p>
      {!token ? <button type="button" className="btn btn-p" onClick={push} disabled={busy}>{busy ? <Spin /> : "Link banao"}</button> : (
        <>
          <input readOnly value={url} onFocus={e=>e.target.select()} data-testid="pl-url" />
          <div className="duel-actions"><button type="button" className="btn btn-p" onClick={share}>📤 Bhejo</button><button type="button" className="btn" onClick={push} disabled={busy}>🔄 Abhi update</button><button type="button" className="btn btn-ghost" onClick={stop}>Sharing band</button></div>
          <p className="coach-note">Update tab hota hai jab tum ye page kholte ho ya "Abhi update" dabate ho.</p>
        </>
      )}
    </div>
  )
}
