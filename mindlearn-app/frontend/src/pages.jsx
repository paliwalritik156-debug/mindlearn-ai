import { useEffect, useState } from "react"
import { api } from "./lib.jsx"
import { SITE } from "./config.js"

function ContactForm(){
  const [f, setF] = useState({ name: "", email: "", message: "", website: "" })
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [sent, setSent] = useState(false)
  const set = k=>e=>setF(x=>({ ...x, [k]: e.target.value }))
  async function submit(e){
    e.preventDefault(); setErr("")
    if(!f.name.trim()) return setErr("Please tell us your name.")
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) return setErr("Enter a valid email so we can reply.")
    if(f.message.trim().length < 10) return setErr("Please write a few more words (at least 10 characters).")
    setBusy(true)
    try{ await api.post("/contact", { ...f, name: f.name.trim(), email: f.email.trim(), message: f.message.trim() }, { silent: true }); setSent(true) }
    catch(ex){ const d = ex?.response?.data?.detail; setErr(!ex?.response ? "Can't reach the server right now. Please try again in a moment." : typeof d === "string" ? d : "Couldn't send your message. Please try again.") }
    finally{ setBusy(false) }
  }
  if(sent) return <div className="auth-note contact-done" role="status"><b>Thanks, your message is on its way.</b><br />You will get a reply at {f.email.trim()}. Check your spam folder if you don't see it in a few days.</div>
  return (
    <form className="contact-form" onSubmit={submit} noValidate>
      <label>Your name<input className="inp" value={f.name} onChange={set("name")} maxLength={80} autoComplete="name" /></label>
      <label>Your email<input className="inp" type="email" value={f.email} onChange={set("email")} maxLength={254} autoComplete="email" inputMode="email" /></label>
      <label>Message<textarea className="inp" rows={6} value={f.message} onChange={set("message")} maxLength={3000} /></label>
      <div className="contact-hp" aria-hidden="true"><label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></label></div>
      {err && <div className="auth-err" role="alert">⚠️ {err}</div>}
      <button className="btn btn-p" type="submit" disabled={busy}>{busy ? "Sending…" : "Send message"}</button>
    </form>
  )
}

