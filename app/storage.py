"""兼容旧版 BrandFlow。升级只建表，不丢弃或替换旧数据。"""

import json, os, time, hashlib, hmac, secrets, re
from datetime import datetime
from pathlib import Path
from sqlalchemy import text, create_engine, URL
from sqlalchemy.exc import IntegrityError
from fastapi import HTTPException

ROOT = Path(__file__).resolve().parent
DATA = Path(os.getenv("CAMP_DATA", ROOT / "data")).resolve()
DATA.mkdir(parents=True, exist_ok=True)
remote = os.getenv("CAMP_DB") == "maria"
if remote:
    url = URL.create(
        "mysql+pymysql",
        username=os.getenv("DB_USER", "bf_web"),
        password=os.environ["DB_PASSWORD"],
        host=os.getenv("DB_HOST", "127.0.0.1"),
        port=int(os.getenv("DB_PORT", "13306")),
        database="brandflow_app",
        query={"charset": "utf8mb4"},
    )
else:
    url = URL.create("sqlite", database=str(DATA / "brand.db"))
db = create_engine(
    url,
    pool_pre_ping=True,
    pool_recycle=300,
    hide_parameters=True,
    connect_args=(
        dict(connect_timeout=6, read_timeout=30, write_timeout=20)
        if remote
        else {"timeout": 10}
    ),
)


def read(sql, **args):
    with db.connect() as c:
        return [dict(x) for x in c.execute(text(sql), args).mappings()]


def write(sql, **args):
    with db.begin() as c:
        return c.execute(text(sql), args)


def now():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def dump(x):
    s = json.dumps(x, ensure_ascii=False, default=str)
    if len(s.encode()) > 64000:
        raise HTTPException(422, "记录过长，请缩短资料或生成内容。")
    return s


def init():
    # 新演示库采用多品类样例，已有库保留原编号，避免库存错配。
    fresh = not remote and not read("SELECT name FROM sqlite_master WHERE type='table' AND name='docs'")
    for table, fields in {
        "camp_stock": "product_id INTEGER UNIQUE NOT NULL, quantity INTEGER NOT NULL, updated_by VARCHAR(48), updated_at VARCHAR(30)",
        "camp_hidden_products": "product_id INTEGER UNIQUE, hidden INTEGER, changed_at VARCHAR(30)",
        "camp_removed": "doc_id INTEGER UNIQUE,task_id INTEGER UNIQUE,operator_name VARCHAR(48),removed_at VARCHAR(30)",
        "docs": "name VARCHAR(120), body TEXT",
        "tasks": "title VARCHAR(120), channel VARCHAR(20), status VARCHAR(20), created VARCHAR(30), result TEXT, note VARCHAR(500)",
        "camp_users": "username VARCHAR(48) UNIQUE NOT NULL, digest VARCHAR(160) NOT NULL, role VARCHAR(20) NOT NULL, enabled INTEGER NOT NULL, created VARCHAR(30)",
        "camp_chat": "uid INTEGER, thread VARCHAR(40), question VARCHAR(400), answer TEXT, refs TEXT, created VARCHAR(30)",
    }.items():
        auto = "AUTO_INCREMENT" if remote else ""
        write(
            f"CREATE TABLE IF NOT EXISTS {table}(id INTEGER PRIMARY KEY {auto}, {fields})"
            + (" DEFAULT CHARSET=utf8mb4" if remote else "")
        )
    if fresh:
        write("CREATE TABLE IF NOT EXISTS camp_demo_v2(id INTEGER PRIMARY KEY)")
    if not remote and not read("SELECT id FROM docs LIMIT 1"):
        write(
            "INSERT INTO docs(name,body) VALUES(:n,:b)",
            n="品牌内容指南",
            b="品牌表达自然、简洁。用具体场景说明产品特点，以资料为准，不虚构价格、参数或优惠。",
        )
    catalog()


def original_catalog():
    if remote:
        products = read(
            "SELECT id,product_name,price,specification,features,target_audience,channel,stock FROM brandflow_lab.products ORDER BY id"
        )
        for x in products:
            x["price"] = str(x["price"])
        return products, read(
            "SELECT id,task_name,product_id,channel,task_type,status FROM brandflow_lab.marketing_tasks ORDER BY id DESC"
        )
    if read("SELECT name FROM sqlite_master WHERE type='table' AND name='camp_demo_v2'"):
        return [
            dict(id=i, product_name=n, price=p, specification=spec, features=f,
                 target_audience=aud, channel="小红书、抖音", stock=k)
            for i, (n, p, spec, f, aud, k) in enumerate([
                ("暮光营灯", "129.00", "三档亮度", "提手可悬挂", "露营爱好者", 100),
                ("云朵收纳盒", "49.00", "8 L", "透明侧窗，可叠放", "家庭用户", 200),
                ("折页笔记本", "19.90", "A5", "可平摊书写", "学生", 300),
                ("轻行背包", "159.00", "18 L", "独立电脑隔层", "通勤人群", 80),
                ("青禾茉莉茶", "22.00", "10袋装", "独立茶包", "茶饮爱好者", 200),
            ], 1)
        ], []
    return [
        dict(
            id=i,
            product_name=n,
            price=p,
            specification=s,
            features=f,
            target_audience="上班族",
            channel="小红书、抖音",
            stock=k,
        )
        for i, (n, p, s, f, k) in enumerate(
            [
                ("山野冷萃咖啡", "19.90", "350ml", "低糖、清爽", 200),
                ("晨雾挂耳咖啡", "69.00", "10包/盒", "柑橘与蜂蜜风味", 100),
                ("山野拿铁", "25.00", "400ml", "奶香浓郁", 150),
                ("经典美式咖啡", "15.90", "350ml", "无糖、清爽", 300),
                ("精品咖啡豆", "128.00", "250g", "果香浓郁", 50),
            ],
            1,
        )
    ], []


