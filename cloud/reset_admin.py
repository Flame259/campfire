"""仅限本机维护。先停服，确认数据库后重置网站管理员密码。"""

import getpass, os, sys

if __name__ == "__main__":
    if "--maria" in sys.argv:
        os.environ["CAMP_DB"] = "maria"
        os.environ["DB_PASSWORD"] = getpass.getpass("bf_web 数据库密码：")
    from storage import read, write, digest, remote

    print("目标数据库：", "MariaDB brandflow_app" if remote else "SQLite")
    if not read("SELECT id FROM camp_users WHERE username='admin' AND role='admin'"):
        raise SystemExit("没有找到管理员")
    if input("请确认已停止服务，输入 RESET 重置网站 admin：") != "RESET":
        raise SystemExit("取消")
    pw = getpass.getpass("网站新密码：")
    if (
        not 10 <= len(pw) <= 128
        or not pw.strip()
        or pw != getpass.getpass("再输入一次：")
    ):
        raise SystemExit("密码不符合要求或不一致")
    write(
        "UPDATE camp_users SET digest=:d,enabled=1 WHERE username='admin' AND role='admin'",
        d=digest(pw),
    )
    print("已重置，请重新启动")
