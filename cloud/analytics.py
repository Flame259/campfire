import json
import pandas as pd
from datetime import datetime


def task_report(tasks, days=0, today=None):
    import math

    today = pd.Timestamp(today or datetime.now()).normalize()
    data = []
    for t in tasks:
        r = t["result"]
        if isinstance(r, str):
            r = json.loads(r)
        mode = r.get("generation_mode") or (
            "AI" if r.get("structured") or r.get("brief") else "未标记"
        )
        sec = r.get("seconds")
        valid = (
            mode == "AI"
            and isinstance(sec, (float, int))
            and math.isfinite(sec)
            and sec >= 0
        )
        data.append(
            [
                t["created"][:10],
                t["channel"],
                t["status"],
                bool(r.get("base")),
                mode,
                sec if valid else None,
            ]
        )
    df = pd.DataFrame(
        data, columns=["date", "channel", "status", "rewrite", "mode", "seconds"]
    )
    if days:
        start = today - pd.Timedelta(days=days - 1)
        df = df[df.date.between(str(start.date()), str(today.date()))]
    total = len(df)
    counts = df.status.value_counts().to_dict()
    passed = int(counts.get("已通过", 0))
    rejected = int(counts.get("已驳回", 0))
    reviewed = passed + rejected
    samples = pd.to_numeric(df.seconds, errors="coerce").dropna()
    daily = df.date.value_counts().to_dict()
    dates = (
        pd.date_range(end=today, periods=days).strftime("%Y-%m-%d")
        if days
        else sorted(daily)
    )
    return dict(
        total=total,
        passed=passed,
        rejected=rejected,
        pending=int(counts.get("待审批", 0)),
        reviewed=reviewed,
        review_rate=round(100 * reviewed / total, 1) if total else None,
        pass_rate=round(100 * passed / reviewed, 1) if reviewed else None,
        ai=int((df["mode"] == "AI").sum()),
        rewrites=int(df.rewrite.sum()),
        mean_seconds=round(float(samples.mean()), 2) if len(samples) else None,
        samples=len(samples),
        channels={k: int(v) for k, v in df.channel.value_counts().items()},
        trend={k: int(daily.get(k, 0)) for k in dates},
    )
