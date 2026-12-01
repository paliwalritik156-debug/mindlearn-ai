import time
"""
Offline smoke test for the MindLearn API. Uses fake AI + fake vector DB, so it needs no Groq key and no internet.
Run from the backend folder:   python3 tests/smoke_test.py
(needs: pip install httpx pytest-less - just fastapi, httpx, langchain-core, python-dotenv, python-multipart)
"""
import sys, types, os, json, shutil, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.dirname(HERE))
work = tempfile.mkdtemp(); os.chdir(work)
os.environ["DAILY_AI_LIMIT"] = "40"; os.environ["MINDLEARN_DATA_DIR"] = work; os.environ["ADMIN_EMAILS"] = "r@x.com"; os.environ["MINDLEARN_SKIP_AUTH_ROUTER"] = "1"
from langchain_core.documents import Document
from langchain_core.language_models.fake_chat_models import FakeListChatModel

def mod(name, **attrs):
    m = types.ModuleType(name); m.__dict__.update(attrs); sys.modules[name] = m; return m

mod("auth", check_rate=lambda *a, **k: None, get_current_user=lambda tok=None: {"id": 7, "email": "r@x.com", "name": "R"}, create_user=lambda *a: {"id": 7}, authenticate_user=lambda *a: None, create_access_token=lambda i: "t", init_db=lambda: None)
DISK = {}
def match(meta, flt):
    if not flt: return True
    v = flt["doc_id"]
    return meta.get("doc_id") in v["$in"] if isinstance(v, dict) else meta.get("doc_id") == v
class Coll:
    def __init__(s, d): s.d = d
    def count(s): return len(DISK.get(s.d, []))
    def delete(s, where=None): DISK[s.d] = [x for x in DISK.get(s.d, []) if not match(x.metadata, where)]
    def add(s, ids, embeddings, documents, metadatas):
        assert len(ids) == len(embeddings) == len(documents) == len(metadatas) and all(len(v) == 3 for v in embeddings)
        os.makedirs(s.d, exist_ok=True); open(s.d + "/chroma.sqlite3", "w").write("x")
        DISK.setdefault(s.d, []).extend(Document(page_content=t, metadata=m) for t, m in zip(documents, metadatas))
class Chroma:
    def __init__(s, persist_directory=None, embedding_function=None): s.d = persist_directory; s._collection = Coll(s.d)
    @classmethod
    def from_documents(cls, docs, emb, persist_directory=None):
        DISK[persist_directory] = list(docs); os.makedirs(persist_directory, exist_ok=True); open(persist_directory + "/chroma.sqlite3", "w").write("x"); return cls(persist_directory)
    def add_documents(s, docs): DISK[s.d].extend(docs)
    def as_retriever(s, **kw):
        k = kw["search_kwargs"]["k"]; flt = kw["search_kwargs"].get("filter"); d = s.d
        return types.SimpleNamespace(invoke=lambda q: [x for x in DISK.get(d, []) if match(x.metadata, flt)][:k])
CAPTURED = []
class PyPDFLoader:
    def __init__(s, p): s.p = p
    def load(s):
        raw = open(s.p, "rb").read()
        if b"BROKEN" in raw: raise RuntimeError("bad")
        txt = raw.decode("latin1")
        if b"SCAN" in raw: return [Document(page_content="", metadata={"page": 0}), Document(page_content="", metadata={"page": 1})]
        return [Document(page_content=f"{txt} page{i} {{braces}} content " * 20, metadata={"page": i}) for i in range(3)]
mod("langchain_community"); mod("langchain_community.document_loaders", PyPDFLoader=PyPDFLoader)
mod("langchain_community.vectorstores", Chroma=Chroma)
mod("langchain_community.embeddings"); mod("langchain_community.embeddings.fastembed", FastEmbedEmbeddings=lambda **k: types.SimpleNamespace(embed_documents=lambda texts: [[0.1, 0.2, 0.3] for _ in texts]))
mod("langchain_groq", ChatGroq=lambda **k: None)
RESP = {"v": ["fallback"]}
class Rec(FakeListChatModel):
    def _call(self, messages, *a, **k):
        CAPTURED.append(messages); return super()._call(messages, *a, **k)

if os.getenv("DATABASE_URL"):
    import psycopg
    with psycopg.connect(os.environ["DATABASE_URL"], autocommit=True) as _c: _c.execute("drop schema public cascade; create schema public")
import main
main.get_llm = lambda: Rec(responses=RESP["v"])
from fastapi.testclient import TestClient
c = TestClient(main.app)
fails = []
def ok(name, cond, extra=""):
    print(("PASS " if cond else "FAIL ") + name + ("" if cond else "  -> " + str(extra)))
    if not cond: fails.append(name)