def digest(password, salt=None):
    salt = salt or secrets.token_hex(16)
    return (
        salt
        + "."
        + hashlib.pbkdf2_hmac(
            "sha256", password.encode(), bytes.fromhex(salt), 600000
        ).hex()
    )


def add_user(name, password, role):
    if (
        not re.fullmatch(r"[a-zA-Z0-9_]{3,32}", name)
        or not 10 <= len(password) <= 128
        or not password.strip()
    ):
        raise HTTPException(
            422, "账号用 3–32 位字母、数字或下划线，密码用 10–128 个字符。"
        )
    try:
        write(
            "INSERT INTO camp_users(username,digest,role,enabled,created) VALUES(:n,:d,:r,1,:t)",
            n=name.lower(),
            d=digest(password),
            r=role,
            t=now(),
        )
    except IntegrityError:
        raise HTTPException(409, "账号已存在")


def verify(name, password):
    matches = read(
        "SELECT * FROM camp_users WHERE username=:n AND enabled=1", n=name.lower()
    )
    saved = matches[0]["digest"] if matches else "0" * 32 + "." + "0" * 64
    if hmac.compare_digest(digest(password, saved.split(".")[0]), saved) and matches:
        return matches[0]["id"]


def catalog():
    """从有效资料实时派生产品，旧产品库始终只读。"""
    products, history = original_catalog()
    hidden = {
        r["product_id"]
        for r in read("SELECT product_id FROM camp_hidden_products WHERE hidden=1")
    }
    products = [x for x in products if x["id"] not in hidden]
    seen = {x["product_name"].strip().casefold() for x in products}
    extra = []
    for d in read(
        "SELECT id,name,body FROM docs WHERE id NOT IN (SELECT doc_id FROM camp_removed WHERE doc_id IS NOT NULL) ORDER BY id DESC"
    ):
        if -d["id"] in hidden:
            continue
        body = d["body"]

        def field(keys):
            match = re.search(
                r"(?:^|[\s，,。；;|])(?:" + keys + r")\s*[:：]\s*([^\n\r，,。；;|]+)",
                body,
            )
            return match[1].strip()[:150] if match else ""

        name = field("产品名称|商品名称|产品名|商品名|品名|产品|商品")
        title = re.sub(r"\.(?:txt|md|pdf|docx)$", "", d["name"].strip(), flags=re.I)
        if not name and (
            field(
                "价格|产品售价|售价|产品价格|产品容量|规格|单价|商品价格|库存|产品特点|材质|型号"
            )
            or re.search(
                r"锅|炉|壶|帐篷|睡袋|背包|桌|椅|灯|杯|咖啡|烤架|水瓶|天幕|餐具|垫|茶叶|冲锋衣|特调|拿铁|美式",
                title,
            )
        ):
            if not re.search(
                "商城|汇总|清单|目录|指南|手册|品牌介绍|规则|规范|政策|制度", title
            ):
                name = title
        if not name or name.casefold() in seen:
            continue
        seen.add(name.casefold())
        price = re.match(
            r"[¥￥]?\s*(\d+(?:\.\d{1,2})?)",
            field("产品售价|产品价格|商品价格|售价|价格|单价|零售价"),
        )
        stock = re.match(r"\d{1,10}", field("库存|产品库存|库存数量"))
        extra.append(
            dict(
                id=-d["id"],
                doc_id=d["id"],
                product_name=name,
                price=price[1] if price else None,
                stock=int(stock[0]) if stock else None,
                specification=field("产品容量|产品规格|容量|规格|净含量") or "规格未填",
                features=field("产品特点|特点|核心卖点|卖点|产品卖点|主要原料")
                or body[:100],
                target_audience=field("目标人群|目标用户|目标客户|适用人群")
                or "人群未填",
                channel=field("营销渠道|渠道|推广渠道") or "渠道未填",
            )
        )
    items = extra + products
    overrides = {r["product_id"]: r["quantity"] for r in read("SELECT product_id,quantity FROM camp_stock")}
    for x in items:
        if x["id"] in overrides:
            x["stock"] = overrides[x["id"]]
            x["stock_override"] = True
            x["features"] = apply_stock(x.get("features") or "", x["stock"])[0]
    return items, history


def apply_stock(body, value):
    return re.subn(r"(?:产品库存|库存数量|库存)\s*[:：]\s*\d+", f"库存：{value}", body)
