"""统一启动入口，支持交互式 Windows/Linux 及非交互容器。"""

import getpass, os, sys, threading, webbrowser
from pathlib import Path
import uvicorn
from fastapi import HTTPException
from sqlalchemy.exc import SQLAlchemyError


def ask(label, hidden=False):
    if os.name == "nt":
        try:
            import tkinter as tk
            from tkinter import simpledialog

            root = tk.Tk()
            root.withdraw()
            root.attributes("-topmost", True)
            try:
                result = simpledialog.askstring(
                    "篝火平台 · 启动配置",
                    label,
                    parent=root,
                    show="*" if hidden else "",
                )
            finally:
                root.destroy()
            if result is None:
                raise SystemExit("已取消启动")
            return result
        except Exception:
            if not sys.stdin.isatty():
                raise SystemExit("无法显示输入框，请从 Windows 文件夹双击启动脚本。")
    return getpass.getpass(label) if hidden else input(label)


def secret(key, label):
    return os.environ.get(key) or (
        ask(label, True) if os.name == "nt" or sys.stdin.isatty() else ""
    )


def start():
    import socket

    port = int(os.getenv("CAMP_PORT", "8040"))
    print("篝火平台 2.3 ·", Path(__file__).resolve().parent)
    with socket.socket() as probe:
        try:
            probe.bind((os.getenv("CAMP_BIND", "127.0.0.1"), port))
        except OSError:
            raise SystemExit(
                f"端口 {port} 被占用或不可用。请停止原项目的运行窗口，保留 SSH 隧道，然后重新启动。"
            ) from None
    if "--maria" in sys.argv:
        os.environ["CAMP_DB"] = "maria"
    if "--ai" in sys.argv:
        os.environ["CAMP_AI"] = "1"
    if os.getenv("CAMP_DB") == "maria":
        os.environ["DB_PASSWORD"] = secret(
            "DB_PASSWORD", "已有 bf_web 数据库密码（输入不显示）："
        )
        if not os.environ["DB_PASSWORD"]:
            raise SystemExit("未提供数据库密码")
    os.environ.update(
        ANONYMIZED_TELEMETRY="False",
        LANGCHAIN_TRACING_V2="false",
        LANGSMITH_TRACING="false",
    )
    from storage import init, read, add_user, remote

    init()
    if not read("SELECT id FROM camp_users LIMIT 1"):
        print("首次运行，请为网站管理员 admin 设置密码，至少 10 位。")
        password = secret("CAMP_ADMIN_PASSWORD", "网站新密码（输入不显示）：")
        if not password:
            raise SystemExit("首次启动需要设置 CAMP_ADMIN_PASSWORD 或在终端交互创建。")
        if (
            not os.getenv("CAMP_ADMIN_PASSWORD")
            and ask("再次输入网站密码：", True) != password
        ):
            raise SystemExit("两次输入不一致，请重新启动")
        add_user("admin", password, "admin")
    if os.getenv("CAMP_AI") == "1":
        if os.name == "nt" or sys.stdin.isatty():
            print(
                "将向百炼发送资料、产品、查询及相关上下文，会产生 API 用量。请仅使用获授权的内容。"
            )
            if (
                ask(
                    "将向百炼发送品牌资料、产品和问题，产生 API 费用。仅使用获授权资料。\n同意请输入 Y："
                )
                .strip()
                .upper()
                != "Y"
            ):
                raise SystemExit("已取消")
            base = ask(
                "兼容地址（回车用北京默认地址，其他地域请粘贴以 /v1 结尾的 HTTPS 地址）："
            ).strip()
            if base:
                os.environ["BAILIAN_BASE"] = base
            model = ask("模型（默认 qwen-plus）：").strip()
            if model:
                os.environ["CAMP_MODEL"] = model
        os.environ["DASHSCOPE_API_KEY"] = secret(
            "DASHSCOPE_API_KEY", "百炼 API Key（输入不显示）："
        ).strip()
        if not os.environ["DASHSCOPE_API_KEY"]:
            raise SystemExit("缺少 API Key")
        print("正在载入工作流和同步向量，请稍候…")
    import engine

    engine.initialize()
    from web_api import app, health

    if health().get("release") != "2.3" or not hasattr(
        __import__("storage"), "original_catalog"
    ):
        raise SystemExit("请将新版所有文件替换到同一个目录。")
    if engine.AI:
        if engine.flow is None or engine.index is None:
            raise SystemExit("AI 未成功初始化")
        print("LangGraph 已启动，Chroma 分块数", engine.index.count())

    port = int(os.getenv("CAMP_PORT", "8040"))
    uri = f"http://127.0.0.1:{port}/"
    print(
        "篝火平台",
        uri,
        "MariaDB" if remote else "SQLite",
        engine.MODEL if engine.AI else "本地模板",
    )
    if "--browser" in sys.argv:
        threading.Timer(1.8, webbrowser.open, args=[uri]).start()
    uvicorn.run(
        app, host=os.getenv("CAMP_BIND", "127.0.0.1"), port=port, access_log=False
    )


if __name__ == "__main__":
    try:
        start()
    except SQLAlchemyError as err:
        raise SystemExit(
            f"数据库连接失败 {getattr(getattr(err,'orig',None),'args',['?'])[0]}，请检查隧道、bf_web 密码与权限。"
        ) from None
    except HTTPException as exc:
        raise SystemExit(exc.detail) from None