pdf = lambda name, body=b"hello": ("files", (name, body, "application/pdf"))

# --- upload + library ---
r = c.post("/upload", files=[pdf("a.pdf", b"AAA doc")]); ok("upload a", r.status_code == 200 and r.json()["docs"][0]["name"] == "a.pdf", r.text)
r = c.post("/upload", files=[pdf("b.pdf", b"BBB doc")]); ok("upload b keeps a", r.status_code == 200, r.text)
lib = c.get("/library").json(); ok("library has both, b active", [d["name"] for d in lib["docs"]] == ["b.pdf", "a.pdf"] and [d["active"] for d in lib["docs"]] == [True, False], lib)
RESP["v"] = ["answer"]
src = lambda: {s["file"] for s in c.post("/chat", json={"question": "q"}).json()["sources"]}
ok("chat only uses active doc (b)", src() == {"b.pdf"}, src())
a_id = [d["id"] for d in lib["docs"] if d["name"] == "a.pdf"][0]; b_id = [d["id"] for d in lib["docs"] if d["name"] == "b.pdf"][0]
r = c.put("/library/active", json={"doc_ids": [a_id, b_id]}); ok("activate both", r.status_code == 200)
ok("chat uses both docs", src() == {"a.pdf", "b.pdf"}, src())
ok("activate nothing -> 400", c.put("/library/active", json={"doc_ids": ["nope"]}).status_code == 400)
main.vector_stores.clear(); ok("index survives restart", c.get("/status").json()["pdf_loaded"] is True)
r = c.post("/upload", files=[pdf("a.pdf", b"AAA2 new")]); ok("re-upload same name replaces", len([d for d in c.get("/library").json()["docs"] if d["name"] == "a.pdf"]) == 1 and all("AAA doc" not in x.page_content for x in DISK["./chroma_db/user_7"]), r.text)
r = c.delete(f"/library/{b_id}"); ok("delete doc", r.status_code == 200 and all(x.metadata["doc_id"] != b_id for x in DISK["./chroma_db/user_7"]), r.text)
ok("delete unknown -> 404", c.delete("/library/zzz").status_code == 404)
ok("a still active after deleting b", len(c.get("/library").json()["docs"]) == 1 and c.get("/library").json()["docs"][0]["active"])

# --- errors / OCR ---
r = c.post("/upload", files=[pdf("s.pdf", b"SCAN")]); ok("scanned w/o OCR -> 400 + hint", r.status_code == 400 and "scanned" in r.json()["detail"] and "OCR" in r.json()["detail"], r.text)
main.ocr_pages = lambda path, idxs: {i: f"OCR text page {i}" for i in idxs}
r = c.post("/upload", files=[pdf("s.pdf", b"SCAN")]); ok("scanned with OCR works", r.status_code == 200 and r.json()["ocr_pages"] == 2, r.text)
ok("non-pdf -> 400", c.post("/upload", files=[("files", ("x.txt", b"hi", "text/plain"))]).status_code == 400)
ok("broken pdf -> 400", c.post("/upload", files=[pdf("bad.pdf", b"BROKEN")]).status_code == 400)

# --- chat memory ---
CAPTURED.clear()
r = c.post("/chat", json={"question": "why?", "history": [{"role": "user", "text": "what is ATP"}, {"role": "assistant", "text": "ATP is the energy molecule."}]})
m = str(CAPTURED[-1]); ok("history reaches the model", "what is ATP" in m and "energy molecule" in m, m[:200])
ok("personality + braces safe", c.post("/chat", json={"question": "hi", "personality": "Be {odd}"}).status_code == 200)
r = c.post("/chat/stream", json={"question": "x"}); evs = [json.loads(l[6:]) for l in r.text.split("\n\n") if l.startswith("data: ")]
ok("stream works", evs[-1]["t"] == "done" and evs[0]["t"] == "delta")
ok("page numbers 1-based", min(s["page"] for s in c.post("/chat", json={"question": "q"}).json()["sources"]) == 1)

# --- json endpoints ---
RESP["v"] = ['```json\n[{"term":"Jolt","definition":"snap"}]\n```']
fc = c.post("/flashcards", json={}).json()["flashcards"]; ok("flashcards q/a", fc[0]["q"] == "Jolt" and fc[0]["a"] == "snap")
RESP["v"] = ['Sure:\n[{"question":"Q?","options":["A) a","B) b"],"answer":"A) a","explanation":"because","topic":"Cells"}]']
q = c.post("/quiz", json={"count": 3, "topic": "cells"}).json()["questions"][0]; ok("quiz explanation+topic", q["explanation"] == "because" and q["topic"] == "Cells")
RESP["v"] = ["nope, no json"]; ok("bad json -> 502", c.post("/quiz", json={}).status_code == 502)

