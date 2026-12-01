"""
Teacher mode: a teacher creates a class code, students join, the teacher sees which topics the class is weak in.

  POST /class/create        {name, display}            -> {code}        (caller becomes the teacher)
  POST /class/join          {code, display}            -> {ok, name}
  GET  /class/mine                                      -> [{code,name,role,members}]
  POST /class/{code}/report {topics:[{t,a,c}], actions7, streak}   (student's browser shares per-topic attempts/correct)
  GET  /class/{code}/overview                           -> teacher only: topics heatmap + student rows
  POST /class/{code}/leave                              (students) / owner leaving deletes the class

Consent: students are told exactly what is shared (display name, per-topic accuracy, weekly activity count, streak).
Emails and answers/content are never shared. Numbers are reported by the student's browser (not tamper-proof).
"""
import json, re, time, secrets
import db
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import List
from auth import check_rate

MAX_STUDENTS = 80
MAX_CLASSES_OWNED = 5
MAX_CLASSES_JOINED = 5
CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
WEAK_ACC, WEAK_MIN = 60, 2


def _ensure():
    c = db.connect("main")
    try:
        for s in [
            "create table if not exists classes(code text primary key, name text, owner text, created real)",
            "create table if not exists class_members(code text, \"user\" text, display text, role text, topics text, actions7 int, streak int, updated real, joined real, primary key(code, \"user\"))",
        ]:
            c.execute(db.ddl(s))
        c.commit()
    finally:
        c.close()


def _uid(u): return str(u.get("id") or u.get("email"))
def _name(s, d="Student"):
    s = re.sub(r"[<>&\"'`]", "", str(s or "")).strip()[:24]
    return s or d


class CreateIn(BaseModel):
    name: str
    display: str = ""

class JoinIn(BaseModel):
    code: str
    display: str = ""

class Topic(BaseModel):
    t: str
    a: int
    c: int

class ReportIn(BaseModel):
    topics: List[Topic] = []
    actions7: int = 0
    streak: int = 0


def aggregate(rows):
    """rows: [(display, topics_json, actions7, streak, updated)] -> (topics, students).
    topics: [{topic, attempts, acc, weak_students, students}] weakest first."""
    topics, students = {}, []
    for display, tj, act, streak, upd in rows:
        try: tl = json.loads(tj or "[]")
        except Exception: tl = []
        tot_a = sum(int(x.get("a", 0)) for x in tl); tot_c = sum(int(x.get("c", 0)) for x in tl)
        students.append({"display": display, "attempts": tot_a, "acc": round(tot_c / tot_a * 100) if tot_a else None, "actions7": int(act or 0), "streak": int(streak or 0), "updated": upd})
        for x in tl:
            k = str(x.get("t", "General"))[:40]; a = int(x.get("a", 0)); cc = int(x.get("c", 0))
            m = topics.setdefault(k, {"topic": k, "attempts": 0, "correct": 0, "weak_students": 0, "students": 0})
            m["attempts"] += a; m["correct"] += cc; m["students"] += 1
            if a >= WEAK_MIN and cc / max(a, 1) * 100 < WEAK_ACC: m["weak_students"] += 1
    out = [{"topic": m["topic"], "attempts": m["attempts"], "acc": round(m["correct"] / m["attempts"] * 100) if m["attempts"] else None,
            "weak_students": m["weak_students"], "students": m["students"]} for m in topics.values() if m["attempts"] > 0]
    out.sort(key=lambda x: (x["acc"], -x["attempts"]))
    students.sort(key=lambda s: (s["acc"] is None, s["acc"] if s["acc"] is not None else 0))
    return out[:30], students


