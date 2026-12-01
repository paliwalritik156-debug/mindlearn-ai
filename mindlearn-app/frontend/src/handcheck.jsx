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
  const pick = async f=>{ if(!f) return; if(!/^image\//.test(f.type)) return toast("Choose a photo (JPG or PNG)"); try{ setImg(await downscale(f)); setOut("") }catch(e){ toast("Couldn't open that photo.") } }
  const go = async ()=>{
    setBusy(true); setOut("")
    try{
      const { data } = await api.post("/doubt/photo", { image: img, note: gradeNote(q.trim(), marks), language: LANGS[getOutLang()]?.prompt || "English", mode: "grade" })
      setOut(data.answer)
    }catch(e){ toast(e?.response?.data?.detail || "Couldn't check your answer. Please try again.") }
    setBusy(false)
  }
  return (
    <div className="card tb" data-testid="handcheck">
      <h3>✍️ Handwriting Check</h3>
      <p>Upload a photo of an answer you wrote in your notebook. The AI gives marks and shows where you could lose them.</p>
      <label>Question (optional, but marking is better with it)<input value={q} onChange={e=>setQ(e.target.value)} maxLength={300} placeholder="e.g. Explain Newton's second law" /></label>
      <div className="room-opts">Marks: {gradeMarks.map(m=><button type="button" key={m} className={"chip" + (marks === m ? " on" : "")} onClick={()=>setMarks(m)}>{m}</button>)}</div>
      <input ref={ref} type="file" accept="image/*" capture="environment" hidden onChange={e=>{ pick(e.target.files[0]); e.target.value = "" }} />
      <div className="duel-actions"><button type="button" className="btn" onClick={()=>ref.current?.click()}>{img ? "Change photo" : "📷 Photo of your answer"}</button></div>
      {img && <img src={img} alt="Your answer" className="pd-img" />}
      {img && <button type="button" className="btn btn-p" onClick={go} disabled={busy}>{busy ? <Spin /> : "Check my answer"}</button>}
      {out && <div className="pd-ans" data-testid="hc-out">{out.split("\n").map((l, i)=><p key={i}>{l}</p>)}</div>}
      {out && <p className="coach-note">This is an AI estimate, and a real examiner may give different marks. Clear handwriting and a bright photo read better. The photo is not saved.</p>}
    </div>
  )
}
