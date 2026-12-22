"""篝火 · 品牌营销平台 · 单进程 FastAPI 服务"""

import os, secrets, threading, time, json, re
from uuid import uuid4
from collections import defaultdict
from typing import Literal
from fastapi import FastAPI, Request, Response, HTTPException, UploadFile, Query
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel, Field, ConfigDict
from sqlalchemy.exc import SQLAlchemyError
from storage import ROOT, read, write, dump, now, verify, add_user, catalog, remote
from analytics import task_report
import engine as e
from files import parse

app = FastAPI(title="篝火 · 品牌营销平台", version="2.3", redoc_url=None)
secure = os.getenv("CAMP_HTTPS") == "1"
hosts = ["127.0.0.1", "localhost"] + (
    [os.environ["CAMP_DOMAIN"]] if os.getenv("CAMP_DOMAIN") else []
)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=hosts)
app.mount("/static", StaticFiles(directory=ROOT / "static"))
sessions = {}
attempts = defaultdict(list)
lock = threading.Lock()
auth_lock = threading.Lock()
cookie = "camp_sid"


def fail(code, reason):
    return JSONResponse({"detail": reason}, status_code=code)


@app.middleware("http")
async def guard(req: Request, call_next):
    path = req.url.path
    if req.method not in ("HEAD", "GET"):
        origin = req.headers.get("origin")
        if (
            origin
            and origin != ("https" if secure else "http") + "://" + req.headers["host"]
        ):
            return fail(403, "请从同一站点提交")
        if req.headers.get("x-camp") != "1" and not (
            origin
            and (
                req.headers.get("content-type", "").startswith("application/json")
                or path == "/api/parse"
            )
        ):
            return fail(403, "请从本站提交")
        if (
            not req.headers.get("content-length", "0").isdigit()
            or int(req.headers.get("content-length", "0")) > 5500000
        ):
            return fail(413, "文件超过限制")
    if path not in ("/", "/api/login", "/favicon.ico") and not path.startswith(
        "/static/"
    ):
        uid, expiry = sessions.get(req.cookies.get(cookie), (None, 0))
        if not uid or time.time() > expiry:
            return fail(401, "请先登录")
        try:
            users = read(
                "SELECT id,username,role FROM camp_users WHERE id=:i AND enabled=1",
                i=uid,
            )
        except SQLAlchemyError:
            return fail(503, "数据库不可用，请检查隧道")
        if not users:
            return fail(401, "账号已停用")
        req.state.user = users[0]
        role = users[0]["role"]
        if role != "admin":
            if path.startswith(("/api/users", "/docs", "/openapi")):
                return fail(403, "需要管理员权限")
            if path.rstrip("/") == "/api/audit" and role != "reviewer":
                return fail(403, "需要审批权限")
            if (
                path.rstrip("/") in ("/api/task", "/api/doc", "/api/parse")
                and role != "editor"
            ):
                return fail(403, "需要营销权限")
    out = await call_next(req)
    out.headers.update(
        {
            "Cache-Control": "no-store",
            "X-Frame-Options": "DENY",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "no-referrer",
        }
    )
    if not path.startswith("/docs"):
        out.headers["Content-Security-Policy"] = (
            "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"
        )
    return out


@app.exception_handler(SQLAlchemyError)
async def db_err(req, exc):
    return fail(503, "数据库异常，请检查 SSH 隧道、权限或数据库服务。")


from fastapi.exceptions import RequestValidationError


@app.exception_handler(RequestValidationError)
async def validation(req, exc):
    return fail(422, "输入格式或长度错误，请检查 " + str(exc.errors()[0]["loc"][-1]))


class Login(BaseModel):
    username: str = Field(max_length=48)
    password: str = Field(max_length=128)


class Account(Login):
    role: Literal["editor", "reviewer", "admin"]


class Toggle(BaseModel):
    id: int
    enabled: bool


