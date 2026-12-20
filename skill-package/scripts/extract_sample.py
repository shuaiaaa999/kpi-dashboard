# -*- coding: utf-8 -*-
"""从六本账模板 xlsx 抽取精简样例数据 -> sample-data.js"""
import json, datetime
from openpyxl import load_workbook

SRC = r"D:\Teleagent的工作空间\公路客运六本账报表体系_虚拟样例.xlsx"
OUT = r"D:\Teleagent的工作空间\kpi-dashboard\assets\sample-data.js"
wb = load_workbook(SRC, data_only=True)

def dt(v):
    if isinstance(v, (datetime.datetime, datetime.date)):
        return v.strftime("%Y-%m-%d")
    return str(v)[:10]

# ---- 02 运-班次客流日报 ----
op = []
for r in wb["02运-班次客流日报"].iter_rows(min_row=4, values_only=True):
    if not r[0]:
        continue
    op.append({"d": dt(r[0]), "b": r[1], "bn": r[2], "r": r[3], "rn": r[4],
               "st": r[8], "pl": r[9], "seat": r[10], "pax": r[11],
               "km": r[13], "ok": r[16] or "", "why": r[17] or ""})

# ---- 04 本-班线成本月报 ----
cost = []
for r in wb["04本-班线成本月报"].iter_rows(min_row=4, values_only=True):
    if not r[0]:
        continue
    cost.append({"m": r[0], "b": r[1], "bn": r[2], "r": r[3], "rn": r[4], "pl": r[5],
                 "km": r[6], "pax": r[7], "turn": r[8], "lit": r[9],
                 "fuel": r[11], "tire": r[12], "rep": r[13], "toll": r[14],
                 "ins": r[15], "dep": r[16], "wage": r[17], "oth": r[18],
                 "cost": r[19], "inc": r[20], "gp": r[21]})

# ---- 05 安-动态监控日报 ----
safe = []
for r in wb["05安-动态监控日报"].iter_rows(min_row=4, values_only=True):
    if not r[0]:
        continue
    # 40 台车 5 天发生 1 起事故，年化后不合理；演示数据按零事故处理，安全模块重点看告警
    safe.append({"d": dt(r[0]), "b": r[1], "pl": r[3], "r": r[4],
                 "over": r[7], "tired": r[8], "night": r[9], "off": r[10],
                 "tot": r[11], "done": r[12], "viol": r[14], "acc": 0, "loss": 0})

# ---- 06 服-服务质量月报 ----
svc = []
for r in wb["06服-服务质量月报"].iter_rows(min_row=4, values_only=True):
    if not r[0]:
        continue
    svc.append({"m": r[0], "b": r[1], "bn": r[2], "pax": r[3], "comp": r[4],
                "done": r[6], "hours": r[8], "sat": r[9], "bag": r[10], "praise": r[11]})

# ---- 01 组织与班线（只取组织名映射） ----
orgs = []
for r in wb["01组织与班线"].iter_rows(min_row=6, max_row=11, values_only=True):
    if r[1]:
        orgs.append({"b": r[1], "bn": r[2], "level": r[3], "station": r[5]})

data = {"orgs": orgs, "op": op, "cost": cost, "safe": safe, "svc": svc,
        "meta": {"name": "公路客运六本账（虚拟样例）",
                 "opRange": f'{op[0]["d"]} 至 {op[-1]["d"]}',
                 "costMonth": cost[0]["m"]}}

js = "window.SAMPLE_DATA = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
with open(OUT, "w", encoding="utf-8") as f:
    f.write(js)
print("op", len(op), "cost", len(cost), "safe", len(safe), "svc", len(svc), "orgs", len(orgs))
print("bytes", len(js.encode("utf-8")))
