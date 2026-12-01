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
    catch(e){ toast("Couldn't create the cards. Make sure a PDF is uploaded, then try again.") }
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
      <p>Just the formulas, definitions and dates from your PDF. Flip a card, then mark ✓ if you remembered it or ✗ if not. Cards marked ✗ come back again.</p>
      <label>Focus (optional)<input value={focus} onChange={e=>setFocus(e.target.value)} maxLength={80} placeholder="e.g. Chapter 5" /></label>
      <div className="duel-actions"><button type="button" className="btn btn-p" onClick={make} disabled={busy}>{busy ? <Spin /> : cards.length ? "New cards" : "Make cards"}</button>{cards.length > 0 && <button type="button" className="btn" onClick={()=>start(cards)}>🔀 Restart</button>}</div>
      {cur && (
        <>
          <p className="coach-note" data-testid="ff-count">Left: {queue.length} · Remembered: {knownN}</p>
          <button type="button" className={"ff-card" + (flip ? " back" : "")} onClick={()=>setFlip(f=>!f)} data-testid="ff-card" aria-label="Flip card">
            <small>{ICON[cur.kind]} {cur.kind}</small><b>{flip ? cur.back : cur.front}</b><i>{flip ? "Answer" : "Tap to flip"}</i>
          </button>
          {flip && <div className="duel-actions"><button type="button" className="btn" onClick={()=>answer(false)} data-testid="ff-again">✗ Again</button><button type="button" className="btn btn-p" onClick={()=>answer(true)} data-testid="ff-known">✓ Got it</button></div>}
          <small>Keyboard: Space flips, ← again, → got it.</small>
        </>
      )}
      {cards.length > 0 && !cur && <p className="coach-note" data-testid="ff-done">You remembered all {cards.length} cards. Tap "Restart" to go through them again.</p>}
      {cards.length > 0 && <p className="coach-note">The AI pulled these cards from your PDF. Check them once against your formula book.</p>}
    </div>
  )
}
