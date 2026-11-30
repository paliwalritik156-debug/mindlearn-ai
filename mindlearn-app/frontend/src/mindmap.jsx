import { useMemo, useState } from "react"
import { askText, parseJSONLoose, toast, Spin, getOutLang, useLocalState } from "./lib.jsx"
import { mindMapPrompt, parseMindMap, layoutMap, nodeCards } from "./v59lib.js"
import { addToSrs } from "./v46lib.js"

const COLORS = ["#ff7a1a", "#2dd4bf", "#a78bfa", "#f472b6", "#60a5fa", "#facc15", "#34d399"]
export default function MindMapTab(){
  const [focus, setFocus] = useState("")
  const [map, setMap] = useLocalState("ml_mindmap", null)
  const [busy, setBusy] = useState(false)
  const [sel, setSel] = useState(null)
  const W = 900, H = 640
  const lay = useMemo(()=>map ? layoutMap(map, W, H) : null, [map])
  const make = async ()=>{
    setBusy(true); setSel(null)
    try{
      const m = parseMindMap(parseJSONLoose(await askText(mindMapPrompt(focus.trim(), getOutLang() !== "en"))))
      if(!m) throw new Error("bad"); setMap(m)
    }catch(e){ toast("Mind map nahi ban paya. PDF upload hai? Dobara try karo.") }
    setBusy(false)
  }
  const toSrs = ()=>{
    try{
      const r = addToSrs(nodeCards(map), JSON.parse(localStorage.getItem("ml_srs") || "[]"))
      localStorage.setItem("ml_srs", JSON.stringify(r.list)); window.dispatchEvent(new CustomEvent("ml-ls", { detail: "ml_srs" }))
      toast(r.added ? `${r.added} cards Spaced Repetition me gaye 🔁` : "Ye cards pehle se hain")
    }catch(e){ toast("Cards add nahi hue.") }
  }
  const byId = lay ? Object.fromEntries(lay.nodes.map(n=>[n.id, n])) : {}
  return (
    <div className="card tb" data-testid="mindmap">
      <h3>🧠 Mind Map</h3>
      <p>Apne PDF ka poora chapter ek map me. Kisi bubble pe click karo to uska matlab dikhega.</p>
      <label>Focus (optional)<input value={focus} onChange={e=>setFocus(e.target.value)} maxLength={80} placeholder="e.g. Chapter 4, photosynthesis" /></label>
      <div className="duel-actions">
        <button type="button" className="btn btn-p" onClick={make} disabled={busy}>{busy ? <Spin /> : map ? "Naya map" : "Make mind map"}</button>
        {map && <button type="button" className="btn" onClick={toSrs}>🔁 Notes ko flashcards banao</button>}
      </div>
      {lay && (
        <div className="mm-wrap">
          <svg viewBox={`0 0 ${W} ${H}`} className="mm-svg" role="img" aria-label={"Mind map of " + map.title}>
            {lay.edges.map((e, i)=>{ const a = byId[e.from], b = byId[e.to]; return <path key={i} d={`M${a.x} ${a.y}C${(a.x + b.x) / 2} ${a.y} ${(a.x + b.x) / 2} ${b.y} ${b.x} ${b.y}`} stroke={COLORS[e.b % 7]} strokeWidth={e.from === "root" ? 3 : 1.6} fill="none" opacity=".7" /> })}
            {lay.nodes.map(n=>{
              const w = n.lvl === 0 ? 150 : n.lvl === 1 ? 128 : 124, h = n.lvl === 0 ? 50 : n.lvl === 1 ? 38 : 32
              const col = n.lvl === 0 ? "var(--v)" : COLORS[n.b % 7]
              return (
                <g key={n.id} className={"mm-node" + (sel === n.id ? " sel" : "")} transform={`translate(${n.x} ${n.y})`} onClick={()=>setSel(n.id)} tabIndex={0} onKeyDown={e=>{ if(e.key === "Enter") setSel(n.id) }}>
                  <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={h / 2} fill={n.lvl === 2 ? "transparent" : col} stroke={col} strokeWidth="2" />
                  <text textAnchor="middle" dy=".35em" className="mm-t" fill={n.lvl === 2 ? "currentColor" : "#fff"} fontSize={n.lvl === 0 ? 15 : 12}>{n.label.length > 20 ? n.label.slice(0, 19) + "…" : n.label}</text>
                  <title>{n.label}</title>
                </g>
              )
            })}
          </svg>
        </div>
      )}
      {sel && byId[sel] && <div className="mm-detail" data-testid="mm-detail"><b>{byId[sel].label}</b><p>{byId[sel].note || (byId[sel].lvl === 0 ? "Poore chapter ka central idea." : "Is branch ke andar ke points dekhne ke liye bubbles pe click karo.")}</p></div>}
      {map && <p className="coach-note">Map AI ne tumhare PDF se banaya hai. Book se check karna.</p>}
    </div>
  )
}