class Form(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")


class Doc(Form):
    name: str = Field(min_length=1, max_length=100)
    body: str = Field(min_length=1, max_length=12000)


class Question(Form):
    q: str = Field(min_length=1, max_length=300)
    thread: str = Field(default="", pattern="^([0-9a-f]{32})?$")


class Task(Form):
    title: str = Field(min_length=1, max_length=100)
    channel: Literal["小红书", "短视频", "广告", "公众号"]
    brief: str = Field(default="", max_length=1200)
    base: int | None = None


class Audit(Form):
    id: int
    status: Literal["已通过", "已驳回"]
    note: str = Field(min_length=1, max_length=400)


@app.get("/")
def home():
    return FileResponse(ROOT / "index.html")


@app.post("/api/login")
def login(data: Login, req: Request, res: Response):
    host = req.client.host
    with auth_lock:
        t = time.time()
        attempts[host] = [v for v in attempts[host] if t - v < 300]
        if len(attempts[host]) >= 10:
            raise HTTPException(429, "尝试次数过多，请稍后再试")
        uid = verify(data.username, data.password)
        if not uid:
            attempts[host].append(t)
            raise HTTPException(401, "账号或密码错误，或账号已停用")
        attempts.pop(host, None)
        for sid, (_, expiry) in list(sessions.items()):
            if expiry < t:
                sessions.pop(sid, None)
        sessions.pop(req.cookies.get(cookie), None)
        sid = secrets.token_urlsafe(32)
        sessions[sid] = (uid, t + 28800)
        res.set_cookie(
            cookie, sid, max_age=28800, httponly=True, samesite="strict", secure=secure
        )
    return {"ok": True}


@app.post("/api/logout")
def logout(req: Request, res: Response):
    sessions.pop(req.cookies.get(cookie), None)
    res.delete_cookie(cookie)
    return {"ok": True}


@app.get("/api/users")
def users():
    return read("SELECT id,username,role,enabled,created FROM camp_users ORDER BY id")


@app.post("/api/users")
def create(data: Account):
    add_user(data.username, data.password, data.role)
    return {"ok": True}


@app.post("/api/users/status")
def toggle(data: Toggle, req: Request):
    if data.id == req.state.user["id"]:
        raise HTTPException(409, "不能停用自己")
    with auth_lock:
        write(
            "UPDATE camp_users SET enabled=:e WHERE id=:i",
            e=int(data.enabled),
            i=data.id,
        )
        for k, (u, _) in list(sessions.items()):
            if u == data.id:
                sessions.pop(k, None)
    return {"ok": True}


@app.get("/health")
def health():
    products, old = catalog()
    return dict(
        status="ok",
        release="2.3",
        database="mariadb" if remote else "sqlite",
        agent=e.flow is not None,
        chunks=e.index.count() if e.index is not None else None,
        products=len(products),
        history=len(old),
        model=e.MODEL if e.AI else "本地模板",
    )


@app.get("/api/products")
def products():
    p, h = catalog()
    return dict(items=p, history=h, total=len(p))


@app.post("/api/state")
def state(req: Request):
    return dict(
        user=req.state.user,
        health=health(),
        prompts=e.PROMPTS,
        docs=read(
            "SELECT id,name,length(body) AS size FROM docs WHERE id NOT IN (SELECT doc_id FROM camp_removed WHERE doc_id IS NOT NULL) ORDER BY id DESC"
        ),
        tasks=read(
            "SELECT id,title,channel,status,created FROM tasks WHERE id NOT IN (SELECT task_id FROM camp_removed WHERE task_id IS NOT NULL) ORDER BY id DESC"
        ),
    )


@app.post("/api/parse")
def preview(file: UploadFile):
    return dict(body=parse(file.filename or "", file.file.read(5242881)))


@app.post("/api/doc")
def doc(d: Doc):
    with lock:
        if read(
            "SELECT id FROM docs WHERE id NOT IN (SELECT doc_id FROM camp_removed WHERE doc_id IS NOT NULL) AND name=:n",
            n=d.name,
        ):
            raise HTTPException(409, "同名资料已存在，请修改名称")
        i = write(
            "INSERT INTO docs(name,body) VALUES(:name,:body)", **d.model_dump()
        ).lastrowid
        try:
            if e.AI:
                e.sync(e.chunks())
        except Exception:
            return {"id": i, "warning": "已保存，向量同步未完成，下次检索将重试。"}
    return {"id": i}


@app.get("/api/docs/{i}")
def detail_doc(i: int):
    row = read(
        "SELECT name,body FROM docs WHERE id NOT IN (SELECT doc_id FROM camp_removed WHERE doc_id IS NOT NULL) AND id=:i",
        i=i,
    )
    if not row:
        raise HTTPException(404, "资料不存在")
    return row[0]


@app.get("/api/chat")
def chat(req: Request):
    return read(
        "SELECT thread,question,answer,refs,created FROM camp_chat WHERE uid=:u ORDER BY id DESC LIMIT 100",
        u=req.state.user["id"],
    )[::-1]


@app.post("/api/search")
def search(d: Question):
    with lock:
        return dict(refs=e.retrieve(d.q))


@app.post("/api/ask")
def ask(d: Question, req: Request):
    uid = req.state.user["id"]
    thread = d.thread or uuid4().hex
    with lock:
        history = read(
            "SELECT question,answer FROM camp_chat WHERE uid=:u AND thread=:t ORDER BY id DESC LIMIT 3",
            u=uid,
            t=thread,
        )[::-1]
        a, refs = e.answer(d.q, history)
        write(
            "INSERT INTO camp_chat(uid,thread,question,answer,refs,created) VALUES(:u,:t,:q,:a,:r,:dt)",
            u=uid,
            t=thread,
            q=d.q,
            a=a,
            r=dump(refs),
            dt=now(),
        )
    return dict(thread=thread, answer=a, refs=refs)


@app.get("/api/tasks")
def tasks(
    status: str = "", limit: int = Query(30, ge=1, le=100), offset: int = Query(0, ge=0)
):
    return read(
        "SELECT id,title,channel,status,created,note FROM tasks WHERE id NOT IN (SELECT task_id FROM camp_removed WHERE task_id IS NOT NULL) AND (:s='' OR status=:s) ORDER BY id DESC LIMIT :l OFFSET :o",
        s=status,
        l=limit,
        o=offset,
    )


@app.get("/api/tasks/{task_id}")
def detail(task_id: int):
    matches = read(
        "SELECT * FROM tasks WHERE id NOT IN (SELECT task_id FROM camp_removed WHERE task_id IS NOT NULL) AND id=:i",
        i=task_id,
    )
    if not matches:
        raise HTTPException(404, "任务不存在")
    row = matches[0]
    row["result"] = json.loads(row["result"])
    return row


@app.post("/api/task")
def task(data: Task, req: Request):
    s = data.model_dump()
    s["brief"] = s["brief"] or e.PROMPTS[data.channel]
    s["previous"] = ""
    if data.base:
        old = detail(data.base)
        s["previous"] = (
            old["result"].get("copy", "") + "\n审批意见：" + (old["note"] or "")
        )
    with lock:
        result = e.generate(s)
        result.update(author=req.state.user["username"], base=data.base)
        r = write(
            "INSERT INTO tasks(title,channel,status,created,result,note) VALUES(:t,:c,'待审批',:dt,:r,'')",
            t=data.title,
            c=data.channel,
            dt=now(),
            r=dump(result),
        )
    return {"id": r.lastrowid}


@app.post("/api/audit")
def audit(d: Audit, req: Request):
    note = f"{now()} · {req.state.user['username']} · {d.note}"
    if not write(
        "UPDATE tasks SET status=:s,note=:n WHERE id NOT IN (SELECT task_id FROM camp_removed WHERE task_id IS NOT NULL) AND id=:i AND status='待审批'",
        i=d.id,
        n=note,
        s=d.status,
    ).rowcount:
        raise HTTPException(409, "该任务已处理或不存在，请刷新。")
    return {"ok": True}


@app.get("/api/analytics")
def analytics(days: int = Query(7, ge=0, le=365)):
    return task_report(
        read(
            "SELECT created,channel,status,result FROM tasks WHERE id NOT IN (SELECT task_id FROM camp_removed WHERE task_id IS NOT NULL)"
        ),
        days,
    )


if __name__ == "__main__":
    raise SystemExit("请从 start.cmd 或 python run.py 启动")


@app.post("/api/remove/{kind}/{i}")
def remove(kind: Literal["docs", "tasks"], i: int, req: Request):
    if req.state.user["role"] != "admin":
        raise HTTPException(403, "仅管理员可以删除")
    with lock:
        col = "doc_id" if kind == "docs" else "task_id"
        if not read(f"SELECT id FROM {kind} WHERE id=:i", i=i):
            raise HTTPException(404, "记录不存在")
        if read(f"SELECT id FROM camp_removed WHERE {col}=:i", i=i):
            raise HTTPException(409, "已删除，请刷新")
        write(
            f"INSERT INTO camp_removed({col},operator_name,removed_at) VALUES(:i,:u,:t)",
            i=i,
            u=req.state.user["username"],
            t=now(),
        )
        if kind == "docs" and e.AI:
            try:
                e.sync(e.chunks())
            except Exception:
                return {"warning": "已删除，向量清理将在下次检索时重试"}
    return {"ok": True}


class LinkProduct(Form):
    name: str = Field(min_length=1, max_length=80)


@app.post("/api/docs/{i}/product")
def link_product(i: int, data: LinkProduct, req: Request):
    if req.state.user["role"] not in ("editor", "admin"):
        raise HTTPException(403, "没有权限")
    with lock:
        d = detail_doc(i)
        if any(
            x["product_name"].strip().casefold() == data.name.casefold()
            for x in catalog()[0]
        ):
            raise HTTPException(409, "该产品已存在，请检查产品中心")
        if re.search(r"[\r\n，,。；;|]", data.name):
            raise HTTPException(422, "产品名请勿包含换行或分隔符")
        body = "产品名称：" + data.name + "\n" + d["body"]
        if len(body) > 12000:
            raise HTTPException(422, "正文过长，请拆分资料")
        write("UPDATE docs SET body=:b WHERE id=:i", b=body, i=i)
        write("UPDATE camp_hidden_products SET hidden=0 WHERE product_id=:pid", pid=-i)
        if e.AI:
            try:
                e.sync(e.chunks())
            except Exception:
                return {"warning": "产品已关联，向量同步将在下次检索时重试"}
    return {"ok": True}


@app.post("/api/products/{pid}/remove")
def remove_product(pid: int, req: Request):
    if req.state.user["role"] != "admin":
        raise HTTPException(403, "仅管理员可以删除产品")
    with lock:
        if not any(x["id"] == pid for x in catalog()[0]):
            raise HTTPException(409, "产品已移除或目录已更新，请刷新。")
        if read("SELECT id FROM camp_hidden_products WHERE product_id=:pid", pid=pid):
            write(
                "UPDATE camp_hidden_products SET hidden=1,changed_at=:stamp WHERE product_id=:pid",
                pid=pid,
                stamp=now(),
            )
        else:
            write(
                "INSERT INTO camp_hidden_products(product_id,hidden,changed_at) VALUES(:pid,1,:stamp)",
                pid=pid,
                stamp=now(),
            )
        if e.AI:
            try:
                e.sync(e.chunks())
            except Exception:
                return {"warning": "已移除，向量清理将在检索时重试。"}
    return {"ok": True}


class Stock(Form):
    quantity: int = Field(strict=True, ge=0, le=2147483647)


@app.post("/api/products/{pid}/stock")
def change_stock(pid: int, data: Stock, req: Request):
    if req.state.user["role"] != "admin":
        raise HTTPException(403, "仅管理员可以修改库存")
    with lock:
        if not any(x["id"] == pid for x in catalog()[0]):
            raise HTTPException(409, "产品已移除，请刷新目录")
        args = dict(pid=pid, qty=data.quantity, who=req.state.user["username"], stamp=now())
        if read("SELECT id FROM camp_stock WHERE product_id=:pid", pid=pid):
            write("UPDATE camp_stock SET quantity=:qty, updated_by=:who, updated_at=:stamp WHERE product_id=:pid", **args)
        else:
            write("INSERT INTO camp_stock(product_id,quantity,updated_by,updated_at) VALUES(:pid,:qty,:who,:stamp)", **args)
        if e.AI:
            try:
                e.sync(e.chunks())
            except Exception:
                return {"warning": "库存已保存，下次检索时将重试向量同步"}
    return {"ok": True}