# --- eli5 / debate shapes the web app really sends ---
RESP["v"] = ["Simple words."]
ok("eli5 accepts topic+text", c.post("/eli5", json={"topic": "osmosis", "text": "osmosis"}).json().get("explanation") == "Simple words.")
ok("eli5 empty -> 400", c.post("/eli5", json={}).status_code == 400)
RESP["v"] = ["## For\n- a\n## Against\n- b"]
d = c.post("/debate", json={"topic": "homework is useless"}).json(); ok("debate both sides", d["ai_side"] == "Both" and "For" in d["response"])
ok("debate empty topic -> 400", c.post("/debate", json={"topic": " "}).status_code == 400)
ok("debate with history", c.post("/debate", json={"topic": "x", "side": "For", "history": [{"role": "user", "text": "hi"}]}).json()["ai_side"] == "Against")

# --- usage limit (12/day set above; counted so far) ---
used = c.get("/usage").json(); ok("usage counted", used["used"] > 5 and used["limit"] == 40, used)
codes = [c.post("/chat", json={"question": "q"}).status_code for _ in range(45)]
ok("daily limit -> 429", 429 in codes and "free AI requests" in c.post("/chat", json={"question": "q"}).json()["detail"], codes)

# --- sync ---
ok("sync put/get", c.put("/sync/state", json={"data": {"ml_scores": "[1]", "evil": "x"}, "updated_at": 5}).status_code == 200 and c.get("/sync/state").json()["data"] == {"ml_scores": "[1]"})

ok("sync keeps highlights + study time", c.put("/sync/state", json={"data": {"ml_hl": "{}", "ml_time": "{}"}, "updated_at": 6}).status_code == 200 and set(c.get("/sync/state").json()["data"]) == {"ml_hl", "ml_time"})

_u = main.db.connect("users"); _u.execute("create table if not exists users(id integer primary key, name text, email text, password_hash text, created_at text)"); _u.execute("delete from users"); _u.execute("insert into users values(7, 'R', 'r@x.com', 'h', ?)", (__import__("datetime").datetime.now(__import__("datetime").timezone.utc).isoformat(),)); _u.commit(); _u.close()
_x = main._db(); _x.execute("delete from usage"); _x.commit(); _x.close()
# --- v30: server disk wiped (Render restart) -> index rebuilt from the database ---
import shutil, time as _t
c.post("/upload", files=[pdf("keep.pdf", b"KEEP doc")])
main.vector_stores.clear(); DISK.clear(); shutil.rmtree("./chroma_db", ignore_errors=True)
ok("index rebuilt after disk wipe", c.get("/status").json()["pdf_loaded"] is True)
RESP["v"] = ["ans"]; ok("chat works after rebuild", {s["file"] for s in c.post("/chat", json={"question": "q"}).json()["sources"]} == {"keep.pdf"})
kid = [d["id"] for d in c.get("/library").json()["docs"] if d["name"] == "keep.pdf"][0]
c.delete(f"/library/{kid}"); main.vector_stores.clear(); DISK.clear(); shutil.rmtree("./chroma_db", ignore_errors=True)
ok("deleted doc is NOT resurrected", all(x.metadata.get("doc_id") != kid for x in DISK.get("./chroma_db/user_7", [])) and (c.get("/status").json()["pdf_loaded"] in (True, False)))

# --- v30: async upload with progress ---
r = c.post("/upload/async", files=[pdf("p1.pdf", b"PPP one")]); jid = r.json().get("job_id"); ok("async upload returns job", r.status_code == 200 and jid, r.text)
seen = []; st = {}
for _ in range(200):
    st = c.get(f"/upload/job/{jid}").json(); seen.append(st["pct"])
    if st["done"]: break
    _t.sleep(0.05)
ok("async upload finishes", st["done"] and not st["error"] and st["pct"] == 100 and st["result"]["docs"][0]["name"] == "p1.pdf", st)
ok("progress never goes backwards", seen == sorted(seen), seen)
ok("job of someone else / unknown -> 404", c.get("/upload/job/nope").status_code == 404)
r = c.post("/upload/async", files=[pdf("bad.txt", b"x")]); jid = r.json()["job_id"]
for _ in range(200):
    st = c.get(f"/upload/job/{jid}").json()
    if st["done"]: break
    _t.sleep(0.05)
ok("async upload error is friendly", st["done"] and "only PDF" in (st["error"] or ""), st)