def build_class_router(get_current_user):
    r = APIRouter()
    _ensure()

    @r.post("/class/create")
    def create(b: CreateIn, user=Depends(get_current_user)):
        uid = _uid(user); check_rate(f"class-create:{uid}", 10, 3600, "classes created")
        try:
            from verify_router import is_verified
            if not is_verified(user.get("id")): raise HTTPException(403, "Please verify your email first (check your inbox, or tap Resend on the dashboard).")
        except HTTPException:
            raise
        except Exception:
            pass
        name = _name(b.name, "My class"); c = db.connect("main")
        try:
            if c.execute('select count(*) from class_members where "user"=? and role=\'teacher\'', (uid,)).fetchone()[0] >= MAX_CLASSES_OWNED:
                raise HTTPException(400, f"You can teach at most {MAX_CLASSES_OWNED} classes.")
            for _ in range(10):
                code = "".join(secrets.choice(CODE_CHARS) for _ in range(6))
                if not c.execute("select 1 from classes where code=?", (code,)).fetchone(): break
            now = time.time()
            c.execute("insert into classes(code,name,owner,created) values(?,?,?,?)", (code, name, uid, now))
            c.execute('insert into class_members(code,"user",display,role,topics,actions7,streak,updated,joined) values(?,?,?,?,?,?,?,?,?)',
                      (code, uid, _name(b.display or user.get("name"), "Teacher"), "teacher", "[]", 0, 0, now, now))
            c.commit()
        finally:
            c.close()
        return {"code": code, "name": name}

    @r.post("/class/join")
    def join(b: JoinIn, user=Depends(get_current_user)):
        uid = _uid(user); check_rate(f"class-join:{uid}", 30, 3600, "join attempts")
        code = re.sub(r"[^A-Za-z0-9]", "", b.code).upper()[:6]; c = db.connect("main")
        try:
            row = c.execute("select name from classes where code=?", (code,)).fetchone()
            if not row: raise HTTPException(404, "No class with that code. Check it and try again.")
            if c.execute('select 1 from class_members where code=? and "user"=?', (code, uid)).fetchone():
                return {"ok": True, "name": row[0], "already": True}
            if c.execute("select count(*) from class_members where code=?", (code,)).fetchone()[0] >= MAX_STUDENTS:
                raise HTTPException(400, "This class is full.")
            if c.execute('select count(*) from class_members where "user"=? and role=\'student\'', (uid,)).fetchone()[0] >= MAX_CLASSES_JOINED:
                raise HTTPException(400, f"You can join at most {MAX_CLASSES_JOINED} classes.")
            now = time.time()
            c.execute('insert into class_members(code,"user",display,role,topics,actions7,streak,updated,joined) values(?,?,?,?,?,?,?,?,?)',
                      (code, uid, _name(b.display or user.get("name")), "student", "[]", 0, 0, now, now))
            c.commit()
        finally:
            c.close()
        return {"ok": True, "name": row[0]}

    @r.get("/class/mine")
    def mine(user=Depends(get_current_user)):
        uid = _uid(user); c = db.connect("main")
        try:
            rows = c.execute('select c.code, c.name, m.role, (select count(*) from class_members x where x.code=c.code and x.role=\'student\') from classes c join class_members m on m.code=c.code where m."user"=? order by m.joined', (uid,)).fetchall()
        finally:
            c.close()
        return [{"code": x[0], "name": x[1], "role": x[2], "members": x[3]} for x in rows]

    @r.post("/class/{code}/report")
    def report(code: str, b: ReportIn, user=Depends(get_current_user)):
        uid = _uid(user); code = code.upper()[:6]; check_rate(f"class-report:{uid}", 120, 3600, "updates")
        tl = [{"t": _name(t.t, "General")[:40], "a": max(0, min(t.a, 10000)), "c": max(0, min(t.c, t.a, 10000))} for t in b.topics[:30]]
        c = db.connect("main")
        try:
            c.execute('update class_members set topics=?, actions7=?, streak=?, updated=? where code=? and "user"=? and role=\'student\'',
                      (json.dumps(tl), max(0, min(b.actions7, 100000)), max(0, min(b.streak, 3650)), time.time(), code, uid))
            c.commit()
        finally:
            c.close()
        return {"ok": True}

    @r.get("/class/{code}/overview")
    def overview(code: str, user=Depends(get_current_user)):
        uid = _uid(user); code = code.upper()[:6]; c = db.connect("main")
        try:
            row = c.execute("select name, owner from classes where code=?", (code,)).fetchone()
            if not row or row[1] != uid: raise HTTPException(404, "Class not found.")
            rows = c.execute("select display, topics, actions7, streak, updated from class_members where code=? and role='student'", (code,)).fetchall()
        finally:
            c.close()
        topics, students = aggregate(rows)
        return {"name": row[0], "code": code, "students": students, "topics": topics, "n": len(students)}

    @r.post("/class/{code}/leave")
    def leave(code: str, user=Depends(get_current_user)):
        uid = _uid(user); code = code.upper()[:6]; c = db.connect("main")
        try:
            row = c.execute("select owner from classes where code=?", (code,)).fetchone()
            if row and row[0] == uid:
                c.execute("delete from class_members where code=?", (code,)); c.execute("delete from classes where code=?", (code,))
            else:
                c.execute('delete from class_members where code=? and "user"=?', (code, uid))
            c.commit()
        finally:
            c.close()
        return {"ok": True}

    return r
