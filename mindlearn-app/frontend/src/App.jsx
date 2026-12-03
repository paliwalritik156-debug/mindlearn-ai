import { SITE } from "./config.js"
import { lazy, Suspense, useEffect, useRef, useState } from "react"
import { api, setAuthToken, sounds, isSoundOn, setSoundOn, useLocalState, useDark, Spin, ALL_FUNCTION_KEYS, toast, uploadPdfs, syncPull, syncPushSoon } from "./lib.jsx"

import { savePdfs, loadPdfJs } from "./pdfstore.js"
import { dueItems } from "./mistakes.js"
import { daysLeft, countdownLabel } from "./coach.js"

import AuthPage from "./authpage.jsx"
import { useUiLang, UiLangToggle, StickyCta } from "./lang.jsx"
import { useSpotlight, ScrollProgress, Words, NavLinks, UseCases, BeforeAfter, Pricing, Compare, ProfilePanel, Logo, Roadmap, ScrollBook } from "./startup.jsx"
import { NotifCenter, useApplyTheme, LiveDemo, StoryScroll, FactsStrip, GrainMesh } from "./lite.jsx"

import { ToastHost, UploadStrip, LegalModal } from "./production.jsx"
/* after a new deploy an old tab can ask for a JS chunk that no longer exists; clear caches and reload once instead of showing a dead screen */
function lazyRetry(f){
  return lazy(()=>f().then(m=>{ try{ sessionStorage.removeItem("ml_chunk_reload") }catch(e){} return m }).catch(err=>{
    try{
      if(!sessionStorage.getItem("ml_chunk_reload")){
        sessionStorage.setItem("ml_chunk_reload", "1")
        const done = ()=>location.reload()
        if(window.caches) caches.keys().then(ks=>Promise.all(ks.map(k=>caches.delete(k)))).then(done, done); else done()
        return new Promise(()=>{})
      }
    }catch(e){ /* fall through */ }
    throw err
  }))
}
const HeroScene = lazyRetry(()=>import("./HeroScene.jsx"))
const AmbientBG = lazyRetry(()=>import("./AmbientBG.jsx"))
const Dashboard = lazyRetry(()=>import("./dashboard.jsx"))
const StaticPage = lazyRetry(()=>import("./pages.jsx"))
import { usePage, useHash, resetToken, isAdminRoute, sharedId, duelId, roomId } from "./route.js"
const SharedPage = lazyRetry(()=>import("./share.jsx"))
const RoomPage = lazyRetry(()=>import("./room.jsx").then(m=>({ default: m.RoomPage })))
const ParentPage = lazyRetry(()=>import("./parentpage.jsx"))
import { parentId } from "./parentpage.jsx"
const VerifyPage = lazyRetry(()=>import("./verify.jsx"))
import { verifyId } from "./verify.jsx"
const DuelPage = lazyRetry(()=>import("./duel.jsx").then(m=>({ default: m.DuelPage })))
import { FeedbackButton } from "./v30.jsx"
const AdminPage = lazyRetry(()=>import("./v30.jsx"))
const ResetPassword = lazyRetry(()=>import("./reset.jsx"))
import { applyPerf, isLite } from "./perf.js"
import { applyHinglish } from "./hinglish.js"
import { startTelemetry, track } from "./telemetry.js"
import { startStudyTimer } from "./studytime.js"
import { startReminders } from "./reminders.js"

function extractText(data){
  if(!data) return ""
  if(typeof data === "string") return data
  return data.answer || data.reply || data.response || data.notes || data.essay || data.explanation ||
         data.result || data.text || data.content || JSON.stringify(data)
}

/* ============================= FunHeader ============================= */
function Reveal({ children, className="", index=0 }){
  const ref = useRef()
  const [shown, setShown] = useState(false)
  useEffect(()=>{
    const el = ref.current
    if(!el) return
    const obs = new IntersectionObserver((entries)=>{
      entries.forEach(e=>{ if(e.isIntersecting) setShown(true) })
    }, { threshold:0.15 })
    obs.observe(el)
    return ()=>obs.disconnect()
  },[])
  return <div ref={ref} className={`reveal ${shown?"in":""} ${className}`} style={{ transitionDelay: shown ? `${Math.min(index,6)*70}ms` : "0ms" }}>{children}</div>
}

/* ============================= Tilt card (3D hover) ============================= */
function Tilt({ children, className="", strength=10 }){
  const ref = useRef()
  function onMove(e){
    const el = ref.current
    if(!el) return
    const r = el.getBoundingClientRect()
    const px = (e.clientX - r.left)/r.width - 0.5
    const py = (e.clientY - r.top)/r.height - 0.5
    el.style.transform = `perspective(900px) rotateY(${px*strength}deg) rotateX(${-py*strength}deg) translateY(-4px)`
  }
  function onLeave(){
    const el = ref.current
    if(el) el.style.transform = ""
  }
  return (
    <div ref={ref} className={"tilt " + className} onMouseMove={onMove} onMouseLeave={onLeave}>
      {children}
    </div>
  )
}

/* ============================= Marquee strip ============================= */
function MarqueeStrip(){
  const items = ["Chat","Notes","Flashcards","Quiz","Essay Writer","Code Debugger","Mock Interview","Spaced Repetition","Concept Map","YouTube Notes","Self-Debate","Study Planner"]
  const loop = [...items, ...items]
  return (
    <div className="marquee">
      <div className="marquee-track">
        {loop.map((it,i)=>(<span key={i} className="marquee-item">{it}</span>))}
      </div>
    </div>
  )
}