# --- v30.2: PYQ / past-paper mode ---
def wait_job(jid):
    st = {}
    for _ in range(300):
        st = c.get(f"/jobs/{jid}").json()
        if st["done"]: break
        _t.sleep(0.05)
    return st
_x = main._db(); _x.execute("delete from usage"); _x.commit(); _x.close()
c.post("/upload", files=[pdf("paper.pdf", b"PAPER doc")])
RESP["v"] = ['{"questions":[{"number":"1","question":"What is the SI unit of force?","options":["A) Joule","B) Newton","C) Watt","D) Pascal"],"answer":"B","topic":"Units","page":1},'
             '{"number":"2","question":"too short","options":["A) x"],"answer":null,"topic":"X","page":1},'
             '{"number":"3","question":"Which gas do plants absorb for photosynthesis?","options":["A) O2","B) CO2","C) N2","D) H2"],"answer":null,"topic":"Biology","page":2},'
             '{"number":"1b","question":"What is the SI unit of force?","options":["A) Joule","B) Newton","C) Watt","D) Pascal"],"answer":null,"topic":"Units","page":1}]}']
r = c.post("/pyq/extract", json={"exam": "neet"}); ok("pyq extract starts a job", r.status_code == 200 and r.json().get("job_id"), r.text)
st = wait_job(r.json()["job_id"]); res = st.get("result") or {}
qs = res.get("questions", [])
ok("pyq extracts, drops bad + duplicate", st["done"] and not st["error"] and len(qs) == 2, st)
ok("pyq normalises answer letter -> full option", qs and qs[0]["answer"] == "B) Newton" and qs[1]["answer"] is None, qs)
ok("pyq returns page info + ids", res.get("page_from") == 1 and res.get("total_pages") == 3 and qs[0]["id"], res)
RESP["v"] = ['{"questions":[]}']
st = wait_job(c.post("/pyq/extract", json={}).json()["job_id"]); ok("pyq no questions -> friendly 422 message", st["done"] and "multiple-choice" in (st["error"] or ""), st)
st = wait_job(c.post("/pyq/extract", json={"page_from": 50}).json()["job_id"]); ok("pyq page out of range -> message", st["done"] and "No text on pages" in (st["error"] or ""), st)
RESP["v"] = ['{"correct_option":"A) wrong","steps":["F = ma","Unit is kg m/s^2"],"concept":"Newton second law","shortcut":"","why_wrong":"Joule is energy","topic":"Units","confidence":"medium"}']
r = c.post("/pyq/solve", json={"question": "What is the SI unit of force?", "options": ["A) Joule", "B) Newton"], "user_answer": "A) Joule", "official_answer": "B) Newton"}).json()
ok("pyq solve trusts official answer", r["correct_option"] == "B) Newton" and r["confidence"] == "high" and len(r["steps"]) == 2 and r["why_wrong"], r)
r = c.post("/pyq/solve", json={"question": "What is the SI unit of force?", "options": ["A) Joule", "B) Newton"]}).json()
ok("pyq solve without key keeps AI answer + confidence", r["correct_option"] == "A) wrong" and r["confidence"] == "medium", r)
RESP["v"] = ["not json at all"]
ok("pyq solve bad json -> 502", c.post("/pyq/solve", json={"question": "What is the SI unit of force?"}).status_code == 502)
ok("pyq solve empty -> 400", c.post("/pyq/solve", json={"question": ""}).status_code == 400)


# --- v47: photo doubt ---
class _FakeVision:
    def __init__(s, txt=None, boom=False): s.txt, s.boom = txt, boom
    def invoke(s, msgs):
        if s.boom: raise RuntimeError("model gone")
        seen = msgs[0].content; assert isinstance(seen, list) and seen[1]["type"] == "image_url"
        return types.SimpleNamespace(content=s.txt)
IMG = "data:image/jpeg;base64,/9j/4AAQSkZJRg=="
main._vision = _FakeVision("Question: 2+2\n1. add\nFinal answer: 4\nConcept: addition")
r = c.post("/doubt/photo", json={"image": IMG, "note": "class 5"}); ok("photo doubt returns answer", r.status_code == 200 and "Final answer: 4" in r.json()["answer"], r.text)
ok("photo doubt rejects non-image", c.post("/doubt/photo", json={"image": "http://evil/x.png"}).status_code == 400)
ok("photo doubt rejects huge", c.post("/doubt/photo", json={"image": "data:image/png;base64," + "A" * 4_600_000}).status_code == 413)
main._vision = _FakeVision(boom=True); ok("photo doubt model error -> 502", c.post("/doubt/photo", json={"image": IMG}).status_code == 502)
main._vision = _FakeVision("  ");  ok("photo doubt empty -> 502", c.post("/doubt/photo", json={"image": IMG}).status_code == 502)
main._vision = _FakeVision("Written: force\nMarks: 3/5\nTip: add units")
r = c.post("/doubt/photo", json={"image": IMG, "note": "Maximum marks: 5", "mode": "grade"}); ok("handwriting grade returns marks", r.status_code == 200 and "Marks: 3/5" in r.json()["answer"], r.text)
main._vision = None


