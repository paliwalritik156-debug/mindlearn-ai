"""
Daily Challenge: one shared question per day for everyone, with a fastest-correct leaderboard.

  GET  /daily            -> {day, topic, q, options, started, done, result?}   (no answer included until answered)
  POST /daily/answer     {choice}  -> {correct, answer, why, secs, rank}
  GET  /daily/board      -> {day, top:[{display,secs,me}], answered, correct}

The question is generated once per day by the AI and cached in the database. The clock starts when you first open it.
"""
import json, time, datetime, re
import db
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from auth import check_rate

SUBJECTS = ["quantitative aptitude (a tricky percentage/ratio problem)", "physics concept", "chemistry concept", "biology concept",
            "logical reasoning", "general science / current-affairs-free general knowledge", "mathematics (algebra or geometry)"]


def _ensure():
    c = db.connect("main")
    try:
        for s in ["create table if not exists daily_q(day text primary key, data text)",
                  "create table if not exists daily_ans(day text, \"user\" text, display text, started real, choice int, correct int, secs real, primary key(day, \"user\"))"]:
            c.execute(db.ddl(s))
        c.commit()
    finally:
        c.close()


def valid_q(d):
    try:
        opts = [str(x).strip() for x in d["options"]]
        a = int(d["answer"])
        return len(opts) == 4 and len(set(opts)) == 4 and 0 <= a <= 3 and len(str(d["q"]).strip()) > 8 and all(opts)
    except Exception:
        return False


def clean_name(s):
    s = re.sub(r"[<>&\"'`]", "", str(s or "")).strip()[:24]
    return s or "Student"


class AnsIn(BaseModel):
    choice: int
    display: str = ""


def build_daily_router(get_current_user, llm_json):
    r = APIRouter()
    _ensure()

    def today(): return datetime.date.today().isoformat()

    def get_q(c, day):
        row = c.execute("select data from daily_q where day=?", (day,)).fetchone()
        if row: return json.loads(row[0])
        subj = SUBJECTS[datetime.date.today().weekday() % len(SUBJECTS)]
        d = None
        for _ in range(2):
            d = llm_json('Write ONE multiple-choice question for Indian competitive-exam students on: {subj}. Moderate difficulty, solvable in under a minute, with exactly one correct option. '
                         'Return ONLY JSON: {{"q":"the question","options":["A","B","C","D"],"answer":0,"why":"2-3 line explanation","topic":"2-3 words"}} where answer is the 0-based index of the correct option.', subj=subj)
            if valid_q(d): break
            d = None
        if not d: raise HTTPException(503, "Today's challenge isn't ready. Try again in a minute.")
        d = {"q": str(d["q"]).strip()[:400], "options": [str(x).strip()[:120] for x in d["options"]], "answer": int(d["answer"]), "why": str(d.get("why", ""))[:500], "topic": str(d.get("topic", ""))[:30]}
        try:
            c.execute("insert into daily_q(day,data) values(?,?)", (day, json.dumps(d))); c.commit()
        except Exception:
            c.rollback(); row = c.execute("select data from daily_q where day=?", (day,)).fetchone(); d = json.loads(row[0])
        return d

    def rank_of(c, day, secs):
        return c.execute("select count(*) from daily_ans where day=? and correct=1 and secs<?", (day, secs)).fetchone()[0] + 1

    @r.get("/daily")
    def daily(user=Depends(get_current_user)):
        uid = str(user.get("id") or user.get("email")); day = today(); check_rate(f"daily:{uid}", 60, 3600, "requests")
        c = db.connect("main")
        try:
            q = get_q(c, day)
            row = c.execute('select started, choice, correct, secs from daily_ans where day=? and "user"=?', (day, uid)).fetchone()
            if not row:
                c.execute('insert into daily_ans(day,"user",display,started,choice,correct,secs) values(?,?,?,?,?,?,?)', (day, uid, clean_name(user.get("name")), time.time(), None, None, None)); c.commit()
                row = (time.time(), None, None, None)
            out = {"day": day, "topic": q["topic"], "q": q["q"], "options": q["options"], "done": row[1] is not None}
            if row[1] is not None:
                out["result"] = {"correct": bool(row[2]), "answer": q["answer"], "why": q["why"], "secs": row[3], "choice": row[1], "rank": rank_of(c, day, row[3]) if row[2] else None}
            return out
        finally:
            c.close()

    @r.post("/daily/answer")
    def answer(b: AnsIn, user=Depends(get_current_user)):
        uid = str(user.get("id") or user.get("email")); day = today(); check_rate(f"daily-ans:{uid}", 20, 3600, "answers")
        if not 0 <= b.choice <= 3: raise HTTPException(400, "Pick one of the 4 options.")
        c = db.connect("main")
        try:
            q = get_q(c, day)
            row = c.execute('select started, choice from daily_ans where day=? and "user"=?', (day, uid)).fetchone()
            if not row: raise HTTPException(400, "Open today's challenge first.")
            if row[1] is not None: raise HTTPException(400, "You already answered today's challenge.")
            secs = round(max(1.0, min(time.time() - row[0], 3600.0)), 1); ok = int(b.choice == q["answer"])
            c.execute('update daily_ans set display=?, choice=?, correct=?, secs=? where day=? and "user"=?', (clean_name(b.display or user.get("name")), b.choice, ok, secs, day, uid)); c.commit()
            return {"correct": bool(ok), "answer": q["answer"], "why": q["why"], "secs": secs, "rank": rank_of(c, day, secs) if ok else None}
        finally:
            c.close()

    @r.get("/daily/board")
    def board(user=Depends(get_current_user)):
        uid = str(user.get("id") or user.get("email")); day = today(); c = db.connect("main")
        try:
            rows = c.execute('select "user", display, secs from daily_ans where day=? and correct=1 order by secs limit 10', (day,)).fetchall()
            n = c.execute("select count(*) from daily_ans where day=? and choice is not null", (day,)).fetchone()[0]
            k = c.execute("select count(*) from daily_ans where day=? and correct=1", (day,)).fetchone()[0]
        finally:
            c.close()
        return {"day": day, "top": [{"display": x[1], "secs": x[2], "me": x[0] == uid} for x in rows], "answered": n, "correct": k}

    return r