/* ============================= Ripple button wrapper ============================= */
function onBtnRipple(e){
  const btn = e.currentTarget
  const rect = btn.getBoundingClientRect()
  const span = document.createElement("span")
  const size = Math.max(rect.width, rect.height)
  span.className = "ripple"
  span.style.width = span.style.height = size + "px"
  span.style.left = (e.clientX - rect.left - size/2) + "px"
  span.style.top = (e.clientY - rect.top - size/2) + "px"
  btn.appendChild(span)
  setTimeout(()=>span.remove(), 600)
}

/* ============================= Auth Modal (full screen) ============================= */
const kbd = fn => e=>{ if(e.key==="Enter" || e.key===" "){ e.preventDefault(); fn(e) } }

/* ============================= Nav ============================= */
function Nav({ dark, setDark, user, onMenu, onAuth, onProfile, landing, onOpenApp }){
  const [scrolled, setScrolled] = useState(false)
  const { t: navT } = useUiLang()
  useEffect(()=>{
    const onScroll = ()=> setScrolled(window.scrollY > 24)
    window.addEventListener("scroll", onScroll)
    return ()=>window.removeEventListener("scroll", onScroll)
  },[])
  return (
    <nav className={"nav" + (scrolled ? " scrolled" : "")}>
      <div className="nav-left">
        <button className="dash-menu-btn" onClick={onMenu}>☰</button>
        <div className="logo"><Logo size={26} id="nvg" /> MindLearn <span>AI</span></div>
      </div>
      {landing && <NavLinks t={navT} />}
      <div className="nav-right">
        <UiLangToggle />
        <button className="icon-btn" aria-label="Toggle theme" onClick={()=>setDark(d=>!d)}>{dark ? "🌙" : "☀️"}</button>
        <NotifCenter />
        {user ? (
          <>{landing && onOpenApp && <button className="btn btn-p btn-sm" onClick={onOpenApp}>Dashboard →</button>}<button className="btn btn-ghost btn-sm" onClick={onProfile}>{user.name?.split(" ")[0] || "Profile"}</button></>
        ) : (
          <button className="btn btn-p btn-sm" onClick={onAuth}>Sign In</button>
        )}
      </div>
    </nav>
  )
}

/* ============================= Hero / Landing ============================= */
/* read the first page of a PDF in the browser so the hero can turn it into particles */
async function peekPdf(file){
  if(!file || file.size > 40 * 1024 * 1024) return null
  try{
    const pdfjs = await loadPdfJs()
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
    for(let p = 1; p <= Math.min(3, doc.numPages); p++){
      const tc = await (await doc.getPage(p)).getTextContent()
      const rows = new Map()
      tc.items.forEach(it=>{ const s = (it.str || "").trim(); if(!s) return; const y = Math.round(it.transform[5] / 3); const r = rows.get(y) || []; r.push([it.transform[4], s]); rows.set(y, r) })
      const lines = [...rows.entries()].sort((x, y)=>y[0] - x[0]).map(([, r])=>r.sort((x, y)=>x[0] - y[0]).map(z=>z[1]).join(" ").replace(/\s+/g, " ").trim()).filter(l=>l.length > 2)
      if(lines.join("").length >= 40) return { name: file.name, lines: lines.slice(0, 24).map(l=>l.slice(0, 64)) }
    }
    return { name: file.name, lines: [] }
  }catch(e){ return null }
}
function timeOfDay(){
  const h = new Date().getHours()
  return h >= 5 && h < 12 ? "morning" : h < 17 ? "afternoon" : h < 21 ? "evening" : "night"
}
const HELLO = { morning: "☀️ Good morning", afternoon: "🌤 Good afternoon", evening: "🌆 Good evening", night: "🌙 Burning the midnight oil" }

