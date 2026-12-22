"""隔离临时库自检。--ai 使用模拟百炼响应，不会访问云端。"""

import os, sys, tempfile, json, io

tmp = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ.update(
    CAMP_DATA=tmp.name,
    CAMP_DB="sqlite",
    CAMP_AI=str(int("--ai" in sys.argv)),
    CAMP_HTTPS="0",
    ANONYMIZED_TELEMETRY="False",
    LANGCHAIN_TRACING_V2="false",
    LANGSMITH_TRACING="false",
)
import storage as s
import engine as e
from fastapi.testclient import TestClient
from web_api import app
from docx import Document

s.init()
import secrets
test_password = secrets.token_urlsafe(24)
s.add_user("admin", test_password, "admin")


def client(name):
    c = TestClient(app, base_url="http://localhost", headers={"x-camp": "1"})
    assert c.get("/health").status_code == 401
    assert c.post(
        "/api/login", json={"username": name, "password": test_password}
    ).is_success
    return c


if e.AI:
    os.environ.update(DASHSCOPE_API_KEY="mock", BAILIAN_BASE="https://invalid.local")

    def mock(path, **data):
        if path == "embeddings":
            return dict(
                data=[
                    dict(index=i, embedding=[1.0, 0.5, 0.1])
                    for i, x in enumerate(data["input"])
                ]
            )
        out = "测试文案 [1]"
        if "response_format" in data:
            out = json.dumps(dict(title="营灯", body="一盏营灯", tags=["早安"]))
        return dict(choices=[dict(message=dict(content=out))])

    e.request = mock
    e.initialize()
    assert e.index.count() == 6
admin = client("admin")
assert admin.get("/api/analytics").json()["total"] == 0
for role in ["editor", "reviewer"]:
    assert admin.post(
        "/api/users", json=dict(username=role, password=test_password, role=role)
    ).is_success
editor = client("editor")
reviewer = client("reviewer")
assert editor.get("/api/users").status_code == 403
assert reviewer.post("/api/task", json={}).status_code == 403
assert editor.post(
    "/api/doc", json=dict(name="新品", body="轻巧折叠伞 39.9元")
).is_success
word = Document()
word.add_paragraph("产品介绍")
f = io.BytesIO()
word.save(f)
assert (
    editor.post("/api/parse", files={"file": ("a.docx", f.getvalue())}).json()["body"]
    == "产品介绍"
)
assert editor.post("/api/parse", files={"file": ("a.exe", b"bad")}).status_code == 422
assert e.find({"title": "低于 25元，库存至少200"})["tool"] == "products"
assert len(e.find({"title": "低于 25元，库存至少200"})["refs"]) == 2
q = editor.post("/api/ask", json=dict(q="轻巧折叠伞")).json()
assert q["refs"] and reviewer.get("/api/chat").json() == []
assert editor.post("/api/ask", json=dict(q="价格呢", thread=q["thread"])).is_success
assert len(editor.get("/api/chat").json()) == 2
for i, c in enumerate(e.PROMPTS, 1):
    r = editor.post(
        "/api/task", json=dict(title="暮光营灯", channel=c, base=1 if i == 4 else None)
    )
    assert r.is_success, r.text
    d = editor.get("/api/tasks/" + str(i)).json()
    assert len(d["result"]["trace"]) == 5
    if i < 3:
        a = dict(id=i, status="已通过" if i == 1 else "已驳回", note="测试")
        assert editor.post("/api/audit", json=a).status_code == 403
        assert reviewer.post("/api/audit", json=a).is_success
        assert reviewer.post("/api/audit", json=a).status_code == 409
report = admin.get("/api/analytics").json()
assert (
    report["review_rate"] == 50
    and report["pass_rate"] == 50
    and report["rewrites"] == 1
)
assert report["ai"] == (4 if e.AI else 0)
assert admin.post("/api/users/status", json=dict(id=2, enabled=False)).is_success
assert editor.get("/health").status_code == 401
assert admin.post("/api/logout").is_success and admin.get("/health").status_code == 401
s.db.dispose()
print(
    "PASS",
    "Chroma + LangGraph (mock provider)" if e.AI else "local",
    "auth, roles, docs, chat, review, rewrite, analytics",
)