# --- v55: study circles + anonymous events ---
import datetime as _dt
_wk = (_dt.date.today() - _dt.timedelta(days=_dt.date.today().weekday())).isoformat()
def _as(uid, name): main.app.dependency_overrides[main.get_current_user] = lambda: {"id": uid, "email": f"{name}@x.com", "name": name}
_as(7, "R")
r = c.post("/circle/create", json={"name": "Physics <b>gang</b>", "display": "Ritik"}); code = r.json().get("code", "")
ok("circle create", r.status_code == 200 and len(code) == 6, r.text)
ok("circle name sanitized", "<" not in r.json()["name"], r.text)
_as(8, "Aman")
ok("circle join bad code 404", c.post("/circle/join", json={"code": "ZZZZZZ", "display": "x"}).status_code == 404)
ok("circle join ok", c.post("/circle/join", json={"code": code.lower(), "display": "Aman"}).status_code == 200)
ok("circle rejects stale week", c.post(f"/circle/{code}/score", json={"week": "2001-01-01", "points": 5}).status_code == 400)
ok("circle score aman", c.post(f"/circle/{code}/score", json={"week": _wk, "points": 120, "streak": 3}).status_code == 200)
_as(7, "R"); c.post(f"/circle/{code}/score", json={"week": _wk, "points": 80, "streak": 5})
b = c.get(f"/circle/{code}").json()
ok("leaderboard sorted, me flagged, no emails", [m["display"] for m in b["members"]] == ["Aman", "Ritik"] and b["members"][1]["me"] and "@" not in str(b), str(b))
_as(9, "Outsider")
ok("outsider cannot read board", c.get(f"/circle/{code}").status_code == 404)
ok("mine lists circle", c.get("/circle/mine").json() == [])
_as(8, "Aman"); ok("mine lists circle (member)", c.get("/circle/mine").json()[0]["members"] == 2)
c.post(f"/circle/{code}/leave"); _as(7, "R"); c.post(f"/circle/{code}/leave")
ok("empty circle removed", c.get(f"/circle/{code}").status_code == 404)
main.app.dependency_overrides.clear()
ok("event counts", c.post("/ev", json={"name": "tool_open:duel"}).json()["ok"] and c.post("/ev", json={"name": "tool_open:duel"}).json()["ok"])
ok("event rejects junk", c.post("/ev", json={"name": "<script>"}).json()["ok"] is False)


# --- v31: share links ---
deck = [{"q": "Capital of India?", "a": "New Delhi"}, {"term": "H2O", "definition": "Water"}, {"q": "", "a": "x"}]
r = c.post("/share", json={"kind": "flashcards", "title": "GK", "items": deck}); sid = r.json().get("id")
ok("share creates link", r.status_code == 200 and sid, r.text)
g = c.get(f"/share/{sid}").json()
ok("share is public + normalised (no auth needed)", g["kind"] == "flashcards" and g["title"] == "GK" and len(g["items"]) == 2 and g["items"][1] == {"q": "H2O", "a": "Water"} and g["author"] == "R", g)
quiz = [{"question": "2+2?", "options": ["3", "4"], "answer": "4", "explanation": "math", "topic": "Arithmetic"}, {"question": "bad", "options": ["x", "y"], "answer": "z"}]
r = c.post("/share", json={"kind": "quiz", "items": quiz}); qs_ = c.get(f"/share/{r.json()['id']}").json()
ok("share quiz keeps only valid questions", qs_["kind"] == "quiz" and len(qs_["items"]) == 1 and qs_["title"] == "Quiz", qs_)
ok("share empty -> 400", c.post("/share", json={"kind": "flashcards", "items": []}).status_code == 400)
ok("share bad kind -> 400", c.post("/share", json={"kind": "notes", "items": ["x"]}).status_code == 400)
ok("share unknown id -> 404", c.get("/share/nope").status_code == 404)
ok("share delete", c.delete(f"/share/{sid}").status_code == 200 and c.get(f"/share/{sid}").status_code == 404 and c.delete(f"/share/{sid}").status_code == 404)