function Hero({ onUpload, uploading, user, onAuth }){
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef()
  const heroRef = useRef()
  const [heading, setHeading] = useState("")
  const { t } = useUiLang()
  const fullHeading = t("h1")
  const [spot, setSpot] = useState({ x: 50, y: 50 })
  const tod = timeOfDay()
  const [coachDays, coachExam] = (()=>{ try{ const c = JSON.parse(localStorage.getItem("ml_coach") || "null"); return c?.date ? [daysLeft(c.date), c.exam || "Exam"] : [null, ""] }catch(e){ return [null, ""] } })()
  const due = (()=>{ if(!user) return 0; try{ return dueItems(JSON.parse(localStorage.getItem("ml_revenge") || "[]")).length }catch(e){ return 0 } })()

  useEffect(()=>{
    let i = 0
    const chars = "!<>-_\\/[]{}—=+*^?#"
    const id = setInterval(()=>{
      setHeading(fullHeading.slice(0,i).split("").map((c,idx)=> idx > i-3 && Math.random()>0.5 ? chars[Math.floor(Math.random()*chars.length)] : c).join(""))
      i++
      if(i > fullHeading.length){ clearInterval(id); setHeading(fullHeading) }
    }, 28)
    return ()=>clearInterval(id)
  },[fullHeading])

  // phones: tilt the hero card with the device's gyroscope (Android; iOS needs a permission we don't ask for)
  useEffect(()=>{
    const h = e=>{
      if(e.gamma == null || !heroRef.current) return
      heroRef.current.style.setProperty("--px", Math.max(-1, Math.min(1, e.gamma / 30)))
      heroRef.current.style.setProperty("--py", Math.max(-1, Math.min(1, ((e.beta || 45) - 45) / 30)))
    }
    if(!("ontouchstart" in window)) return
    window.addEventListener("deviceorientation", h); return ()=>window.removeEventListener("deviceorientation", h)
  },[])

  function onMove(e){
    const r = heroRef.current?.getBoundingClientRect()
    if(!r) return
    setSpot({ x: ((e.clientX - r.left)/r.width)*100, y: ((e.clientY - r.top)/r.height)*100 })
    // -1..1 mouse offset from hero centre, drives layered depth parallax in CSS
    r && heroRef.current.style.setProperty("--px", (((e.clientX - r.left)/r.width) - 0.5) * 2)
    r && heroRef.current.style.setProperty("--py", (((e.clientY - r.top)/r.height) - 0.5) * 2)
    // magnetic CTA buttons: pull gently towards the cursor when it is near
    if(window.matchMedia && window.matchMedia("(pointer: fine)").matches){
      heroRef.current.querySelectorAll(".hero-cta-row .btn").forEach(b=>{
        const br = b.getBoundingClientRect()
        const cx = br.left + br.width/2, cy = br.top + br.height/2
        const dx = e.clientX - cx, dy = e.clientY - cy
        const dist = Math.hypot(dx, dy)
        if(dist < 130){ b.style.translate = (dx*0.22)+"px "+(dy*0.3)+"px" }
        else b.style.translate = ""
      })
    }
  }
  function onLeave(){
    heroRef.current?.querySelectorAll(".hero-cta-row .btn").forEach(b=>{ b.style.translate = "" })
  }

  function handleFiles(files){
    if(!user){
      // let a visitor watch their own PDF form in the hero before the sign-in screen covers it
      if(files && files[0]) peekPdf(files[0]).then(info=>{ if(info) window.dispatchEvent(new CustomEvent("ml-hero-pdf", { detail: info })); setTimeout(onAuth, info ? 2600 : 0) })
      else onAuth()
      return
    }
    if(files && files[0]) peekPdf(files[0]).then(info=>{ if(info) window.dispatchEvent(new CustomEvent("ml-hero-pdf", { detail: info })) })
    if(files && files.length) onUpload(files)
  }

  return (
    <section className="hero" ref={heroRef} onMouseMove={onMove} onMouseLeave={onLeave}
      data-tod={tod} style={{ "--spot-x": spot.x+"%", "--spot-y": spot.y+"%" }}>
      <div className="hero-spotlight" />
      <div className="hero-fade" />
      <div className="hero-grain" aria-hidden="true" />
      <div className="hero-vignette" aria-hidden="true" />
      <div className="hero-floor" aria-hidden="true" />
      <div className="hero-beam" aria-hidden="true" />
      <div className="hero-grid">
        <div className="hero-text">
          <div className="hero-hello">
            <span>{HELLO[tod]}{user?.name ? `, ${user.name.split(" ")[0]}` : ""}</span>
            {coachDays != null && coachDays >= 0 && <button type="button" className="hero-due" onClick={()=>window.dispatchEvent(new CustomEvent("ml-open-app", { detail: "coach" }))}>⏳ {countdownLabel(coachDays, coachExam)}</button>}
            {due > 0 && <button type="button" className="hero-due" onClick={()=>window.dispatchEvent(new CustomEvent("ml-open-app", { detail: "pyq" }))}>⚔ {due} question{due > 1 ? "s" : ""} due in your Revenge Queue</button>}
          </div>
          <div className="badge">{t("badge", ALL_FUNCTION_KEYS.length - 2)}</div>
          <h1 className="scramble-heading">{heading}</h1>
          <RotatingWords/>
          <p className="hero-sub">{t("sub")}</p>
          <div className={"dropzone" + (dragOver ? " drag" : "")}
            onDragOver={e=>{ e.preventDefault(); setDragOver(true) }}
            onDragLeave={()=>setDragOver(false)}
            onDrop={e=>{ e.preventDefault(); setDragOver(false); handleFiles(e.dataTransfer.files) }}
            onClick={()=>fileRef.current?.click()}>
            <input ref={fileRef} type="file" accept="application/pdf" multiple hidden onChange={e=>handleFiles(e.target.files)} />
            {uploading ? <Spin/> : <>{t("drop")}</>}
          </div>
          <div className="hero-cta-row">
            <button className="btn btn-p" onClick={()=>fileRef.current?.click()}>{t("cta")}</button>
            <a href="#how-it-works" className="btn btn-ghost">{t("how")}</a>
          </div>
          <div className="hero-stats">
            <div><b><CountUp to={ALL_FUNCTION_KEYS.length - 2}/></b><span>{t("s1")}</span></div>
            <div><b><CountUp to={100} suffix="%"/></b><span>{t("s2")}</span></div>
            <div><b><CountUp to={0}/></b><span>{t("s3")}</span></div>
          </div>
        </div>
        <div className="hero-visual">
          {!isLite() && <Suspense fallback={null}><HeroScene energy={dragOver || uploading}/></Suspense>}
          <div className="hero-orb" aria-hidden="true"><i/><i/><i/></div>
          <div className="hero-visual-ring" />
          <PhaseRail/>
          <AskCard/>
          <DemoWalkthrough/>
          <div className="hero-float-card hero-float-2">
            <b>96%</b> quiz score
          </div>
          <div className="hero-float-card hero-float-3">
            🔥 7-day streak
          </div>
          <div className="hero-float-card hero-float-1">
            🧬 Mistake DNA
          </div>
        </div>
      </div>
      <MarqueeStrip/>
      <a href="#how-it-works" className="scroll-hint" aria-label="Scroll to how it works"><span/></a>
    </section>
  )
}

