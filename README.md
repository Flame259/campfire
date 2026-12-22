# Campfire · 篝火品牌营销平台

篝火把品牌资料、产品目录、文案创作、审批和效果分析放在同一个工作台。以“暮光营灯”为例，可先检索产品规格，生成小红书稿件，核对引用后提交审批，再到数据分析查看渠道分布和审批进度。

![篝火平台预览](preview/Campfire-Preview.png)

## 选择运行方式

| 入口 | 适合场景 | 数据处理 |
| --- | --- | --- |
| [单文件预览](preview/Campfire.html) | 下载后用浏览器打开 | 示例数据，刷新重置 |
| [独立前端](web/index.html) | 静态托管或离线展示 | 12 款示例产品、本地检索、模板写作、模拟审批 |
| [完整应用](app/) | 本地开发与团队试用 | FastAPI，默认 SQLite，可选 MariaDB 和阿里云百炼 |
| [云端部署](cloud/部署说明.md) | 单机 Docker Compose 部署 | Caddy 提供 HTTPS，按部署指南配置持久化 |

## 只运行前端

在仓库根目录执行以下命令，然后打开 http://127.0.0.1:8080/ 。

~~~bash
python -m http.server 8080 --bind 127.0.0.1 --directory web
~~~

腾讯云 EdgeOne Pages 可直接上传 [Campfire-Web.zip](archive/Campfire-Web.zip)。修改页面后请重新压缩 web 目录内的 index.html 和 static，确保首页位于压缩包根目录。不要上传整个仓库。静态版不调用模型，也不提供真实登录和持久化。

## 启动完整应用

建议使用 Python 3.11 或 3.12。在 Windows PowerShell 中从仓库根目录运行以下命令。

~~~powershell
cd app
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe run.py --browser
~~~

首次运行按提示设置 admin 的网站密码。浏览器访问 http://127.0.0.1:8040/ 。完整应用的首页需要同源 API，请通过服务地址访问。停止服务可在终端按 Ctrl+C。

Linux 和 macOS 可在 app 下使用 python3 -m venv .venv 并将上面的解释器路径换为 .venv/bin/python。

### 可选的 AI 功能

在 app 的虚拟环境中安装 ai.txt，再以 python run.py --ai --browser 启动。通过服务端环境变量 DASHSCOPE_API_KEY 配置百炼密钥。启用后会向模型服务传输相关内容并可能产生费用。仅使用获授权的资料。

数据库配置与 Windows 启动脚本见 [本地使用说明](app/README.md)。使用 MariaDB 时先确认目标地址与账号，按实际环境修改隧道示例。不要提交密钥、真实数据库、用户上传资料或日志。

## 开发与测试

| 文件 | 职责 |
| --- | --- |
| app/web_api.py | FastAPI 接口、会话和权限 |
| app/storage.py | 数据存储与初始化 |
| app/files.py | 文档解析 |
| app/engine.py | 检索、内容生成与工作流 |
| app/analytics.py | 业务指标与报表 |
| app/static/ | 完整版交互、样式和场景插图 |

在 app 目录使用已安装依赖的解释器运行 python selftest.py。测试使用临时 SQLite 库。安装 AI 依赖后可运行 python selftest.py --ai，使用模拟百炼响应。

## 版本维护

[归档目录](archive/) 保存 BrandFlow 早期版本、Campfire 完整包、增量补丁、场景更新及部署包。旧补丁仅供追溯，不要依次覆盖当前源码。app 和 cloud 是独立副本，修改业务逻辑时检查两处实现。web 是独立演示版，修改它不会自动更新单文件预览或归档。

公开版已将自测脚本中的固定测试口令改为运行时随机生成，包含该脚本的历史包也已同步处理。