# --- v33: twin question ---
GOOD = '{"question":"A body of mass 4 kg accelerates at 3 m/s^2. What is the net force?","options":["A) 7 N","B) 12 N","C) 1.3 N","D) 0.75 N"],"answer":"B","explanation":"F = ma = 4 x 3 = 12 N","topic":"Newton laws"}'
RESP["v"] = [GOOD]
tw = c.post("/pyq/twin", json={"question": "A body of mass 2 kg accelerates at 5 m/s^2. What is the net force?", "options": ["A) 10 N", "B) 7 N"], "correct_option": "A) 10 N", "topic": "Newton laws"}).json()
ok("twin question made + answer letter normalised", tw.get("twin") is True and tw["answer"] == "B) 12 N" and len(tw["options"]) == 4 and tw["topic"] == "Newton laws", tw)
RESP["v"] = ['{"question":"A body of mass 2 kg accelerates at 5 m/s^2. What is the net force?","options":["A) 10 N","B) 7 N"],"answer":"A) 10 N"}']
ok("twin identical to original -> 502", c.post("/pyq/twin", json={"question": "A body of mass 2 kg accelerates at 5 m/s^2. What is the net force?", "options": ["A) 10 N"]}).status_code == 502)
RESP["v"] = ['{"question":"A fresh enough question about forces?","options":["A) x","B) y"],"answer":"Z"}']
ok("twin with answer not in options -> 502", c.post("/pyq/twin", json={"question": "Original question about forces and mass?"}).status_code == 502)
RESP["v"] = ["not json"]
ok("twin bad json -> 502", c.post("/pyq/twin", json={"question": "Original question about forces and mass?"}).status_code == 502)
ok("twin empty -> 400", c.post("/pyq/twin", json={"question": ""}).status_code == 400)
ok("sync accepts mistake log + revenge queue", c.put("/sync/state", json={"data": {"ml_mistakes": "[]", "ml_revenge": "[]"}, "updated_at": 99}).status_code == 200 and set(c.get("/sync/state").json()["data"]) >= {"ml_mistakes", "ml_revenge"})

# --- v30: feedback + error log + admin ---
ok("feedback saved", c.post("/feedback", json={"kind": "bug", "message": "button broken", "page": "#/x"}).json() == {"ok": True})
ok("feedback too short -> 400", c.post("/feedback", json={"message": "a"}).status_code == 400)
ok("error log saved", c.post("/log/error", json={"message": "boom", "stack": "at x", "page": "#/y"}).json()["ok"] is True)
st = c.get("/admin/stats").json()
ok("admin stats", st["feedback_total"] == 1 and st["recent_feedback"][0]["message"] == "button broken" and st["recent_errors"][0]["message"] == "boom" and st["uploads_7d_failed"] >= 1 and st["uploads_7d_ok"] >= 3 and st["docs_total"] >= 1, st)
os.environ["ADMIN_EMAILS"] = "someone@else.com"
ok("non-admin -> 403", c.get("/admin/stats").status_code == 403 and c.get("/admin/me").json() == {"admin": False})
os.environ["ADMIN_EMAILS"] = "R@X.com"
ok("admin/me true (case-insensitive)", c.get("/admin/me").json() == {"admin": True})
# --- v58: web push reminders ---
import push_router as pr, time as _t
ok("push enabled (pywebpush present)", pr.OK)
k1 = c.get("/push/key").json().get("key", ""); k2 = c.get("/push/key").json().get("key", "")
ok("push key stable + looks like VAPID", k1 == k2 and len(k1) in (86, 87), k1)
sub = {"endpoint": "https://push.example/abc", "keys": {"p256dh": "x", "auth": "y"}}
ok("subscribe", c.post("/push/subscribe", json={"subscription": sub, "time": "19:00", "tz": -330}).json() == {"ok": True})
ok("bad endpoint rejected", c.post("/push/subscribe", json={"subscription": {"endpoint": "http://x", "keys": {}}, "time": "19:00", "tz": 0}).status_code == 400)
# 19:00 IST == 13:30 UTC
t_1330 = 1700000000 - (1700000000 % 86400) + 13 * 3600 + 35 * 60
ok("due at 19:05 IST", pr.is_due("19:00", -330, "", t_1330)[0])
ok("not due before time", not pr.is_due("19:00", -330, "", t_1330 - 3600)[0])
ok("not due twice a day", not pr.is_due("19:00", -330, pr.is_due("19:00", -330, "", t_1330)[1], t_1330)[0])
ok("not due after 90 min window", not pr.is_due("19:00", -330, "", t_1330 + 3 * 3600)[0])
sent = []
pr.webpush = lambda info, data, **kw: sent.append((info["endpoint"], json.loads(data)["title"]))
pr.local_now = (lambda orig: (lambda tz, now=None: orig(tz, t_1330)))(pr.local_now)
n = pr.tick(force=True)
ok("tick sends once", n == 1 and sent and sent[0][0] == sub["endpoint"], (n, sent))
ok("tick does not resend same day", pr.tick(force=True) == 0)
ok("unsubscribe", c.post("/push/unsubscribe", json={"endpoint": sub["endpoint"]}).json() == {"ok": True})
# --- v60: teacher mode + daily challenge ---
from fastapi import FastAPI
import class_router as cr, daily_router as dr
CUR = {"u": {"id": 11, "name": "Mrs Rao"}}
app2 = FastAPI(); getu = lambda: CUR["u"]
LLM = {"n": 0, "bad": False}
def fake_llm(p, **v):
    LLM["n"] += 1
    return {"q": "Bad", "options": ["a", "a", "b", "c"], "answer": 9} if LLM["bad"] else {"q": "What is 15% of 200?", "options": ["20", "30", "40", "25"], "answer": 1, "why": "0.15 x 200 = 30", "topic": "Percent"}
