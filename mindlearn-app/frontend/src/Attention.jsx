import { attentionVerdict } from "./gaze.js"

export default function Attention({ sm }){
  if(!sm) return null
  const v = attentionVerdict(sm)
  return (
    <div className={"att-report " + (v.level === "warn" ? "warn" : "")} data-testid="att-report">
      <h4>👀 Attention report <small style={{ fontWeight: 400, opacity: .7 }}>(approximate)</small></h4>
      {v.level !== "na" && (
        <div className="att-row">
          <span>Eye contact: <b>{sm.focus}%</b></span>
          <span>Looked away: <b>{sm.lookAwayCount}</b> times ({sm.awaySecs}s)</span>
          <span>Face not visible: <b>{sm.noFaceSecs}s</b></span>
          {sm.multiCount > 0 && <span>More than one face: <b>{sm.multiCount}</b> times</span>}
        </div>
      )}
      <p style={{ margin: "4px 0" }}>{v.text}</p>
      <p className="coach-note" style={{ margin: "4px 0 0" }}>This is only an approximate practice indicator, not proof of cheating. Thinking, glasses, lighting or the camera angle can also look like looking away. Video is never saved or uploaded.</p>
    </div>
  )
}