export const PAGES = {
  about: { title:"About MindLearn AI", body: ()=>(<>
    <p>MindLearn AI turns the PDFs you already study from — notes, textbooks, past papers — into a tutor, quizzes, flashcards and dozens of other study tools. Every answer is grounded in your own pages, with page citations so you can check it.</p>
    <h4>Built for Indian students</h4>
    <p>Answers in English, Hindi or Hinglish, with exam styles for NEET, JEE, UPSC and college.</p>
    <h4>Honest by design</h4>
    <p>AI can make mistakes. That is why answers point to the page they came from. Always verify important facts.</p>
      <h4>Who made it</h4>
    <p>MindLearn AI is built by {SITE.maker}, an independent developer. See the <a href="#/contact">Contact page</a> to get in touch.</p>
  </>) },
  privacy: { title:"Privacy Policy", body: ()=>(<>
    <p className="legal-note">Starter text. Have it reviewed before you rely on it for a public launch.</p>
    <h4>What we handle</h4><p>Your account details (name, email and a hashed password), the PDFs you upload, and the questions you ask.</p>
    <h4>How PDFs and questions are used</h4><p>Uploaded PDFs are processed by our server to extract text. Parts of that text and your questions are sent to a third-party AI provider (Groq) to generate answers. The same applies to anything you type into an AI tool, such as a pasted resume for a resume interview, a debate topic, or an answer you want marked. Photos you send to Photo doubt or Handwriting Check are sent to the AI provider to be read and are not stored by us. Do not upload documents you are not allowed to share.</p>
    <h4>Camera and microphone</h4><p>Live Interview, Live Debate and the Voice tutor can use your camera and microphone only after your browser asks and you allow it. Your camera video is never recorded, saved or uploaded. If you switch on Attention tracking, a face-landmark model that ships with the site runs inside your browser to estimate whether you are looking at the screen. Only a short summary (for example "looked away 3 times") is shown to you, on your device. It is an approximate practice indicator, not proof of anything. Speech recognition is provided by your browser, and depending on the browser (for example Chrome or Edge) your voice may be processed by that browser's vendor under its own policy.</p>
    <h4>Things you choose to share</h4><p>Study circles show your chosen display name, weekly points and streak to members of that circle. In a Classroom, if you join as a student, the teacher sees your name, topic-wise accuracy, a 7-day activity count and your streak, never your email, chats or answers. The Daily Challenge shows your display name and answer time on that day's board. A Parent Link is a private link you create: anyone who has it can see your name, weekly counts, average score, streak and up to five weak topics until you stop sharing. Duel and Study room links contain what is needed to play them, so share them only with people you trust.</p>
    <h4>Reminders</h4><p>If you turn on study reminders and allow notifications, your browser gives us a push address, which we store with your reminder time and time zone offset to send a daily notification. Turn reminders off in the app to delete it.</p>
    <h4>What stays on your device</h4><p>Progress, scores, flashcards, settings and a copy of your PDFs for page highlighting are stored in your browser. Some study data is also synced to your account so it follows you across devices. Clearing browser data removes the local copy. You can export a backup from Settings.</p>
    <h4>Analytics &amp; errors</h4><p>If enabled by the site owner, privacy-friendly analytics (Plausible, no cookies) and anonymous error reports may be collected. We also count how often each tool is opened (a daily total per tool, with no account, no IP and no content stored). Turn this off by enabling your browser's Do Not Track setting.</p>
    <h4>Contact messages</h4><p>If you use the Contact form, we store your name, email and message so we can reply.</p>
    <h4>Your choices</h4><p>Delete local data and stored PDFs any time from Settings and the Library. You can delete your account and server-side data from Settings. You can also leave circles and classes, stop a Parent Link, or turn off reminders at any time. For anything else, contact the site owner.</p>
  </>) },
  terms: { title:"Terms of Use", body: ()=>(<>
    <p className="legal-note">Starter text. Have it reviewed before you rely on it for a public launch.</p>
    <h4>Using the service</h4><p>MindLearn AI is a study aid. Answers are generated by AI and can be wrong or incomplete. Verify important facts against your source material.</p>
    <h4>Your content</h4><p>You keep ownership of what you upload. You confirm you have the right to upload it.</p>
    <h4>Acceptable use</h4><p>Do not abuse, overload, or attempt to break the service, or use it to produce harmful content.</p>
    <h4>Practice tools, not official results</h4><p>Marks, predictions, attention reports and leaderboards are estimates for practice. They are not official results and must not be used to judge a person. Class, circle and challenge numbers come from users' own browsers and can be inaccurate.</p>
    <h4>No warranty</h4><p>The service is provided as is, without guarantees of availability or accuracy.</p>
  </>) },
  contact: { title:"Contact", body: ()=>(<>
    <p>MindLearn AI is built and run by <b>{SITE.maker}</b>, an independent developer. Found a bug, have an idea, or need help with your account? Send a message and you will get a reply by email.</p>
    <ContactForm />
    <p style={{ marginTop: 18 }}>You can also delete your account yourself any time from Settings. <a href={SITE.makerLink} target="_blank" rel="noopener noreferrer">{SITE.maker} on GitHub</a></p>
  </>) },
}
export default function StaticPage({ page }){
  const d = PAGES[page]
  useEffect(()=>{ const t = document.title; document.title = d.title + " · MindLearn AI"; window.scrollTo(0, 0); return ()=>{ document.title = t } },[page])
  return (
    <main className="static-page" id="main-content" tabIndex={-1}>
      <a className="btn btn-ghost btn-sm" href="#/" onClick={()=>{ history.replaceState(null, "", location.pathname) ; window.dispatchEvent(new Event("hashchange")) }}>← Back</a>
      <h1>{d.title}</h1>
      <div className="legal-body">{d.body()}</div>
      <nav className="static-links" aria-label="Pages">
        {Object.entries(PAGES).map(([k, v])=>(<a key={k} href={"#/" + k}>{v.title.replace(" MindLearn AI", "")}</a>))}
      </nav>
    </main>
  )
}