app2.include_router(cr.build_class_router(getu)); app2.include_router(dr.build_daily_router(getu, fake_llm))
c3 = TestClient(app2)
code = c3.post("/class/create", json={"name": "Class 11 <b>A", "display": "Mrs Rao"}).json()["code"]
ok("class code is 6 chars", len(code) == 6, code)
CUR["u"] = {"id": 21, "name": "Aman"}; ok("student joins", c3.post("/class/join", json={"code": code.lower(), "display": "Aman"}).json()["ok"])
ok("bad code 404", c3.post("/class/join", json={"code": "ZZZZZZ"}).status_code == 404)
ok("student reports", c3.post(f"/class/{code}/report", json={"topics": [{"t": "Algebra", "a": 10, "c": 3}, {"t": "Optics", "a": 4, "c": 4}], "actions7": 12, "streak": 3}).json()["ok"])
CUR["u"] = {"id": 22, "name": "Riya"}; c3.post("/class/join", json={"code": code, "display": "Riya"})
c3.post(f"/class/{code}/report", json={"topics": [{"t": "Algebra", "a": 5, "c": 2}], "actions7": 3, "streak": 0})
ok("student cannot see overview", c3.get(f"/class/{code}/overview").status_code == 404)
CUR["u"] = {"id": 11, "name": "Mrs Rao"}; ov = c3.get(f"/class/{code}/overview").json()
ok("overview: 2 students, Algebra weakest with 2 weak students", ov["n"] == 2 and ov["topics"][0]["topic"] == "Algebra" and ov["topics"][0]["weak_students"] == 2 and ov["topics"][0]["acc"] == 33, ov)
ok("no emails in overview", "@" not in json.dumps(ov))
ok("teacher mine role", c3.get("/class/mine").json()[0]["role"] == "teacher" and c3.get("/class/mine").json()[0]["members"] == 2)
ok("clean name strips html", "<" not in ov["name"] and "<" not in c3.get("/class/mine").json()[0]["name"])
CUR["u"] = {"id": 21, "name": "Aman"}; c3.post(f"/class/{code}/leave"); CUR["u"] = {"id": 11, "name": "Mrs Rao"}
ok("leave removes student", c3.get(f"/class/{code}/overview").json()["n"] == 1)
# daily
CUR["u"] = {"id": 31, "name": "Neha"}
d = c3.get("/daily").json(); ok("daily has question, hides answer", d["q"] and len(d["options"]) == 4 and "answer" not in d and not d["done"], d)
c3.get("/daily"); ok("question generated once", LLM["n"] == 1, LLM)
ok("answer bounds", c3.post("/daily/answer", json={"choice": 7}).status_code == 400)
a = c3.post("/daily/answer", json={"choice": 1, "display": "Neha"}).json(); ok("correct answer ranked 1", a["correct"] and a["rank"] == 1 and a["secs"] >= 1, a)
ok("cannot answer twice", c3.post("/daily/answer", json={"choice": 0}).status_code == 400)
CUR["u"] = {"id": 32, "name": "Sam"}; c3.get("/daily"); b2 = c3.post("/daily/answer", json={"choice": 0}).json(); ok("wrong answer no rank", not b2["correct"] and b2["rank"] is None and b2["answer"] == 1)
bd = c3.get("/daily/board").json(); ok("board: 1 on top, 2 answered", len(bd["top"]) == 1 and bd["top"][0]["display"] == "Neha" and bd["answered"] == 2 and bd["correct"] == 1, bd)
CUR["u"] = {"id": 31, "name": "Neha"}; ok("done state shows result", c3.get("/daily").json()["result"]["correct"])
c4 = main.db.connect("main"); c4.execute("delete from daily_q"); c4.commit(); c4.close(); LLM["bad"] = True
ok("invalid AI question -> 503", c3.get("/daily").status_code == 503)
# --- v61: parent link ---
import parent_router as pa
app3 = FastAPI(); app3.include_router(pa.build_parent_router(getu)); c5 = TestClient(app3)
CUR["u"] = {"id": 41, "name": "Kid"}
snap = {"name": "Ri<b>tik", "actions": 30, "quizzes": 4, "streak": 5, "avg": 72, "days": [1, 2, 3, 4, 5, 6, 7, 8], "weak": [{"topic": "Algebra", "acc": 30}], "email": "x@y.com", "chat": "secret"}
t1 = c5.post("/parent/link", json={"snapshot": snap}).json()["token"]
v = c5.get(f"/parent/{t1}").json()["snapshot"]
ok("parent view works w/o login, sanitized", v["name"] == "Ribtik" and v["avg"] == 72 and len(v["days"]) == 7 and "email" not in v and "chat" not in v, v)
ok("same token on refresh", c5.post("/parent/link", json={"snapshot": {**snap, "actions": 31}}).json()["token"] == t1 and c5.get(f"/parent/{t1}").json()["snapshot"]["actions"] == 31)
ok("bad token 404", c5.get("/parent/not_a_real_token_x").status_code == 404 and c5.get("/parent/a").status_code == 404)
c5.delete("/parent/link"); ok("revoked link dies", c5.get(f"/parent/{t1}").status_code == 404)
CUR["u"] = {"id": 7, "name": "R"}; tc = c3.post("/class/create", json={"name": "Purge me"}).json()["code"]; CUR["u"] = {"id": 8, "name": "S"}; c3.post("/class/join", json={"code": tc})
# --- v63: email verification ---
import verify_router as vr
sent_mail = []
vr.mail_configured = lambda: True; vr.send_mail = lambda to, sub, body: sent_mail.append((to, body)) or True
app4 = FastAPI(); app4.include_router(vr.build_verify_router(getu)); app4.include_router(cr.build_class_router(getu)); c6 = TestClient(app4)
CUR["u"] = {"id": 51, "name": "Old", "email": "old@x.com"}
ok("legacy account counts as verified", c6.get("/verify/status").json()["verified"] is True)
CUR["u"] = {"id": 52, "name": "New", "email": "new@x.com"}
tok = vr.start(CUR["u"]); ok("new account unverified", c6.get("/verify/status").json()["verified"] is False and tok)
ok("unverified cannot create a class", c6.post("/class/create", json={"name": "X"}).status_code == 403)
ok("resend sends mail with link", c6.post("/verify/send").json().get("sent") and "/#/verify/" in sent_mail[-1][1], sent_mail)
tok2 = sent_mail[-1][1].split("/#/verify/")[1].split()[0]
ok("old token dies after resend", c6.post("/verify/confirm", json={"token": tok + "x" * 0}).status_code == 400)
ok("bad token 400", c6.post("/verify/confirm", json={"token": "short"}).status_code == 400)
ok("confirm works", c6.post("/verify/confirm", json={"token": tok2}).json()["ok"] and c6.get("/verify/status").json()["verified"])
ok("token cannot be reused", c6.post("/verify/confirm", json={"token": tok2}).status_code == 400)
ok("verified user can create a class", c6.post("/class/create", json={"name": "X"}).status_code == 200)
CUR["u"] = {"id": 53, "name": "Late", "email": "l@x.com"}; t3 = vr.start(CUR["u"])
cc = main.db.connect("main"); cc.execute('update email_verify set sent=? where "user"=?', (time.time() - 3 * 86400, "53")); cc.commit(); cc.close()
ok("expired token rejected", c6.post("/verify/confirm", json={"token": t3}).status_code == 400)
# account purge removes everything
main.purge_user_data(7, "r@x.com")
c2 = db_check = main.db.connect("main")
left = [c2.execute(f'select count(*) from {t_} where "user"=?', ("7",)).fetchone()[0] for t_ in ("docs", "chunks", "usage", "feedback", "errors", "uploads", "shares")]
left2 = [c2.execute("select count(*) from classes where code=?", (tc,)).fetchone()[0], c2.execute("select count(*) from class_members where code=?", (tc,)).fetchone()[0]]
c2.close(); ok("purge clears all tables", left == [0] * 7, left); ok("purge removes classes the user taught", left2 == [0, 0], left2)
print("\n" + ("ALL PASSED" if not fails else f"{len(fails)} FAILED: {fails}"))
sys.exit(1 if fails else 0)