const ASKS = [
  { q:"Explain Newton's 2nd law simply", a:"Force = mass × acceleration. Push harder and it speeds up faster; make it heavier and it speeds up slower.", src:"📄 p.14 of your PDF" },
  { q:"Why did I get Q7 wrong?", a:"You rushed it. 3 of your last 4 misses took under 10 seconds. Slow down on numericals.", src:"🧬 Mistake DNA" },
  { q:"Make 5 flashcards from chapter 3", a:"Done. 5 cards ready, 2 of them come from your weak topics.", src:"🃏 Flashcards" },
]
function AskCard(){
  const [i, setI] = useState(0), [n, setN] = useState(0)
  const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
  const item = ASKS[i]
  useEffect(()=>{
    if(reduce){ setN(item.a.length); const id = setTimeout(()=>{ setI(x=>(x+1)%ASKS.length) }, 5000); return ()=>clearTimeout(id) }
    setN(0)
    let k = 0, id
    const type = ()=>{ k += 2; setN(Math.min(k, item.a.length)); if(k < item.a.length) id = setTimeout(type, 28); else id = setTimeout(()=>setI(x=>(x+1)%ASKS.length), 3800) }
    id = setTimeout(type, 900)
    return ()=>clearTimeout(id)
  },[i])
  const done = n >= item.a.length
  return (
    <div className="hero-ask" aria-hidden="true">
      <div className="hero-ask-q"><i>You</i>{item.q}</div>
      <div className="hero-ask-a">{item.a.slice(0, n)}{!done && <span className="caret" />}</div>
      {done && <div className="hero-ask-src">{item.src}</div>}
    </div>
  )
}

function PhaseRail(){
  const [p, setP] = useState(0)
  const [nm, setNm] = useState("")
  useEffect(()=>{
    const f = e=>setP(e.detail), g = e=>setNm(e.detail?.name || "")
    window.addEventListener("ml-hero-phase", f); window.addEventListener("ml-hero-pdf", g)
    return ()=>{ window.removeEventListener("ml-hero-phase", f); window.removeEventListener("ml-hero-pdf", g) }
  },[])
  const short = nm ? (nm.replace(/\.pdf$/i, "").length > 16 ? nm.replace(/\.pdf$/i, "").slice(0, 15) + "…" : nm.replace(/\.pdf$/i, "")) : ""
  const steps = [short ? "📄 " + short : "📄 Your PDF", "🧠 Understood", "🃏 Flashcards"]
  return <div className="hero-phase" aria-hidden="true">{steps.map((x, i)=><span key={x} className={i === p ? "on" : ""}>{x}</span>)}</div>
}

function CountUp({ to, suffix="", duration=1400 }){
  const [v, setV] = useState(0)
  useEffect(()=>{
    let raf, start
    const delay = setTimeout(()=>{
      const step = (ts)=>{
        if(!start) start = ts
        const p = Math.min((ts - start)/duration, 1)
        setV(Math.round(to * (1 - Math.pow(1-p, 3))))
        if(p < 1) raf = requestAnimationFrame(step)
      }
      raf = requestAnimationFrame(step)
    }, 650)
    return ()=>{ clearTimeout(delay); cancelAnimationFrame(raf) }
  },[to, duration])
  return <>{v}{suffix}</>
}

function RotatingWords(){
  const words = ["a patient tutor","a pop quiz","a flashcard deck","a debate partner","a code reviewer","a study planner"]
  const [i, setI] = useState(0)
  useEffect(()=>{
    const id = setInterval(()=>setI(n=>(n+1)%words.length), 2300)
    return ()=>clearInterval(id)
  },[])
  return (
    <div className="hero-rotor">
      <span className="hero-rotor-pre">It becomes</span>
      <span className="hero-rotor-word" key={i}>{words[i]}</span>
    </div>
  )
}

/* Live demo window: types out a question + grounded answer, then loops */
function ChatPreview(){
  const demos = [
    { q:"Why do plants need chlorophyll?", a:"Chlorophyll absorbs red and blue light and uses that energy to turn CO₂ and water into glucose.", src:"Biology.pdf · p. 42" },
    { q:"Explain Big-O like I'm 5", a:"It's how much slower a task gets as the pile grows. Sorting 10 toys is easy; 10,000 takes way longer.", src:"Algorithms.pdf · p. 7" },
    { q:"Quiz me on the French Revolution", a:"Q1. Which event on 14 July 1789 marked the start of the Revolution?  A) Tennis Court Oath  B) Storming of the Bastille", src:"History.pdf · p. 118" },
  ]
  const [i, setI] = useState(0)
  const [typed, setTyped] = useState("")
  const [phase, setPhase] = useState("typing")
  useEffect(()=>{
    const d = demos[i]
    if(phase === "typing"){
      if(typed.length < d.a.length){
        const t = setTimeout(()=>setTyped(d.a.slice(0, typed.length + 2)), 22)
        return ()=>clearTimeout(t)
      }
      const t = setTimeout(()=>setPhase("hold"), 2400)
      return ()=>clearTimeout(t)
    }
    const t = setTimeout(()=>{ setTyped(""); setI(n=>(n+1)%demos.length); setPhase("typing") }, 200)
    return ()=>clearTimeout(t)
  },[typed, phase, i])
  const d = demos[i]
  return (
    <div className="chat-preview">
      <div className="cp-bar"><span/><span/><span/><div className="cp-title">{d.src.split(" · ")[0]}</div></div>
      <div className="cp-body">
        <div className="cp-q">{d.q}</div>
        <div className="cp-a">{typed}{phase==="typing" && <i className="cp-caret"/>}</div>
        {phase==="hold" || typed.length >= d.a.length ? <div className="cp-src">📎 {d.src}</div> : null}
      </div>
    </div>
  )
}

