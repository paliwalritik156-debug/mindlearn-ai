import { useEffect, useState } from "react"
import { askText, parseJSONLoose, toast, Spin, getOutLang, useLocalState } from "./lib.jsx"
import { factPrompt, parseFacts, nextDeck } from "./v61lib.js"

const ICON = { formula: "➗", definition: "📖", date: "📅", fact: "💡" }
export default function FactFlashTab(){
  const [cards, setCards] = useLocalState("ml_facts", [])
  const [focus, setFocus] = useState(""), [busy, setBusy] = useState(false)
  const [queue, setQueue] = useState([]), [flip, setFlip] = useState(false), [knownN, setKnownN] = useState(0)
  const start = c=>{ setQueue([...c].sort(()=>Math.random() - .5)); setFlip(false); setKnownN(0) }
  useEffect(()=>{ if(cards.length && !queue.length && !knownN) start(cards) }, [])
  const make = async ()=>{
    setBusy(true)
    try{ const c = parseFacts(parseJSONLoose(await askText(factPrompt(focus.trim(), getOutLang() !== "en")))); if(c.length < 3) throw new Error("x"); setCards(c); start(c) }
    catch(e){ toast("Cards nahi bane. PDF upload hai? Dobara try karo.") }
    setBusy(false)
  }
  const answer = known=>{ setKnownN(n=>n + (known ? 1 : 0)); setQueue(q=>nextDeck(q, known)); setFlip(false) }
  const cur = queue[0]
  useEffect(()=>{
    const k = e=>{ if(!cur || /INPUT|TEXTAREA/.test(e.target.tagName)) return; if(e.key === " "){ e.preventDefault(); setFlip(f=>!f) } else if(e.key === "ArrowRight") answer(true); else if(e.key === "ArrowLeft") answer(false) }
    window.addEventListener("keydown", k); return ()=>window.removeEventListener("keydown", k)
  }, [cur])
  return (
    <div className="card tb" data-testid="factflash">
      <h3>📌 Formula & Fact Flash</h3>
      <p>PDF se sirf formulas, definitions aur dates. Card palto, yaad ho gaya to ✓, nahi to ✗. ✗ wale dobara aayenge.</p>
      <label>Focus (optional)<input value={focus} onChange={e=>setFocus(e.target.value)} maxLength={80} placeholder="e.g. Chapter 5" /></label>
      <div className="duel-actions"><button type="button" className="btn btn-p" onClick={make} disabled={busy}>{busy ? <Spin /> : cards.length ? "Naye cards" : "Cards banao"}</button>{cards.length > 0 && <button type="button" className="btn" onClick={()=>start(cards)}>🔀 Dobara shuru</button>}</div>
      {cur && (
        <>
          <p className="coach-note" data-testid="ff-count">Baaki: {queue.length} · Yaad: {knownN}</p>
          <button type="button" className={"ff-card" + (flip ? " back" : "")} onClick={()=>setFlip(f=>!f)} data-testid="ff-card" aria-label="Flip card">
            <small>{ICON[cur.kind]} {cur.kind}</small><b>{flip ? cur.back : cur.front}</b><i>{flip ? "Jawab" : "Tap karke dekho"}</i>
          </button>
          {flip && <div className="duel-actions"><button type="button" className="btn" onClick={()=>answer(false)} data-testid="ff-again">✗ Dobara</button><button type="button" className="btn btn-p" onClick={()=>answer(true)} data-testid="ff-known">✓ Yaad hai</button></div>}
          <small>Keyboard: Space = palto, ← dobara, → yaad.</small>
        </>
      )}
      {cards.length > 0 && !cur && <p className="coach-note" data-testid="ff-done">🎉 Sab {cards.length} cards yaad! "Dobara shuru" se phir try karo.</p>}
      {cards.length > 0 && <p className="coach-note">Cards AI ne PDF se nikale hain. Formula book se ek baar check kar lo.</p>}
    </div>
  )
}
