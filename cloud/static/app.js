"use strict";
const $ = (q) => document.querySelector(q),
  root = $("#root");
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const paths = {
  home: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  book: "M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15",
  pen: "M14 5l5 5 M4 16L17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1z",
  check: "M8 5H4v16h16V5h-4 M8 3h8v4H8z M8 14l3 3 5-6",
  chart: "M3 3v18h18 M8 16v-5 M13 16V5 M18 16V9",
  box: "M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M8 4l9 5",
  user: "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2q0-5 8-5t8 5v2",
  time: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 3",
  ok: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M7 12l3 3 7-7",
  out: "M10 3H4v18h6 M9 12h12 M16 7l5 5-5 5",
  plus: "M12 4v16 M4 12h16",
  arrow: "M4 12h16 M14 6l6 6-6 6",
  star: "M10 4q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9 M19 2v6 M16 5h6",
  refresh: "M21 4v6h-6 M21 10a9 9 0 1 0-1 7",
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>';
const logo =
  '<div class="logo"><img src="/static/fire.svg" alt=""><span class="wordmark">篝火<small>品牌营销平台</small></span></div>';
const roles = { admin: "管理员", editor: "营销人员", reviewer: "审核人员" };
const groups = [
  ["工作台", "home"],
  ["品牌知识库", "book", "知识问答", "添加品牌资料"],
  ["内容创作", "pen", "创建文案", "创作记录"],
  ["任务与审批", "check", "任务列表", "待审批", "审批记录"],
  ["数据分析", "chart", "数据概览", "渠道分析", "报告导出"],
  ["产品中心", "box", "产品目录", "历史任务"],
  ["团队管理", "user", "成员列表", "添加成员"],
];
let S,
  p = 0,
  tab = 0,
  thread = "",
  days = 7,
  job = 0,
  busy = false,
  timer,
  detailId = 0,
  dialog = [],
  report,
  base = null;
const edit = () => S.user.role !== "reviewer",
  audit = () => S.user.role !== "editor";
const btn = (label, action, cls = "", key = "") =>
  '<button type="button" class="' +
  cls +
  '" data-do="' +
  esc(action) +
  '">' +
  (key ? icon(key) : "") +
  esc(label) +
  "</button>";
const goto = (label, n, t = 0, c = "", k = "") =>
  btn(label, "go:" + n + ":" + t, c, k);
const badge = (s, c = "") =>
  '<span class="badge ' + c + '">' + esc(s) + "</span>";
const empty = (s) => '<div class="empty">' + esc(s) + "</div>";
const item = (l, r) =>
  '<div class="row item"><div>' + l + "</div>" + r + "</div>";
const title = (l, r = "") =>
  '<div class="row"><h2>' + esc(l) + "</h2>" + r + "</div>";
const block = (label, val) =>
  "<h3>" + esc(label) + "</h3><pre>" + esc(val) + "</pre>";
const options = (arr) =>
  arr.map((x) => "<option>" + esc(x) + "</option>").join("");
function note(msg, stay = false) {
  clearTimeout(timer);
  $("#notice").textContent = msg;
  if (!stay) timer = setTimeout(() => ($("#notice").textContent = ""), 4200);
}
async function api(path, data) {
  if (guest() && !["/api/login", "/api/state"].includes(path))
    return preview(path);
  const form = data instanceof FormData;
  const res = await fetch(path, {
    method: data ? "POST" : "GET",
    headers: {
      "X-Camp": "1",
      ...(!form && data ? { "Content-Type": "application/json" } : {}),
    },
    body: form ? data : JSON.stringify(data),
    cache: "no-store",
  });
  let value = await res.json().catch(() => ({}));
  if (res.status === 404 && value.detail === "Not Found")
    throw Error(
      "服务缺少此接口。停止占用 8040 的旧服务，在新版目录重启后按 Ctrl+F5。",
    );
  if (!res.ok) {
    if (res.status === 401 && path != "/api/login") {
      const expired = !!S;
      await visit();
      throw Error(expired ? "会话已过期，请重新登录" : "");
    }
    throw Error(value.detail || "服务器暂时不可用，请检查运行窗口。");
  }
  return value;
}
const guest = () => S?.user?.role === "visitor";
const publicCatalog = [
 ["暮光营灯",129,100,"三档亮度","提手可挂在天幕下，给餐桌留出空间。","露营爱好者","户外"],
 ["云朵收纳盒",49,200,"8 L","透明侧窗方便辨认物品，支持多层叠放。","家庭用户","家居"],
 ["远行背包",159,80,"18 L","独立电脑隔层，侧袋可放水壶。","城市通勤者","出行"],
 ["折页笔记本",19.9,300,"A5 · 96 页","内页可平摊，左侧点阵，右侧留白。","学生与设计师","文具"],
 ["青禾茉莉茶",22,200,"10 袋装","独立茶包，花香清淡，适合办公室冲泡。","茶饮爱好者","食品"],
 ["回声蓝牙音箱",239,72,"双扬声器","旋钮调节音量，搭配可拆卸编织挂绳。","音乐爱好者","数码"],
 ["流云瑜伽垫",89,115,"6 mm","双面纹理，配有收纳绑带。","居家健身人群","运动"],
 ["岩灰钛锅",199,42,"900 ml","折叠手柄，锅内带水量刻度。","徒步爱好者","户外"],
 ["白昼阅读灯",169,68,"三档色温","触控切换色温，灯臂角度可调。","夜读人群","家居"],
 ["松风洗手液",39,106,"300 ml","木质香调，按压式泡沫泵头。","家庭用户","个护"],
 ["原野帆布袋",59,94,"双提手","加宽肩带，内置拉链小袋。","日常通勤者","服饰"],
 ["橘子猫抓板",35,56,"45 × 24 cm","弧面瓦楞纸设计，正反两面都能使用。","养猫家庭","宠物"],
].map(([product_name,price,stock,specification,features,target_audience,category],i)=>({
 product_name,price,stock,specification,features,target_audience,category,
 channel:["小红书、抖音","小红书、公众号","抖音、公众号"][i%3]
}));
function banner(i) {
 const tips=["","查找产品细节，整理团队共享的品牌资料。","选定渠道，把产品卖点写成一篇新稿。","查看稿件进度，记录每一次审核意见。","对比渠道表现，回顾近期创作与审批。",guest()?"浏览 12 款示例产品，了解不同品类的推广方向。":"查看产品规格、库存与推广渠道。","管理成员账号，分配创作与审核权限。"];
 return `<section class="landscape land${i}"><div><h1>${groups[i][0]}</h1><p>${tips[i]}</p></div><img alt="" src="/static/scene${i}.svg"></section>`;
}
const sampleDocs = [
  ["暮光营灯产品手册", "售价 129 元，三档亮度，提手可悬挂，适合露营照明。"],
  ["云朵收纳盒产品说明", "售价 49 元，容量 8 L，透明侧窗，可叠放。"],
  ["品牌内容指南", "先描写真实的使用场景，再解释一个产品细节。避免夸大效果。"],
];
const sampleTasks = [
  ["暮光营灯｜天黑以后，营地的餐桌亮了", "小红书", "待审批",
    "刚摆好碗筷，天就暗了。把暮光营灯挂在天幕下，桌上还能多放一盘菜。三档亮度，吃饭和聊天时可以分别调节。你习惯把灯挂在哪里？"],
  ["云朵收纳盒｜换季整理的 15 秒", "短视频", "已通过",
    "0–3 秒｜打开衣柜，寻找围巾。\\n3–10 秒｜镜头靠近叠放的收纳盒，透过侧窗认出格纹。\\n10–15 秒｜抽出围巾，字幕：想找的，一眼看见。"],
  ["给营地留一盏灯", "广告", "已通过", "暮光营灯，提手一挂，把桌面留给晚餐。看看三档亮度怎么选。"],
  ["品牌手记｜从一个细节说起", "公众号", "已驳回", "从一个小细节开始，讲讲我们如何设计日常用品。"],
].map(([title, channel, status, copy], i) => ({
  id: i + 1,
  title,
  channel,
  status,
  created: "示例稿件",
  note: i === 3 ? "再加入一个具体的生活场景。" : "示例审核通过",
  result: {
    copy,
    author: "示例编辑",
    analysis: "根据使用场景，提炼受众关心的产品细节。",
    plan: "用生活场景带出产品特点。",
    review: "发布前请核对原始资料。",
    refs: [
      {
        name: sampleDocs[[0, 1, 0, 2][i]][0],
        body: sampleDocs[[0, 1, 0, 2][i]][1],
      },
    ],
  },
}));
function visit() {
  thread = "";
  dialog = [];
  report = null;
  base = null;
  days = 7;
  S = {
    user: { role: "visitor", username: "访客" },
    health: { products: publicCatalog.length },
    docs: sampleDocs.map(([name], id) => ({ name, id })),
    tasks: sampleTasks,
    prompts: {
      小红书: "以日常场景开头，突出一个卖点。",
      短视频: "用 15 秒分镜展示产品。",
      广告: "一句标题、一个卖点、一句行动引导。",
      公众号: "用一篇短文分享品牌故事。",
    },
  };
  return go();
}
function preview(path) {
  const i = Number(path.split("/").pop());
  if (path === "/api/chat") return [];
  if (path.startsWith("/api/tasks/")) return sampleTasks[i - 1];
  if (path.startsWith("/api/docs/"))
    return { name: sampleDocs[i][0], body: sampleDocs[i][1] };
  if (path === "/api/products")
    return {
      items: publicCatalog,
      history: [
        {
          task_name: "暮光营灯上新",
          channel: "小红书",
          status: "已通过",
          task_type: "图文",
        },
      ],
    };
  if (path.startsWith("/api/analytics"))
    return {
      total: 4,
      passed: 2,
      rejected: 1,
      pending: 1,
      ai: 0,
      rewrites: 0,
      review_rate: 75,
      pass_rate: 66.7,
      samples: 0,
      channels: { 小红书: 1, 短视频: 1, 广告: 1, 公众号: 1 },
      trend: Object.fromEntries(
        Array.from({ length: days || 4 }, (_, j) => {
          let d = new Date();
          d.setDate(d.getDate() - (days || 4) + 1 + j);
          return [d.toISOString().slice(0, 10), j >= (days || 4) - 4 ? 1 : 0];
        }),
      ),
    };
  throw Error("请先登录");
}
function login() {
  const el = $("#auth");
  el.innerHTML = `<form class="stack" id="login"><div class="row">${logo}${btn("关闭", "close", "plain")}</div><h2>登录篝火工作台</h2><p class="sub">登录后可使用知识问答、创作和审批功能。</p><label>网站账号<input name="username" required autocomplete="username" placeholder="请输入网站账号"></label><label>网站密码<input type="password" name="password" required autocomplete="current-password" placeholder="请输入网站密码"></label><div role="alert" id="authError"></div><button class="primary">登录</button></form>`;
  el.showModal();
}
async function refresh() {
  S = await api("/api/state", {});
  if (S.health.release !== "2.3")
    note("后端版本不匹配，请停止旧进程并在新版目录重新启动。", true);
}
const pending = () => S.tasks.filter((t) => t.status === "待审批");
function shell() {
  const h = S.health,
    u = S.user;
  let nav = groups
    .map(([name, k], i) =>
      i === 6 && u.role !== "admin"
        ? ""
        : (i === 5 ? "<small>资源与管理</small>" : "") +
          btn(name, "go:" + i + ":0", i === p ? "on" : "", k).replace(
            "</button>",
            (i === 3 && pending().length
              ? "<em>" + pending().length + "</em>"
              : "") + "</button>",
          ),
    )
    .join("");
  const out = btn("退出", "logout", "plain", "out");
  root.innerHTML = `<aside>${logo}<nav>${nav}</nav><footer>${u.role === "admin" ? '<a href="/docs" target="_blank" rel="noopener">接口文档 ↗</a>' : ""}<div class="user"><span class="avatar">${esc(u.username[0].toUpperCase())}</span><div>${esc(u.username)}<br><small>${roles[u.role]}</small></div>${out}</div></footer></aside>
 <main><header class="row"><div class="crumb">篝火　<span class="sub"> /　${groups[p][0]}</span></div><div class="flex">${badge(h.database === "mariadb" ? "MariaDB" : "SQLite 演示", "dot good")}${badge(h.agent ? h.model + " · AI 已启用" : "本地模板", h.agent ? "dot good" : "dot wait")}${btn("刷新", "refresh", "plain", "refresh")}</div><div class="mobile">${out}</div></header>
 <div class="wrap">${
   p
     ? banner(p) + '<div class="tabs">' +
       groups[p]
         .slice(2)
         .map((x, i) => goto(x, p, i, i === tab ? "on" : ""))
         .join("") +
       "</div>"
     : ""
 }<div id="view"></div></div></main>`;
  if (guest()) {
    $("footer").innerHTML = "<small>访客模式 · 仅展示示例内容</small>";
    $("header").innerHTML =
      `<div class="crumb">篝火　<span class="sub"> /　${groups[p][0]}</span></div>` +
      '<span class="badge wait dot">访客浏览 · 示例数据</span>' +
      btn("登录", "login", "primary", "user");
  }
}
function stats(arr) {
  return (
    '<div class="stats">' +
    arr
      .map(
        ([k, l, v]) =>
          '<article><span class="icon">' +
          icon(k) +
          "</span><div><small>" +
          esc(l) +
          '</small><div class="num">' +
          esc(v) +
          "</div></div></article>",
      )
      .join("") +
    "</div>"
  );
}
function rows(tasks) {
  return (
    tasks
      .map((t) =>
        item(
          "<b>" +
            esc(t.title) +
            "</b><br><small>" +
            esc(t.channel) +
            "　·　" +
            esc(t.created) +
            "</small>",
          btn(
            t.status + "  ›",
            "detail:" + t.id,
            "badge " +
              ({ 已通过: "good", 待审批: "wait", 已驳回: "bad" }[t.status] ||
                ""),
          ),
        ),
      )
      .join("") || empty("暂无匹配稿件")
  );
}
function home() {
  let h = S.health,
    n = pending().length;
  return `<div class="hero"><small>篝火　/　品牌营销工作台</small><h1>今天，点燃一个好创意</h1><p>${n ? "有 " + n + " 篇稿件等待审批，去看看最新进展。" : "从产品资料出发，讲好每个品牌的故事。"}</p><div class="flex">${edit() ? goto("开始创作", 2, 0, "dark", "pen") : goto("审核稿件", 3, 1, "dark", "check")}${goto("知识问答", 1, 0, "", "book")}</div></div>
 ${stats([
   ["book", "品牌资料", S.docs.length],
   ["pen", "全部稿件", S.tasks.length],
   ["time", "待审批", n],
   ["ok", "已通过", S.tasks.filter((t) => t.status === "已通过").length],
 ])}
 <div class="grid"><article>${title("近期任务", goto("查看全部 →", 3, 0, "plain"))}${S.tasks.length ? rows(S.tasks.slice(0, 4)) : empty("还没有营销任务") + (edit() ? goto("＋ 创建第一篇文案", 2) : "")}</article>
 <article>${title(guest() ? "运行状态" : "运行状态 · " + (h.release || "旧版"), btn("重新检查", "refresh", "plain"))}
 ${item("智能体工作流", badge(h.agent ? "LangGraph 已启用" : "未启用", h.agent ? "good" : "wait"))}
 ${item("向量分块", badge(h.chunks == null ? "未加载" : h.chunks + " 段"))}
 ${item("产品目录", goto(h.products + " 款产品 →", 5, 0, "plain"))}
 ${item("审批进度", goto(n + " 篇待审批 →", 3, 1, "plain"))}
 <p class="sub">${h.agent ? "模型响应请通过知识问答验证。" : "请先关闭当前服务，再启动 " + (h.database === "mariadb" ? "start_ai.cmd" : "sqlite_ai.cmd") + "，保持当前数据库。"}</p></article></div>`;
}
function sources(refs) {
  if (!Array.isArray(refs) || !refs.length) return "";
  return (
    "<details><summary>查看资料来源 · " +
    refs.length +
    "</summary>" +
    refs
      .map((r, i) =>
        block(
          "[" +
            (i + 1) +
            "] " +
            (r.name || "来源") +
            (r.score != null ? " · 相似度 " + r.score : ""),
          r.body ?? r,
        ),
      )
      .join("") +
    "</details>"
  );
}
function removeBtn(kind, id) {
  return S.user.role === "admin"
    ? btn("删除", "remove:" + kind + ":" + id, "badge bad")
    : "";
}
function knowledge() {
  if (tab === 1)
    return `<article class="chat stack">${title("添加品牌资料")}${edit() ? `<form class="stack" id="doc"><label>导入文件 · 可选<input id="file" type="file" accept=".md,.txt,.pdf,.docx"></label><small>支持 TXT、Markdown、文字型 PDF、Word 文档（.docx），单个文件不超过 5 MB。确认预览后再保存。</small><label>资料名称<input name="name" maxlength="100" required placeholder="例如：春季新品手册"></label><label>产品名称（选填，填写后同步产品中心）<input name="product" maxlength="80" placeholder="例如：云朵收纳盒"></label><small>每份资料对应一款产品。正文可逐行填写售价：49、规格：8 L、库存：100。同名产品只显示一条，原产品库优先。</small><label>资料正文<textarea name="body" required rows="9" maxlength="12000" placeholder="粘贴产品信息、品牌规范或检查解析结果，最多 12000 字"></textarea></label><button class="primary">保存资料</button></form>` : "<p>审核账号仅可查看资料。</p>"}
 <h2>已保存资料 · ${S.docs.length}</h2>${S.docs.map((d) => item(esc(d.name), btn("查看", "doc:" + d.id, "plain") + (!guest() && edit() ? btn("设为产品", "link:" + d.id, "plain") : "") + removeBtn("docs", d.id))).join("") || empty("暂无资料")}<div id="docView"></div></article>`;
  let choices = new Map(
    dialog
      .slice()
      .reverse()
      .map((x) => [x.thread, x.question]),
  );
  return `<article class="chat stack"><div class="row"><div>${badge(S.health.agent ? "AI 问答" : "本地检索", "dot " + (S.health.agent ? "good" : "wait"))}</div><div class="flex"><select style="width:150px;margin:0" id="threads" aria-label="历史会话"><option value="">历史会话</option>${[...choices].map(([id, q]) => '<option value="' + esc(id) + '" ' + (id === thread ? "selected" : "") + ">" + esc(q.slice(0, 16)) + "</option>").join("")}</select>${btn("新对话", "new", "", "plus")}</div></div>
 <div class="history">${
   thread
     ? dialog
         .filter((x) => x.thread === thread)
         .map(
           (x) =>
             '<div class="bubble mine">' +
             esc(x.question) +
             '</div><div class="bubble">' +
             esc(x.answer) +
             "</div>" +
             sources(JSON.parse(x.refs)),
         )
         .join("")
     : `<div class="center"><span class="icon">${icon("star")}</span><h2>想了解品牌的哪些细节？</h2><small>围绕 ${S.docs.length} 份资料和 ${S.health.products} 款产品提问，回答附带可展开的来源。</small><div class="flex">${["有哪些在售产品？", "哪些产品适合在小红书推广？", "品牌的写作风格是什么？"].map((q, i) => btn(q, "sample:" + i)).join("")}</div></div>`
 }</div>
 <div id="hits"></div><form id="ask" class="chatbox"><textarea name="q" required maxlength="300" rows="2" placeholder="输入品牌或产品问题…" aria-label="提问"></textarea><div class="row"><small>${S.health.agent ? "AI 生成内容请核对来源" : "仅返回资料摘录，不调用大模型"}</small><div class="flex"><button value="search">只看检索</button><button class="primary" value="ask">发送 ${icon("arrow")}</button></div></div></form></article>`;
}
function creation() {
  if (tab) return listing();
  if (!edit())
    return (
      "<article>审核人员可查看创作记录。 " +
      goto("创作记录", 2, 1) +
      "</article>"
    );
  const c = base?.channel || "小红书";
  return `<article class="chat stack">${title(base ? "改写任务 #" + base.id : "创建营销文案", badge(S.health.agent ? "AI 工作流" : "模板预览"))}
 <form id="task" class="stack"><label>主题与目标<textarea name="title" maxlength="100" required placeholder="例如：为第一次露营的家庭推广暮光营灯，突出可悬挂的设计">${esc(base?.title)}</textarea></label>
 <label>发布渠道<select name="channel">${Object.keys(S.prompts)
   .map((x) => "<option " + (x === c ? "selected" : "") + ">" + x + "</option>")
   .join("")}</select></label>
 <label>写作要求<textarea name="brief" maxlength="1200" >${esc(S.prompts[c] + (base?.note ? "\n改写参考：" + base.note : ""))}</textarea></label>
 <small>${S.health.agent ? "将调用百炼进行检索、策划与写作，可能产生费用。" : "模板模式只展示固定结构，启用 AI 后可自由调整写作要求。"}</small>
 <div class="flex"><button class="primary">${icon("star")}生成稿件</button>${base ? goto("取消改写", 2) : ""}</div></form></article>`;
}
function listing() {
  return `<article class="stack"><div class="filters"><input type="search" id="keyword" placeholder="搜索任务标题" aria-label="搜索任务标题"><select id="channel" aria-label="渠道"><option value="">全部渠道</option>${options(Object.keys(S.prompts))}</select>${p === 3 && tab ? "" : '<select id="status" aria-label="状态"><option value="">全部状态</option>' + options(["待审批", "已通过", "已驳回"]) + "</select>"}</div><div id="results"></div></article>`;
}
function filter() {
  let a = S.tasks.filter(
    (t) =>
      t.title.toLowerCase().includes($("#keyword").value.toLowerCase()) &&
      (!$("#channel").value || t.channel === $("#channel").value) &&
      (!$("#status")?.value || t.status === $("#status").value),
  );
  if (p === 3 && tab)
    a = a.filter((t) =>
      tab === 1 ? t.status === "待审批" : t.status !== "待审批",
    );
  $("#results").innerHTML = rows(a);
}
function detail(t) {
  const r = t.result;
  return `<article class="chat stack">${title(t.title, btn("返回列表", "back"))}<small>#${t.id}　${esc(t.channel)}　·　${esc(t.status)}　·　${esc(t.created)}　${esc(r.author)}　${esc(r.generation_mode)} ${esc(r.seconds)} 秒</small>
 <pre id="copy">${esc(r.copy)}</pre><div class="flex">${btn("复制文案", "copy")}${removeBtn("tasks", t.id)}${edit() ? btn("改写为新稿", "rewrite", "primary") : ""}${r.base && S.tasks.some((x) => x.id === Number(r.base)) ? btn("对比原稿", "compare:" + Number(r.base)) : ""}</div><div id="old"></div>
 ${sources(r.refs)}<details><summary>策划与执行记录</summary>${(r.trace || []).map((x) => item(esc(x.label), esc(x.ms) + " ms")).join("")}${block("品牌分析", r.analysis)}${block("营销策划", r.plan)}${block("写作提示词", r.brief || "模板")}${r.structured ? block("结构化输出", JSON.stringify(r.structured, null, 2)) : ""}</details>
 ${block("质量检查", r.review)}
 ${t.status === "待审批" ? (audit() ? '<form id="audit" class="stack"><label>审批意见<textarea name="note" required maxlength="400" placeholder="请核对产品信息并填写意见"></textarea></label><div class="flex"><button class="primary" value="已通过">通过</button><button value="已驳回">驳回</button></div></form>' : "<p>等待审批人员处理</p>") : block("审批记录", t.note)}</article>`;
}
function analysis() {
  const r = report,
    pct = (x) => (x == null ? "—" : x + "%"),
    peak = Math.max(1, ...Object.values(r.trend));
  const bars = (obj) =>
    Object.entries(obj)
      .map(
        ([k, v]) =>
          '<div class="row">' +
          esc(k) +
          "<b>" +
          v +
          ' 篇</b></div><div class="bar"><div style="width:' +
          (100 * v) / Math.max(1, r.total) +
          '%"></div></div>',
      )
      .join("") || empty("暂无数据");
  const period =
    '<div class="flex">' +
    [7, 30, 0]
      .map((i) =>
        btn(
          i ? "近 " + i + " 天" : "全部时间",
          "days:" + i,
          i === days ? "dark" : "",
        ),
      )
      .join("") +
    "</div>";
  const summary = [
    "篝火 · 品牌营销报告",
    days ? "近 " + days + " 天" : "全部时间",
    "稿件 " + r.total + " 篇，AI " + r.ai + " 篇，改写 " + r.rewrites + " 篇",
    "待审批 " + r.pending + "，通过 " + r.passed + "，驳回 " + r.rejected,
    "审批完成率 " + pct(r.review_rate),
    "审批通过率 " + pct(r.pass_rate),
    "AI 平均耗时 " + (r.samples ? r.mean_seconds + " 秒" : "—"),
    "渠道分布",
    ...Object.entries(r.channels).map((a) => a.join("  ")),
    "每日稿件",
    ...Object.entries(r.trend).map((a) => a.join("  ")),
  ].join("\n");
  if (tab === 2)
    return (
      period +
      '<article class="stack" style="margin-top:20px">' +
      title("营销任务报告", btn("下载 TXT", "download", "primary")) +
      '<pre id="report">' +
      esc(summary) +
      "</pre></article>"
    );
  if (tab === 1)
    return (
      period +
      '<div class="duo"><article><h2>渠道分布</h2><br>' +
      bars(r.channels) +
      "</article><article><h2>审批分布</h2><br>" +
      bars({ 待审批: r.pending, 已通过: r.passed, 已驳回: r.rejected }) +
      "</article></div>"
    );
  return (
    period +
    stats([
      ["pen", "生成稿件", r.total],
      ["check", "审批完成率", pct(r.review_rate)],
      ["ok", "审批通过率", pct(r.pass_rate)],
      ["time", "AI 平均耗时", r.samples ? r.mean_seconds + "s" : "—"],
    ]) +
    "<article>" +
    title("每日生成量", badge("按创建日期")) +
    (r.total
      ? '<div class="trend">' +
        Object.entries(r.trend)
          .map(
            ([k, n]) =>
              '<div title="' +
              esc(k) +
              '">' +
              n +
              '<b style="height:' +
              Math.max(2, (150 * n) / peak) +
              'px"></b><small>' +
              esc(k.slice(5)) +
              "</small></div>",
          )
          .join("") +
        "</div>"
      : empty("该时段暂无稿件")) +
    "<small>通过和驳回都计作已处理。通过率以已处理稿件为分母，AI 耗时仅统计已保存的 AI 稿件。改写单独计数。</small></article>"
  );
}
function products(data) {
  if (!tab && !data.items.length)
    return empty("产品目录为空，可在品牌知识库中设置产品。");
  if (tab)
    return (
      "<article>" +
      title("历史任务", badge("只读")) +
      (data.history
        .map((t) =>
          item(
            esc(t.task_name) +
              "<br><small>" +
              esc(t.channel) +
              " · " +
              esc(t.task_type) +
              "</small>",
            badge(t.status),
          ),
        )
        .join("") || empty("当前没有历史任务")) +
      "</article>"
    );
  return (
    '<div class="duo">' +
    data.items
      .map(
        (x) =>
          "<article>" +
          (guest() ? `<span class="category">${esc(x.category)} · 示例</span>` : "") +
          title(
            x.product_name,
            stockControl(x),
          ) +
          "<p><b>" +
          (x.price == null ? "价格未填" : "¥ " + esc(x.price)) +
          "</b>　" +
          esc(x.specification) +
          "</p><p>" +
          esc(x.features) +
          "</p><small>" +
          esc(x.target_audience) +
          "　·　" +
          esc(x.channel) +
          "</small>" +
          (S.user.role === "admin"
            ? '<div class="row" style="margin-top:16px"><small>' +
              (x.doc_id ? "来自品牌资料" : "基础产品") +
              "</small>" +
              btn("删除产品", "dropProduct:" + x.id, "badge bad") +
              "</div>"
            : "") +
          "</article>",
      )
      .join("") +
    "</div>"
  );
}
function team(data) {
  if (!tab)
    return (
      "<article>" +
      title("团队成员") +
      data
        .map((u) =>
          item(
            esc(u.username) +
              "　" +
              badge(roles[u.role]) +
              "　" +
              badge(
                u.enabled ? "启用中" : "已停用",
                u.enabled ? "good" : "bad",
              ),
            u.id === S.user.id
              ? "当前账号"
              : btn(
                  u.enabled ? "停用" : "启用",
                  "toggle:" + u.id + ":" + (u.enabled ? 0 : 1),
                ),
          ),
        )
        .join("") +
      "</article>"
    );
  return '<article class="chat"><form class="stack" id="member"><label>账号<input name="username" pattern="[a-zA-Z0-9_]{3,32}" required placeholder="3–32 位英文字母、数字或下划线"></label><label>密码<input type="password" name="password" autocomplete="new-password" minlength="10" maxlength="128" required placeholder="至少 10 位"></label><label>角色<select name="role"><option value="editor">营销人员 · 添加资料与创作</option><option value="reviewer">审核人员 · 审批稿件</option><option value="admin">管理员 · 全部权限</option></select></label><button class="primary">添加成员</button></form></article>';
}
async function go(n = 0, t = 0, task = null) {
  const seq = ++job;
  p = n;
  tab = t;
  base = task;
  detailId = 0;
  shell();
  const view = $("#view");
  view.innerHTML = empty("正在加载…");
  let html;
  if (p === 0) html = home();
  if (p === 1) {
    if (!tab) dialog = await api("/api/chat");
    html = knowledge();
  }
  if (p === 2) html = creation();
  if (p === 3) html = listing();
  if (p === 4) {
    report = await api("/api/analytics?days=" + days);
    html = analysis();
  }
  if (p === 5) html = products(await api("/api/products"));
  if (p === 6) html = team(await api("/api/users"));
  if (seq !== job) return;
  view.innerHTML = html;
  if (guest()) {
    if (!p)
      $("#view .grid article:last-child").innerHTML =
        title("探索篝火工作台") +
        item("了解品牌与产品", goto("浏览资料 →", 1, 1, "plain")) +
        item("查看营销案例", goto("创作记录 →", 2, 1, "plain")) +
        item("查看营销数据", goto("数据概览 →", 4, 0, "plain")) +
        '<p class="sub">当前展示公开示例。登录后进入团队的真实工作空间。</p>';
    if (p === 1 && !tab)
      $("#view .center small").textContent =
        "浏览示例问题，登录后可查询团队的品牌资料。";
    if (p === 2 && !tab)
      $("#view form small").textContent = "登录后可在团队工作台生成稿件。";
  }

  if ($("#results")) filter();
  $("nav .on")?.scrollIntoView({ inline: "nearest", block: "nearest" });
  for (const el of document.querySelectorAll(".history,.trend")) {
    el.scrollTop = el.scrollHeight;
    el.scrollLeft = el.scrollWidth;
  }
  window.scrollTo(0, 0);
}
async function openTask(id) {
  const t = await api("/api/tasks/" + id);
  detailId = id;
  $("#view").innerHTML = detail(t);
  window.scrollTo(0, 0);
}
async function run(fn, msg = "") {
  if (busy) return;
  busy = true;
  if (msg) note(msg, true);
  try {
    await fn();
    if ($("#notice").textContent === msg) note("");
  } catch (err) {
    note(err.message || "");
    if ($("#view")?.textContent === "正在加载…")
      $("#view").innerHTML = empty("加载失败，请点击刷新。");
  } finally {
    busy = false;
  }
}
document.addEventListener("click", (evt) => {
  const b = evt.target.closest("[data-do]");
  if (guest() && evt.target.closest("#view button:not([data-do]),#file")) {
    evt.preventDefault();
    return login();
  }
  if (!b) return;
  const [a, i, j] = b.dataset.do.split(":");
  run(async () => {
    if (guest() && ["rewrite", "download", "copy"].includes(a)) return login();
    switch (a) {
      case "cancelStock":
        return closeStock();
      case "stock": {
        closeStock();
        b.style.display = "none";
        b.insertAdjacentHTML("afterend", '<form id="stockForm" class="flex" style="gap:6px;justify-content:flex-end"><label style="margin:0">库存 <input name="quantity" type="number" inputmode="numeric" min="0" max="2147483647" step="1" required style="display:inline-block;width:108px;margin:0;padding:7px"></label><button type="submit" class="primary" style="padding:7px 12px">确定</button>' + btn("取消","cancelStock") + '</form>');
        const form = $("#stockForm");
        form.dataset.pid = i;
        const input = form.elements.quantity;
        input.value = b.parentElement.dataset.qty;
        input.focus();
        input.select();
        return;
      }
      case "login":
        return login();
      case "close":
        return $("#auth").close();
      case "dropProduct": {
        const name = b.closest("article").querySelector("h2").textContent;
        if (
          !confirm(
            "从产品中心删除「" +
              name +
              "」？原始品牌资料、基础库和历史记录仍保留。",
          )
        )
          return;
        const r = await api("/api/products/" + i + "/remove", {});
        await refresh();
        await go(5);
        note(r.warning || "已从产品中心移除");
        break;
      }
      case "remove": {
        const rec = (i === "docs" ? S.docs : S.tasks).find(
          (x) => x.id === Number(j),
        );
        if (
          !rec ||
          !confirm(
            "确认删除「" +
              (rec.title || rec.name) +
              "」？" +
              (i === "docs"
                ? "关联的知识库产品将移除，历史引用会保留。"
                : "创作和审批列表将同步移除，统计会更新。"),
          )
        )
          return;
        const r = await api("/api/remove/" + i + "/" + j, {});
        await refresh();
        await go(p, tab);
        note(r.warning || "已删除");
        break;
      }
      case "link": {
        const name = prompt(
          "产品名称将添加到资料正文首行",
          S.docs.find((x) => x.id === Number(i)).name,
        );
        if (!name?.trim()) return;
        const r = await api("/api/docs/" + i + "/product", {
          name: name.trim(),
        });
        await refresh();
        await go(5);
        note(r.warning || "已同步到产品中心");
        break;
      }
      case "go":
        return go(+i, +j);
      case "logout":
        await api("/api/logout", {});
        return visit();
      case "refresh":
        await refresh();
        if (detailId) {
          shell();
          return openTask(detailId);
        }
        return go(p, tab);
      case "back":
        return go(p, tab);
      case "detail":
        return openTask(+i);
      case "rewrite":
        return go(2, 0, await api("/api/tasks/" + detailId));
      case "compare":
        $("#old").innerHTML = block(
          "原稿 #" + i,
          (await api("/api/tasks/" + i)).result.copy,
        );
        break;
      case "copy":
        await navigator.clipboard.writeText($("#copy").textContent);
        note("已复制");
        break;
      case "days":
        days = +i;
        return go(4, tab);
      case "doc": {
        const d = await api("/api/docs/" + i);
        $("#docView").innerHTML = block(d.name, d.body);
        $("#docView").scrollIntoView();
        break;
      }
      case "new":
        thread = "";
        return go(1);
      case "sample":
        $("#ask textarea").value = b.textContent;
        $("#ask textarea").focus();
        break;
      case "toggle":
        if (confirm("确认更改该账号的使用权限？")) {
          await api("/api/users/status", { id: +i, enabled: !!+j });
          await go(6);
        }
        break;
      case "download": {
        const el = document.createElement("a");
        el.href = URL.createObjectURL(
          new Blob(["\ufeff" + $("#report").textContent], {
            type: "text/plain;charset=utf-8",
          }),
        );
        el.download = "篝火-品牌营销报告.txt";
        el.click();
        setTimeout(() => URL.revokeObjectURL(el.href), 1500);
        break;
      }
    }
  });
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "keyword") filter();
});
document.addEventListener("change", (ev) => {
  const el = ev.target;
  if (["channel", "status"].includes(el.id)) filter();
  if (el.name === "channel")
    $("#task textarea[name=brief]").value = S.prompts[el.value];
  if (el.id === "threads") {
    thread = el.value;
    run(() => go(1));
  }
  if (guest() && el.id === "file") {
    el.value = "";
    return login();
  }
  if (el.id === "file" && el.files[0])
    run(async () => {
      const file = el.files[0],
        fd = new FormData();
      if (file.size > 5242880) throw Error("文件超过 5 MB");
      fd.append("file", file);
      const r = await api("/api/parse", fd);
      $("#doc input[name=name]").value = file.name.slice(0, 100);
      $("#doc textarea").value = r.body;
      note("解析完成，请核对正文后保存。");
    }, "正在解析文件…");
});
document.addEventListener("submit", (ev) => {
  ev.preventDefault();
  const f = ev.target,
    d = Object.fromEntries(new FormData(f)),
    value = ev.submitter?.value;
  if (guest() && f.id !== "login") return login();
  const lastId = detailId;
  run(
    async () => {
      switch (f.id) {
        case "stockForm": {
          const quantity = Number(d.quantity);
          if (!d.quantity || !Number.isInteger(quantity) || quantity < 0 || quantity > 2147483647)
            return note("请输入 0 到 2147483647 之间的整数");
          const result = await api("/api/products/" + f.dataset.pid + "/stock", {quantity});
          await refresh();
          await go(5);
          note(result.warning || "库存已更新");
          break;
        }
        case "login":
          try {
            await api("/api/login", d);
          } catch (e) {
            $("#authError").textContent = e.message;
            return;
          }
          $("#auth").close();
          $("#auth").innerHTML = "";
          const fields = [
            ...document.querySelectorAll(
              "#view textarea[name],#view input[name],#view select[name]",
            ),
          ].map((x) => [x.name, x.value]);
          await refresh();
          await go(p, tab);
          for (const [key, val] of fields) {
            const field = document.querySelector('#view [name="' + key + '"]');
            if (field) {
              field.value = val;
            }
          }
          note("已进入团队工作台，请核对后提交。");
          return;
        case "doc": {
          if (d.product?.trim()) {
            if (/[，,。；;|]/.test(d.product))
              throw Error("产品名请勿包含分隔符");
            d.body = "产品名称：" + d.product.trim() + "\n" + d.body;
            if (d.body.length > 12000)
              throw Error("加上产品名后正文超长，请缩短");
          }
          delete d.product;
          let r = await api("/api/doc", d);
          await refresh();
          await go(1, 1);
          note(r.warning || "资料已保存");
          break;
        }
        case "ask":
          if (value === "search") {
            const r = await api("/api/search", d);
            $("#hits").innerHTML = sources(r.refs) || empty("无匹配资料");
            if ($("#hits details")) $("#hits details").open = true;
          } else {
            d.thread = thread;
            thread = (await api("/api/ask", d)).thread;
            await go(1);
          }
          break;
        case "task": {
          if (base) d.base = base.id;
          let r = await api("/api/task", d);
          await refresh();
          await go(3);
          await openTask(r.id);
          break;
        }
        case "audit":
          await api("/api/audit", {
            id: detailId,
            status: value,
            note: d.note,
          });
          await refresh();
          await go(3, 2);
          await openTask(lastId);
          break;
        case "member":
          await api("/api/users", d);
          await go(6);
          break;
      }
    },
    f.id === "task" ? "正在检索、策划与生成，请稍候…" : "处理中…",
  );
});
run(async () => {
  await refresh();
  await go();
});

function stockControl(x) {
  const label = (x.stock == null ? "库存未填" : "库存 " + x.stock);
  if (guest() || S.user.role !== "admin") return badge(label);
  return '<div style="margin-left:auto" data-qty="' + esc(x.stock ?? "") + '">' +
    btn(label + " · 修改", "stock:" + x.id, "badge") + "</div>";
}
function closeStock() {
  const form = $("#stockForm");
  if (!form) return;
  form.previousElementSibling.style.display = "";
  form.remove();
}