/* Sample walkthrough: upload → summary → quiz → flashcard. Illustrative content, labelled as a sample. */
function DemoWalkthrough(){
  const stages = ["Upload","Summary","Quiz","Flashcard"]
  const [s, setS] = useState(0)
  const [video, setVideo] = useState(false)
  // Drop a real screen recording at public/demo.mp4 and it replaces this sample automatically
  useEffect(()=>{
    fetch("/demo.mp4", { method:"HEAD" }).then(r=>{ if(r.ok && (r.headers.get("content-type")||"").startsWith("video")) setVideo(true) }).catch(()=>{})
  },[])
  useEffect(()=>{
    if(video) return
    const id = setTimeout(()=>setS(n=>(n+1)%stages.length), 3600)
    return ()=>clearTimeout(id)
  },[s, video])
  if(video) return (
    <div className="chat-preview demo-wt">
      <div className="cp-bar"><span/><span/><span/><div className="cp-title">Product walkthrough · sample document</div></div>
      <video className="wt-video" autoPlay muted loop playsInline preload="auto"><source src="/demo.webm" type="video/webm" /><source src="/demo.mp4" type="video/mp4" /></video>
    </div>
  )
  return (
    <div className="chat-preview demo-wt">
      <div className="cp-bar"><span/><span/><span/><div className="cp-title">Sample walkthrough</div></div>
      <div className="wt-tabs" role="tablist">
        {stages.map((n,i)=>(
          <button key={n} role="tab" aria-selected={i===s} className={"wt-tab"+(i===s?" on":"")} onClick={()=>setS(i)}>{i+1}. {n}</button>
        ))}
      </div>
      <div className="cp-body wt-body" key={s}>
        {s===0 && (
          <>
            <div className="wt-file"><span>📄</span><div><b>Biology_Ch4.pdf</b><i>Reading your document…</i></div></div>
            <div className="wt-progress"><div/></div>
            <div className="cp-src">✓ Indexed and ready</div>
          </>
        )}
        {s===1 && (
          <>
            <div className="wt-h">Key points</div>
            <ul className="wt-list">
              <li style={{"--i":0}}>Chlorophyll absorbs red and blue light</li>
              <li style={{"--i":1}}>Light reactions make ATP + NADPH</li>
              <li style={{"--i":2}}>Calvin cycle fixes CO₂ into glucose</li>
            </ul>
          </>
        )}
        {s===2 && (
          <>
            <div className="wt-h">Where does the Calvin cycle happen?</div>
            <div className="wt-opts">
              <div className="wt-opt">Thylakoid membrane</div>
              <div className="wt-opt right">Stroma</div>
              <div className="wt-opt">Mitochondria</div>
            </div>
          </>
        )}
        {s===3 && (
          <div className="wt-card"><div className="wt-card-in">
            <div className="wt-face front">What does chlorophyll absorb?</div>
            <div className="wt-face back">Red and blue light</div>
          </div></div>
        )}
      </div>
      <div className="wt-note">Illustrative sample</div>
    </div>
  )
}

function SoundToggle(){
  const [on, setOn] = useState(isSoundOn())
  return (
    <button className={"sound-toggle"+(on?" on":"")} aria-pressed={on} aria-label={on?"Turn sound off":"Turn sound on"}
      title={on?"Sound on":"Sound off"}
      onClick={()=>{ const n = !on; setSoundOn(n); setOn(n); if(n) sounds.pop() }}>
      {on ? "🔊" : "🔇"}
    </button>
  )
}

