import { useRef, useState } from "react"
import { api, toast, Spin, getOutLang, LANGS } from "./lib.jsx"
import { fitSize } from "./v47lib.js"
import { gradeMarks, gradeNote } from "./v59lib.js"

function downscale(file, max = 1600){
  return new Promise((res, rej)=>{
    const url = URL.createObjectURL(file), img = new Image()
    img.onload = ()=>{ const { w, h } = fitSize(img.naturalWidth, img.naturalHeight, max); const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(img, 0, 0, w, h); URL.revokeObjectURL(url); res(c.toDataURL("image/jpeg", 0.85)) }
    img.onerror = ()=>{ URL.revokeObjectURL(url); rej(new Error("bad")) }
    img.src = url
  })
}
export default function HandCheckTab(){
  const [img, setImg] = useState(""), [q, setQ] = useState(""), [marks, setMarks] = useState(5), [out, setOut] = useState(""), [busy, setBusy] = useState(false)
  const ref = useRef()
  const pick = async f=>{ if(!f) return; if(!/^image\//.test(f.type)) return toast("Sirf photo (JPG/PNG) chuno"); try{ setImg(await downscale(f)); setOut("") }catch(e){ toast("Photo khul nahi payi.") } }
  const go = async ()=>{
    setBusy(true); setOut("")
    try{
      const { data } = await api.post("/doubt/photo", { image: img, note: gradeNote(q.trim(), marks), language: LANGS[getOutLang()]?.prompt || "English", mode: "grade" })
      setOut(data.answer)
    }catch(e){ toast(e?.response?.data?.detail || "Check nahi ho paya. Dobara try karo.") }
    setBusy(false)
  }
  return (
    <div className="card tb" data-testid="handcheck">
      <h3>✍️ Handwriting Check</h3>
      <p>Copy me likhe apne jawab ki photo daalo. AI marks dega aur batayega kahan number kat sakte hain.</p>
      <label>Sawal (optional, par daaloge to marking behtar hogi)<input value={q} onChange={e=>setQ(e.target.value)} maxLength={300} placeholder="e.g. Explain Newton's second law" /></label>
      <div className="room-opts">Marks: {gradeMarks.map(m=><button type="button" key={m} className={"chip" + (marks === m ? " on" : "")} onClick={()=>setMarks(m)}>{m}</button>)}</div>
      <input ref={ref} type="file" accept="image/*" capture="environment" hidden onChange={e=>{ pick(e.target.files[0]); e.target.value = "" }} />
      <div className="duel-actions"><button type="button" className="btn" onClick={()=>ref.current?.click()}>{img ? "Change photo" : "📷 Jawab ki photo"}</button></div>
      {img && <img src={img} alt="Your answer" className="pd-img" />}
      {img && <button type="button" className="btn btn-p" onClick={go} disabled={busy}>{busy ? <Spin /> : "Check my answer"}</button>}
      {out && <div className="pd-ans" data-testid="hc-out">{out.split("\n").map((l, i)=><p key={i}>{l}</p>)}</div>}
      {out && <p className="coach-note">AI ka andaza hai, asli examiner alag marks de sakta hai. Handwriting saaf aur photo roshan ho to behtar padhta hai. Photo save nahi hoti.</p>}
    </div>
  )
}