/* Soft glow that follows the cursor (fine pointers only) */
function CursorGlow(){
  const ref = useRef()
  useEffect(()=>{
    if(!window.matchMedia("(pointer: fine)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let x = innerWidth/2, y = innerHeight/2, tx = x, ty = y, raf
    const mv = e=>{ tx = e.clientX; ty = e.clientY }
    window.addEventListener("mousemove", mv)
    const tick = ()=>{
      x += (tx - x) * 0.14; y += (ty - y) * 0.14
      if(ref.current) ref.current.style.transform = `translate3d(${x-210}px,${y-210}px,0)`
      raf = requestAnimationFrame(tick)
    }
    tick()
    return ()=>{ window.removeEventListener("mousemove", mv); cancelAnimationFrame(raf) }
  },[])
  return <div className="cursor-glow" ref={ref} aria-hidden="true" />
}

function HowItWorks(){
  const steps = [
    { n:"1", icon:"📄", title:"Upload your PDF", body:"Lecture notes, a textbook chapter, past papers — anything you need to study." },
    { n:"2", icon:"🧭", title:"Pick a tool", body:"Dozens of ways in: chat, quiz, flashcards, essay, code debugger, mock interview, and more." },
    { n:"3", icon:"🚀", title:"Study, grounded", body:"Every answer traces back to your document — no generic, made-up explanations." },
  ]
  return (
    <section className="section" id="how-it-works">
      <Words text="From PDF to understanding, in three steps" />
      <div className="steps-grid">
        {steps.map((s,i)=>(
          <Reveal key={i} index={i}>
            <div className="step-card">
              <div className="step-n">{s.n}</div>
              <div className="step-icon">{s.icon}</div>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

function SubjectCloud(){
  const subjects = ["Engineering","Medicine & NEET","Law","MBA & Case Studies","JEE / Competitive Exams","Computer Science","Humanities","Finance & CA","UPSC & Civil Services","School Boards"]
  return (
    <section className="section subject-section">
      <Words text="Built for whatever you're studying" />
      <Reveal>
        <div className="subject-cloud">
          {subjects.map((s,i)=>(<span key={i} className="subject-pill">{s}</span>))}
        </div>
      </Reveal>
    </section>
  )
}

function FeatureShowcase(){
  const feats = [
    { icon:"🎤", title:"Interview and debate with a face and a voice", body:"Practise with Aria or Pari out loud. They speak, blink and react, and with your permission an on-device eye-contact check shows how often you looked away. Your video never leaves your browser.", big:true },
    { icon:"📸", title:"Snap a doubt, get it solved", body:"Photograph a question, or your handwritten answer, and get step-by-step help or marks with what to fix." },
    { icon:"🧠", title:"See the whole chapter", body:"Mind maps, a 3D idea galaxy, cheat-sheets and formula flash cards, all from your own PDF." },
    { icon:"⏳", title:"A plan that fits your exam", body:"Exam countdown, syllabus tracker, daily plan, weak-spot radar and an exam-day checklist." },
    { icon:"🔥", title:"Study with others", body:"Daily Challenge, 1v1 duels, study circles and shared study rooms. Teachers can open a Classroom and see where the class struggles." },
    { icon:"🔁", title:"Built for retention", body:"Spaced repetition, mistakes turned into practice, and reminders that reach you even when the app is closed." },
    { icon:"🔮", title:"Know what to revise first", body:"An exam predictor ranks likely questions from your PDF, and an answer-writing trainer shows how to earn the marks." },
    { icon:"🗣️", title:"Your language", body:"Answers and voice in English, Hinglish and Hindi, with exam styles for NEET, JEE, UPSC, boards and college." },
    { icon:"👨‍👩‍👧", title:"Share progress safely", body:"A private Parent Link shows your week to family or a mentor. You control it and can switch it off any time." },
  ]
  return (
    <section className="section" id="features">
      <Words text="What's actually in here" />
      <div className="bento-grid">
        {feats.map((f,i)=>(
          <Reveal key={i} index={i} className={f.big ? "bento-big" : ""}>
            <Tilt className="feature-card" strength={6}>
              <div className="feature-icon">{f.icon}</div><h3>{f.title}</h3><p>{f.body}</p>
            </Tilt>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

function FAQ(){
  const [open, setOpen] = useState(null)
  const faqs = [
    { q:"Is my document private?", a:"Your PDFs are tied to your account. To answer your questions, parts of the text are sent to an AI provider (Groq). A copy for page highlighting stays only in your browser. Please don't upload anything you aren't allowed to share." },
    { q:"What files can I upload?", a:"PDFs up to 50 MB. Text PDFs work best. Scanned image-only PDFs may not be readable. Paste a YouTube link separately for video notes." },
    { q:"Is it free?", a:"Yes, everything is free right now, within a daily limit of AI requests. A Pro plan is planned but isn't on sale yet." },
    { q:"Which languages does it answer in?", a:"English, Hinglish and Hindi. Switch any time from the sidebar or Settings." },
    { q:"Can the AI be wrong?", a:"Yes. It can misread a page or make mistakes, so check important facts against your source. Marks, predictions and scores are estimates for practice." },
    { q:"Is my camera recorded?", a:"No. Live Interview and Debate can show your camera only to you. If you turn on attention tracking, a model running inside your browser estimates whether you are looking at the screen and shows you a short summary. Video is never saved or uploaded, and the result is a rough practice indicator, not proof of anything." },
    { q:"Who can see my progress?", a:"Only you, unless you choose to share: a study circle shows your display name and weekly points, a class you join shows your teacher your topic accuracy, and a Parent Link shows a weekly summary to whoever you give it to. You can leave or stop any of them." },
    { q:"Does it work offline?", a:"You can install it as an app. Saved notes, flashcards, the planner and your library open offline, but AI answers, voice tutors and sync need an internet connection." },
    { q:"Do I need to sign up to try it?", a:"You can try the sample demo on this page without an account. Uploading your own document needs a free account." },
  ]
  return (
    <section className="section" id="faq">
      <Words text="Questions" />
      <div className="faq-list">
        {faqs.map((f,i)=>(
          <div key={i} className={"faq-item" + (open===i ? " open" : "")}>
            <button className="faq-q" aria-expanded={open===i} onClick={()=>setOpen(o=>o===i?null:i)}><span>{f.q}</span><i aria-hidden="true">{open===i ? "−" : "+"}</i></button>
            {open===i && <div className="faq-a">{f.a}</div>}
          </div>
        ))}
      </div>
    </section>
  )
}

function CTABanner({ onAuth }){
  return (
    <section className="cta-banner">
      <Reveal>
        <h2>Upload your next exam's worth of material.</h2>
        <p className="cta-sub">Free to start. Your first quiz is a minute away.</p>
        <button className="btn btn-p" onClick={onAuth}>Get started free</button>
      </Reveal>
    </section>
  )
}

function FooterEnhanced({ onAuth }){
  const [legal, setLegal] = useState(null)
  const scrollTo = id=>()=>{ const el = document.getElementById(id); el ? el.scrollIntoView({ behavior:"smooth", block:"start" }) : window.scrollTo({ top:0, behavior:"smooth" }) }
  return (
    <footer className="footer">
      <div className="footer-top">
        <div className="footer-col footer-brand">
          <div className="logo">MindLearn <span>AI</span></div>
          <p>Your documents, understood.</p>
        </div>
        <div className="footer-col">
          <h4>Product</h4>
          <button className="footer-link" onClick={scrollTo("how-it-works")}>How it works</button>
          <button className="footer-link" onClick={scrollTo("features")}>Features</button>
          <button className="footer-link" onClick={scrollTo("pricing")}>Pricing</button>
          <button className="footer-link" onClick={scrollTo("faq")}>FAQ</button>
        </div>
        <div className="footer-col">
          <h4>Account</h4>
          <button className="footer-link" onClick={onAuth}>Sign in / Create account</button>
        </div>
        <div className="footer-col">
          <h4>Legal</h4>
          <button className="footer-link" onClick={()=>setLegal("privacy")}>Privacy Policy</button>
          <button className="footer-link" onClick={()=>setLegal("terms")}>Terms of Use</button>
          <a className="footer-link" href="#/about">About</a>
          <a className="footer-link" href="#/contact">Contact</a>
        </div>
      </div>
      <div className="footer-bottom">© {new Date().getFullYear()} MindLearn AI. Made by <a href="#/contact">{SITE.maker}</a>. Answers are AI-generated, so verify important facts.</div>
      {legal && <LegalModal kind={legal} onClose={()=>setLegal(null)} />}
    </footer>
  )
}

/* ============================= Dashboard shell ============================= */
export default function App(){
  const [dark, setDark] = useDark()
  useApplyTheme()
  useSpotlight()
  const [ok, setOk] = useState(false)
  useEffect(()=>{ const f = e=>{ setOk(true); window.scrollTo(0,0); if(e.detail) setTimeout(()=>window.dispatchEvent(new CustomEvent("ml-goto", { detail: e.detail })), 900) }; window.addEventListener("ml-open-app", f); return ()=>window.removeEventListener("ml-open-app", f) },[])
  const [user, setUser] = useLocalState("ml_user", null)
  const [showAuth, setShowAuth] = useState(false)
  const [showProfile, setShowProfile] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [pendingFiles, setPendingFiles] = useState(null)
  const [portal, setPortal] = useState(false)

  useEffect(()=>{
    const token = localStorage.getItem("ml_token")
    if(token){
      setAuthToken(JSON.parse(token))
      // returning user with a processed PDF: go straight back to the dashboard
      api.get("/status").then(r=>{ if(r.data?.pdf_loaded) setOk(true) }).catch(()=>{ try{ if(localStorage.getItem("ml_doc")) setOk(true) }catch(e){} })
    }
    applyPerf(); startTelemetry(); startStudyTimer(); startReminders()
  },[])
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(()=>{ const a = ()=>setOnline(true), b = ()=>setOnline(false); window.addEventListener("online", a); window.addEventListener("offline", b); return ()=>{ window.removeEventListener("online", a); window.removeEventListener("offline", b) } },[])
  const page = usePage()
  useHash()
  const rToken = resetToken()
  const { lang: uiLang } = useUiLang()
  applyHinglish(uiLang)
  const lite = isLite()

  useEffect(()=>{
    const id = api.interceptors.response.use(
      r=>r,
      err=>{
        if(err?.response?.status === 401){
          localStorage.removeItem("ml_token")
          setAuthToken(null)
          setUser(null)
          setOk(false)
        }
        return Promise.reject(err)
      }
    )
    return ()=>api.interceptors.response.eject(id)
  },[])

  const [upPct, setUpPct] = useState(null)
  async function doUpload(files){
    setUploading(true); setUpPct(0)
    try{
      await uploadPdfs(files, setUpPct)
      savePdfs(files)
      try{ const names = Array.from(files).map(f=>f.name); localStorage.setItem("ml_doc", JSON.stringify(names.length>1 ? names[0]+" +"+(names.length-1) : names[0])) }catch(e){}
      // portal: expanding glow covers the page, dashboard mounts underneath, then it fades away
      setPortal(true)
      sounds.whoosh()
      setTimeout(()=>{ sounds.success() }, 700)
      setTimeout(()=>{ setOk(true); window.scrollTo(0,0) }, 750)
      setTimeout(()=>setPortal(false), 1500)
    }catch(ex){
      const st = ex?.response?.status
      toast(st === 401 ? "Please sign in first, then upload again." : (ex?.response?.data?.detail || ex?.message || "Upload failed. Please try again."), "error")
    }finally{ setUploading(false); setUpPct(null) }
  }

  function handleAuthed(data){
    localStorage.setItem("ml_token", JSON.stringify(data.access_token))
    setUser(data.user || { name: data.name, email: data.email })
    setShowAuth(false)
    if(pendingFiles){ doUpload(pendingFiles); setPendingFiles(null) }
  }

  function requestAuth(files){
    if(files) setPendingFiles(files)
    setShowAuth(true)
  }

  function logout(){
    localStorage.removeItem("ml_token")
    setAuthToken(null)
    setUser(null)
    setOk(false)
    setShowProfile(false)
  }

  // optional cloud sync: pull after sign-in, push (debounced) on any local data change
  useEffect(()=>{ if(user) syncPull() },[user?.email])
  useEffect(()=>{ const f = ()=>syncPushSoon(); window.addEventListener("ml-ls", f); return ()=>window.removeEventListener("ml-ls", f) },[])

  const [booting, setBooting] = useState(true)
  const [bootPct, setBootPct] = useState(0)
  useEffect(()=>{
    const t = setTimeout(()=>setBooting(false), 1700)
    const start = performance.now()
    const id = setInterval(()=>{
      const p = Math.min((performance.now()-start)/1250, 1)
      setBootPct(Math.round(100*(1-Math.pow(1-p,2))))
      if(p>=1) clearInterval(id)
    }, 40)
    return ()=>{ clearTimeout(t); clearInterval(id) }
  },[])

  return (
    <div className="app-root" onMouseDown={e=>{ const b = e.target.closest?.(".btn"); if(b) onBtnRipple({ currentTarget:b, clientX:e.clientX, clientY:e.clientY }) }}>
      <a className="skip-link" href="#main-content" onClick={e=>{ e.preventDefault(); const m = document.getElementById("main-content"); m?.focus(); m?.scrollIntoView() }}>Skip to content</a>
      <ToastHost/>
      <div className="up-fixed"><UploadStrip pct={upPct} /></div>
      {booting && (
        <div className={"app-loader" + (booting ? "" : " out")}>
          <div className="app-loader-mark"><Logo size={96} id="ldg" /></div>
          <div className="app-loader-logo">MindLearn <span>AI</span></div>
          <div className="app-loader-bar"><div style={{ width: bootPct+"%" }}/></div>
          <div className="app-loader-pct">{bootPct}%</div>
        </div>
      )}
      {portal && (
        <div className="portal">
          <div className="portal-core" />
          <div className="portal-text">Reading your PDF…</div>
        </div>
      )}
      {!ok && !lite && <Suspense fallback={null}><AmbientBG/></Suspense>}
      {!ok && <GrainMesh/>}
      {!ok && <ScrollProgress/>}
      <CursorGlow/>
      {!ok && <StickyCta onAuth={()=>requestAuth(null)} />}
      <SoundToggle/>
      <FeedbackButton/>
      {!online && <div className="offline-bar" role="status">📴 You're offline. Flashcards, notes, planner and sketch still work.</div>}
      <Nav onOpenApp={()=>setOk(true)} dark={dark} setDark={setDark} user={user} onMenu={()=>window.dispatchEvent(new Event("ml-menu"))} onAuth={()=>requestAuth(null)} onProfile={()=>setShowProfile(true)} landing={!ok} />

      {roomId() ? (
        <Suspense fallback={null}><RoomPage id={roomId()} /></Suspense>
      ) : verifyId() ? (
        <Suspense fallback={null}><VerifyPage id={verifyId()} /></Suspense>
      ) : parentId() ? (
        <Suspense fallback={null}><ParentPage id={parentId()} /></Suspense>
      ) : duelId() ? (
        <Suspense fallback={null}><DuelPage id={duelId()} /></Suspense>
      ) : sharedId() ? (
        <Suspense fallback={null}><SharedPage id={sharedId()} /></Suspense>
      ) : isAdminRoute() ? (
        <Suspense fallback={null}><AdminPage signedIn={!!user} /></Suspense>
      ) : rToken ? (
        <Suspense fallback={null}><ResetPassword token={rToken} onDone={data=>{ handleAuthed(data) }} /></Suspense>
      ) : page ? (
        <Suspense fallback={null}><StaticPage page={page} /></Suspense>
      ) : ok ? (
        <Suspense fallback={<div className="dash-loading" role="status" aria-live="polite" style={{ padding:60, textAlign:"center", color:"var(--text-dim)" }}>Loading your workspace…</div>}>
          <Dashboard key={uiLang} user={user} onLogout={logout} onProfile={()=>setShowProfile(true)} />
        </Suspense>
      ) : (
        <>
          <Hero onUpload={doUpload} uploading={uploading} user={user} onAuth={()=>requestAuth(null)} />
          <FactsStrip tools={ALL_FUNCTION_KEYS.length - 2} />
          <UseCases/>
          <StoryScroll/>
          <BeforeAfter/>
          <ScrollBook/>
          <LiveDemo/>
          <FeatureShowcase/>
          <Compare/>
          <SubjectCloud/>
          <Roadmap/>
          <Pricing onStart={()=>requestAuth(null)} />
          <FAQ/>
          <CTABanner onAuth={()=>requestAuth(null)} />
          <FooterEnhanced onAuth={()=>requestAuth(null)} />
        </>
      )}

      {showAuth && !rToken && <AuthPage onClose={()=>setShowAuth(false)} onAuthed={handleAuthed} onGuest={()=>{ setShowAuth(false); setTimeout(()=>document.getElementById("try")?.scrollIntoView({ behavior:"smooth" }), 150) }} />}
      {showProfile && <ProfilePanel user={user} onClose={()=>setShowProfile(false)} onLogout={logout} />}
    </div>
  )
}
