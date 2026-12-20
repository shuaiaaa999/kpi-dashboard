# -*- coding: utf-8 -*-
import random, datetime
import xlsxwriter

random.seed(20261220)
OUT = r"D:\Teleagent的工作空间\公路客运六本账报表体系_虚拟样例.xlsx"

NAVY = "#1F3864"
LIGHT = "#F2F5FA"
GRID = "#BFBFBF"
FONT = "微软雅黑"

# ================= 主数据 =================
ORGS = [("HQ", "集团总部"), ("C01", "第一分公司"), ("C02", "第二分公司"),
        ("C03", "第三分公司"), ("C04", "第四分公司"), ("C05", "第五分公司")]
BR = ORGS[1:]
STATION = {b: n.replace("分公司", "") + "客运站" for b, n in BR}
TOWNS = ["望江镇", "青溪镇", "龙岗乡", "白鹭洲", "梅岭镇", "樟树乡", "赤湖镇", "黄沙乡", "溪霞镇", "石埠乡",
         "安和县", "进贤镇", "胡坊乡", "长埠镇", "南矶乡", "塘南镇", "泾口乡", "幽兰镇", "塔城乡", "蒋巷镇"]
RTYPE = ["县际班线", "市际班线", "城乡公交", "定制客运"]
KM_POOL = [26, 34, 45, 58, 72, 86, 95, 110, 128, 145, 168, 182]

routes = []
i = 0
for b, bn in BR:
    for k in range(4):
        i += 1
        km = KM_POOL[(i * 5) % len(KM_POOL)]
        routes.append({
            "code": f"R{i:03d}", "name": f"{STATION[b]}—{TOWNS[i-1]}", "branch": b, "branch_name": bn,
            "km": km, "trips": [8, 10, 12, 16, 18, 22][(i * 3) % 6], "fare": max(5, round(km * 0.36)),
            "rtype": RTYPE[k],
        })

XING = list("赵钱孙李周吴郑王冯陈卫蒋沈韩杨朱秦许何吕施张孔曹严华金魏陶姜")
MING = ["建国", "志强", "海涛", "文军", "永红", "国庆", "少华", "明辉", "德胜", "小龙",
        "立新", "春林", "伟", "鹏", "磊", "勇", "斌", "涛", "刚", "军"]

vehicles = []
n = 0
for b, bn in BR:
    for k in range(8):
        n += 1
        seats = [19, 25, 33, 37, 45, 49][(n * 5) % 6]
        vehicles.append({
            "plate": f"赣A·{chr(75 + n % 6)}{n:04d}", "branch": b, "branch_name": bn,
            "seats": seats,
            "vtype": "大型高一级" if seats >= 33 else ("中型中级" if seats >= 25 else "小型中级"),
            "fuel": ["柴油", "柴油", "柴油", "CNG"][n % 4],
            "brand": ["宇通ZK6122", "金龙XMQ6119", "中通LCK6108", "安凯HFF6909", "海格KLQ6109"][n % 5],
            "reg": datetime.date(2015 + n % 9, 1 + n % 12, 1 + n % 28),
            "tech": "一级" if n % 5 else "二级",
            "driver_id": f"D{n:03d}",
            "driver_name": XING[(n * 7) % len(XING)] + MING[(n * 3) % len(MING)],
            "drive_years": 3 + (n * 5) % 23,
            "points": [0, 0, 0, 0, 3, 6, 0, 0, 9, 0][n % 10],
        })

bv = {b: [v for v in vehicles if v["branch"] == b] for b, _ in BR}
rv = {}
for b, _ in BR:
    rr = [r for r in routes if r["branch"] == b]
    for idx, r in enumerate(rr):
        rv[r["code"]] = [bv[b][idx * 2], bv[b][idx * 2 + 1]]
vr = {}
for rc, vs in rv.items():
    for v in vs:
        vr.setdefault(v["plate"], []).append(rc)

DATES = [datetime.date(2026, 12, d) for d in range(16, 21)]

# ================= 02 运-班次客流日报 =================
op = []
for d in DATES:
    for r in routes:
        for k in range(2):
            v = rv[r["code"]][k]
            plan = datetime.time(8, 0) if k == 0 else datetime.time(14, 30)
            x = random.random()
            if x < 0.05:
                status, actual, pax, ontime, reason = "停班", None, 0, "", "道路施工临时管制"
            elif x < 0.12:
                status = "加班"
                actual = (datetime.datetime.combine(d, plan) + datetime.timedelta(minutes=random.randint(0, 4))).time()
                pax = int(v["seats"] * random.uniform(0.50, 0.99)); ontime = "是"; reason = ""
            else:
                status = "正班"
                actual = (datetime.datetime.combine(d, plan) + datetime.timedelta(minutes=random.randint(-2, 9))).time()
                pax = int(v["seats"] * random.uniform(0.42, 0.95))
                ontime = "是" if random.random() > 0.13 else "否"
                reason = ""
            op.append({"date": d, "branch": r["branch"], "branch_name": r["branch_name"],
                       "rcode": r["code"], "rname": r["name"], "trip": plan.strftime("%H:%M"),
                       "plan": plan, "actual": actual, "status": status, "plate": v["plate"],
                       "seats": v["seats"], "pax": pax,
                       "prefer": int(pax * random.uniform(0.06, 0.16)), "km": r["km"],
                       "ontime": ontime, "reason": reason})

# ================= 03 收-票务营收日报 =================
rev = []
for d in DATES:
    for r in routes:
        recs = [x for x in op if x["date"] == d and x["rcode"] == r["code"]]
        total = sum(x["pax"] for x in recs)
        if total <= 0:
            continue
        w = int(total * random.uniform(0.42, 0.52))
        s = int(total * random.uniform(0.08, 0.13))
        o = int(total * random.uniform(0.27, 0.35))
        t = max(total - w - s - o, 0)
        fare = r["fare"]
        amt = lambda c: round(c * fare * random.uniform(0.985, 1.0), 2)
        kw, ks, ko, kt = amt(w), amt(s), amt(o), amt(t)
        gross = kw + ks + ko + kt
        refund_n = int(total * random.uniform(0.005, 0.022))
        rev.append({"date": d, "branch": r["branch"], "branch_name": r["branch_name"],
                    "rcode": r["code"], "rname": r["name"],
                    "w": w, "s": s, "o": o, "t": t, "total": total,
                    "kw": kw, "ks": ks, "ko": ko, "kt": kt, "gross": gross,
                    "refund_n": refund_n, "refund_a": round(refund_n * fare, 2),
                    "station_fee": round(total * 1.5, 2)})

# ================= 04 本-班线成本月报 =================
cost = []
for v in vehicles:
    rc = vr[v["plate"]][0]
    r = next(x for x in routes if x["code"] == rc)
    rounds = max(2, round(220 / r["km"]))
    mon_km = r["km"] * rounds * 2 * 30 * 0.90
    load = random.uniform(0.62, 0.82) if r["km"] < 60 else random.uniform(0.56, 0.78)
    if random.random() < 0.18:
        load = random.uniform(0.30, 0.42)
    mon_pax = int(v["seats"] * load * rounds * 2 * 27)
    turnover = mon_pax * r["km"]
    income = round(mon_pax * r["fare"] * random.uniform(0.76, 0.84), 2)
    l100 = (13 + v["seats"] * 0.30) * (1.0 if v["fuel"] == "柴油" else 1.10)
    liters = round(mon_km * l100 / 100, 1)
    price = 7.38 if v["fuel"] == "柴油" else 4.65
    fuel_fee = round(liters * price, 2)
    tire = round(mon_km / 80000 * 6 * 1250, 2)
    repair = round(mon_km * 0.085 + random.uniform(200, 900), 2)
    toll = round(mon_km * (0.45 if r["km"] >= 80 else 0.12), 2)
    insure = round(random.uniform(800, 1100), 2)
    deprec = round((360000 + v["seats"] * 6000) / 6 / 12, 2)
    wage = round(16000 if r["km"] >= 100 else (12600 if r["km"] >= 60 else 10200), 2)
    other = round(income * 0.15 + mon_km * 0.05, 2)
    tot = fuel_fee + tire + repair + toll + insure + deprec + wage + other
    cost.append({"month": "2026-11", "branch": v["branch"], "branch_name": v["branch_name"],
                 "rcode": r["code"], "rname": r["name"], "plate": v["plate"],
                 "km": round(mon_km, 1), "pax": mon_pax, "turnover": turnover,
                 "liters": liters, "fuel_fee": fuel_fee, "tire": tire, "repair": repair,
                 "toll": toll, "insure": insure, "deprec": deprec, "wage": wage, "other": other,
                 "total": round(tot, 2), "income": income})

# ================= 05 安-动态监控日报 =================
safe = []
for d in DATES:
    for v in vehicles:
        rc = vr[v["plate"]][0]
        over = random.choice([0, 0, 0, 1, 1, 2, 3])
        tired = random.choice([0, 0, 0, 0, 1, 1])
        night = random.choice([0, 0, 0, 0, 0, 1])
        off = random.choice([0, 0, 0, 1, 1])
        tot = over + tired + night + off
        done = tot if random.random() > 0.08 else max(tot - 1, 0)
        acc = 1 if (d.day == 18 and v["plate"] == vehicles[7]["plate"]) else 0
        safe.append({"date": d, "branch": v["branch"], "branch_name": v["branch_name"],
                     "plate": v["plate"], "rcode": rc, "did": v["driver_id"],
                     "online": round(random.uniform(0.93, 0.999), 4),
                     "over": over, "tired": tired, "night": night, "off": off,
                     "tot": tot, "done": done, "viol": random.choice([0, 0, 0, 0, 1]),
                     "acc": acc, "loss": round(random.uniform(800, 4200), 2) if acc else 0})

# ================= 06 服-服务质量月报 =================
svc = []
for mn, mm in [("2026-09", 9), ("2026-10", 10), ("2026-11", 11)]:
    for b, bn in BR:
        tot = sum(c["pax"] for c in cost if c["branch"] == b)
        if mn == "2026-11":
            pax = tot
        elif mn == "2026-10":
            pax = int(tot * random.uniform(0.93, 1.05))
        else:
            pax = int(tot * random.uniform(0.88, 1.02))
        comp = random.randint(2, 9)
        done = comp if random.random() > 0.1 else comp - 1
        svc.append({"month": mn, "branch": b, "branch_name": bn, "pax": pax, "comp": comp,
                    "done": done, "hours": round(random.uniform(6, 40), 1),
                    "sat": round(random.uniform(82, 95), 1),
                    "bag": random.randint(0, 3), "praise": random.randint(2, 15)})

# ================= 生成工作簿 =================
wb = xlsxwriter.Workbook(OUT, {"constant_memory": False})
BASE = {"font_name": FONT, "font_size": 10, "valign": "vcenter", "border": 1, "border_color": GRID}
F = {}
def mk(key, **kw):
    f = {**BASE, **kw}
    F[key] = wb.add_format(f)
    return F[key]

mk("title", bold=True, font_size=16, font_color=NAVY, border=0, align="left")
mk("sub", font_size=9, font_color="#595959", border=0, align="left")
mk("h", bold=True, font_size=10, font_color="#FFFFFF", bg_color=NAVY, align="center",
   text_wrap=True, valign="vcenter")
mk("sec", bold=True, font_size=11, font_color=NAVY, border=0, align="left")
for alt in (False, True):
    bg = LIGHT if alt else "#FFFFFF"
    sfx = "_a" if alt else ""
    mk("txt" + sfx, align="left", bg_color=bg, text_wrap=False)
    mk("ctr" + sfx, align="center", bg_color=bg)
    mk("int" + sfx, num_format="#,##0", bg_color=bg, align="right")
    mk("dec" + sfx, num_format="#,##0.0", bg_color=bg, align="right")
    mk("dec2" + sfx, num_format="#,##0.00", bg_color=bg, align="right")
    mk("pct" + sfx, num_format="0.0%", bg_color=bg, align="right")
    mk("date" + sfx, num_format="yyyy-mm-dd", bg_color=bg, align="center")
    mk("time" + sfx, num_format="hh:mm", bg_color=bg, align="center")
mk("tot_txt", bold=True, align="center", bg_color="#D9E2F3", font_color=NAVY)
mk("tot_int", bold=True, num_format="#,##0", bg_color="#D9E2F3", align="right", font_color=NAVY)
mk("tot_dec2", bold=True, num_format="#,##0.00", bg_color="#D9E2F3", align="right", font_color=NAVY)
mk("tot_pct", bold=True, num_format="0.0%", bg_color="#D9E2F3", align="right", font_color=NAVY)
mk("note", font_size=9, font_color="#595959", border=0, text_wrap=True, valign="top")
mk("body", text_wrap=True, valign="top")
mk("key", bold=True, font_color="#C00000")

def fmt(kind, alt):
    return F.get(kind + ("_a" if alt else ""), F.get(kind, F["txt"]))

KIND = {"txt": "txt", "code": "ctr", "int": "int", "dec": "dec", "dec2": "dec2",
        "pct": "pct", "date": "date", "time": "time"}

def build(ws, title, subtitle, cols, widths):
    ncol = len(cols)
    ws.merge_range(0, 0, 0, ncol - 1, title, F["title"])
    ws.set_row(0, 30)
    if subtitle:
        ws.merge_range(1, 0, 1, ncol - 1, subtitle, F["sub"])
        ws.set_row(1, 18)
        hrow = 2
    else:
        hrow = 1
    for c, (name, w, _k) in enumerate(cols):
        ws.set_column(c, c, w)
        ws.write(hrow, c, name, F["h"])
    ws.set_row(hrow, 34)
    ws.freeze_panes(hrow + 1, 0)
    return hrow + 1

def close_sheet(ws, hrow, last_row, ncol):
    if last_row > hrow:
        ws.autofilter(hrow, 0, last_row - 1, ncol - 1)
        ws.set_landscape(); ws.set_paper(9); ws.fit_to_pages(1, 0)
        ws.repeat_rows(hrow, hrow)

# ---------------- 00 使用说明 ----------------
ws = wb.add_worksheet("00使用说明")
ws.hide_gridlines(0)
ws.set_column(0, 0, 3); ws.set_column(1, 1, 17); ws.set_column(2, 2, 19)
ws.set_column(3, 3, 19); ws.set_column(4, 4, 15); ws.set_column(5, 5, 26); ws.set_column(6, 6, 25)
ws.set_landscape(); ws.set_paper(9); ws.fit_to_pages(1, 2)
ws.set_margins(0.4, 0.4, 0.45, 0.45)
ws.merge_range("B1:G1", "公路客运企业六本账报表体系（虚拟样例）", F["title"])
ws.set_row(0, 34)
ws.merge_range("B2:G2", "结构：集团总部 + 5 家分公司 ｜ 数据周期：运营与安全 2026-12-16 至 12-20，成本与质量 2026年11月 ｜ 全部数据为演示用虚拟数据",
               F["sub"])

y = 3
ws.write(y, 0, "一、设计原则：三减一并", F["sec"]); y += 1
rules = [
    ("1 统一编码", "分公司代码、班线代码、车牌号、驾驶员工号四类编码跨表通用；全库只认「分公司代码/名称」「班线代码/名称」「车牌号」「驾驶员工号」四种叫法，不再出现「单位/所属公司/车队编号」等别名。"),
    ("2 合并同类报表", "班次执行与客流运量原本是两张表，共 8 个重复字段（日期、分公司、班线、班次、车号、座位、发车时刻），已合并为《02运-班次客流日报》一张，一行等于一个班次。"),
    ("3 派生字段用公式", "实载率、正班率、准点率、人均票价、百公里油耗、单位人公里成本、毛利率、投诉率、闭环率、车龄共 10 个指标全部由公式推导，不重复填报，改数即联动。"),
    ("4 主数据不外扩", "车型、核定座位、班线里程、注册日期只在台账里维护一次，业务表只引用代码，避免同一事实多处修改、口径打架。"),
]
for k, t in rules:
    ws.write(y, 1, k, F["key"]); ws.merge_range(y, 2, y, 6, t, F["body"]); ws.set_row(y, 38); y += 1

y += 1
ws.write(y, 0, "二、报表目录", F["sec"]); y += 1
heads = ["账本", "报表名称", "周期", "主要使用者", "核心指标", "一行代表什么"]
for c, h in enumerate(heads, 1):
    ws.write(y, c, h, F["h"])
ws.set_row(y, 26); y += 1
catalog = [
    ("基础", "01组织与班线", "年度维护", "运营部/财务部", "组织与线路主数据", "一个组织或一条班线"),
    ("运", "02运-班次客流日报", "日", "调度中心", "实载率、正班率、准点率", "某日某班线某班次"),
    ("收", "03收-票务营收日报", "日", "票务/财务", "票款收入、渠道、退票", "某日某班线的全部售票"),
    ("本", "04本-班线成本月报", "月", "财务/经营分析", "单车毛利、单位人公里成本、百公里油耗", "某月某车在某班线的成本效益"),
    ("安", "05安-动态监控日报", "日", "安全部", "告警数、闭环率、事故率", "某日某车的监控与安全记录"),
    ("服", "06服-服务质量月报", "月", "客服/分公司", "投诉率、办结率、满意度", "某月某分公司的服务表现"),
    ("资", "07资-车辆人员台账", "月", "机务/人力资源", "完好率、工作率、车龄、记分", "一台车及其定车驾驶员"),
    ("汇总", "08汇总看板", "月/周", "总经理/总部", "六大核心指标横向对比", "一个分公司的月度画像"),
]
for row in catalog:
    for c, v in enumerate(row, 1):
        ws.write(y, c, v, F["txt"] if c in (1, 4, 5, 6) else F["ctr"])
    ws.set_row(y, 22); y += 1

y += 1
ws.set_h_pagebreaks([y - 1])
ws.write(y, 0, "三、公共字段字典（同一字段全库同名同口径）", F["sec"]); y += 1
for c, h in enumerate(["字段名", "类型"], 1):
    ws.write(y, c, h, F["h"])
ws.merge_range(y, 3, y, 4, "口径说明", F["h"])
ws.write(y, 5, "出现报表", F["h"])
ws.set_row(y, 26); y += 1
dic = [
    ("统计日期", "日期", "业务发生当日，统一 yyyy-mm-dd", "02/03/05"),
    ("统计月份", "文本", "统一 yyyy-mm，月度报表专用", "04/06"),
    ("分公司代码", "文本", "HQ 为总部，C01-C05 为五家分公司", "02-07"),
    ("分公司名称", "文本", "与代码一一对应，随代码联动", "02-07"),
    ("班线代码", "文本", "R101-R120，一线一码固定", "02-05"),
    ("班线名称", "文本", "起讫站写法统一为「起点站—终点站」", "02-05"),
    ("车牌号", "文本", "车辆唯一标识，含省份简称与点号", "02-07"),
    ("驾驶员工号", "文本", "D001-D040，定车定人，不与姓名混用", "05/07"),
    ("核定座位", "整数", "行驶证核定载客数，只维护在台账", "02/07"),
    ("客运周转量", "数值", "售票人数 × 平均运距，单位人公里", "02/04"),
]
for row in dic:
    ws.write(y, 1, row[0], F["txt"]); ws.write(y, 2, row[1], F["ctr"])
    ws.merge_range(y, 3, y, 4, row[2], F["txt"]); ws.write(y, 5, row[3], F["ctr"])
    ws.set_row(y, 22); y += 1

y += 1
ws.write(y, 0, "四、填报要求", F["sec"]); y += 1
notes = [
    "1. 六本账只做「记账」，不做二次加工：日报只录原始量（班次、人数、金额、告警），比率一律由公式算。",
    "2. 停班班次必须登记原因，且不计入实载率与准点率分母，避免指标被拉低失真。",
    "3. 票务日报的售票张数应与班次客流日报的人数相互校验，差额超过 2% 必须说明（联程、改签、跨日结算）。",
    "4. 成本月报按「车 × 班线」核算，一台车当月跑两条线时拆两行，禁止按分公司整体分摊。",
    "5. 汇总看板的指标全部引用明细表，禁止手工填数；口径变更先改本页字典，再改表。",
]
for t in notes:
    ws.merge_range(y, 1, y, 6, t, F["note"]); ws.set_row(y, 18); y += 1
ws.print_area(0, 0, y, 6)

# ---------------- 01 组织与班线 ----------------
ws = wb.add_worksheet("01组织与班线")
ws.set_column(0, 0, 3)
ws.merge_range("B1:J1", "01 组织架构与班线台账（主数据）", F["title"]); ws.set_row(0, 30)
ws.merge_range("B2:J2", "组织与线路的基础信息只在此维护一次，其余报表通过代码引用", F["sub"])
r = 3
ws.merge_range(r, 1, r, 9, "1. 组织架构", F["sec"]); r += 1
oh = ["机构代码", "机构名称", "层级", "上级机构", "所属站场", "在册车辆", "在册驾驶员", "管辖班线数", "备注"]
for c, h in enumerate(oh, 1):
    ws.write(r, c, h, F["h"])
ws.set_row(r, 28); r += 1
for code, name in ORGS:
    if code == "HQ":
        vals = [code, name, "集团", "—", "集团调度中心", sum(len(bv[b]) for b, _ in BR), 40, len(routes), "管理与考核主体"]
    else:
        vals = [code, name, "分公司", "HQ", STATION[code], len(bv[code]), 8, 4, "经营与安全责任主体"]
    for c, v in enumerate(vals, 1):
        ws.write(r, c, v, F["int"] if c in (6, 7, 8) else F["txt"])
    ws.set_row(r, 22); r += 1

r += 1
ws.merge_range(r, 1, r, 9, "2. 班线台账", F["sec"]); r += 1
rh = ["班线代码", "班线名称", "起点站", "终点站", "所属分公司", "单程里程(km)", "日计划班次", "全程票价(元)", "线路类型"]
for c, h in enumerate(rh, 1):
    ws.write(r, c, h, F["h"])
ws.set_row(r, 28); r += 1
for x in routes:
    a, b = x["name"].split("—")
    vals = [x["code"], x["name"], a, b, x["branch"], x["km"], x["trips"], x["fare"], x["rtype"]]
    for c, v in enumerate(vals, 1):
        ws.write(r, c, v, F["int"] if c in (6, 7, 8) else F["txt"])
    ws.set_row(r, 22); r += 1
ws.set_landscape(); ws.set_paper(9); ws.fit_to_pages(1, 1); ws.set_margins(0.4, 0.4, 0.45, 0.45)

# ---------------- 02 运 ----------------
ws = wb.add_worksheet("02运-班次客流日报")
cols = [("统计日期", 11, "date"), ("分公司代码", 9, "code"), ("分公司名称", 12, "txt"),
        ("班线代码", 9, "code"), ("班线名称", 22, "txt"), ("班次", 8, "code"),
        ("计划发车", 9, "time"), ("实际发车", 9, "time"), ("运行状态", 9, "code"),
        ("车牌号", 12, "code"), ("核定座位", 9, "int"), ("售票人数", 9, "int"),
        ("其中优待票", 10, "int"), ("平均运距(km)", 11, "dec"), ("客运周转量(人公里)", 15, "int"),
        ("实载率", 9, "pct"), ("准点", 7, "code"), ("停班原因", 24, "txt")]
h = build(ws, "02 运-班次客流日报", "一行 = 某日某班线某班次；实载率与周转量由公式计算，不重复填报。停班班次只登记原因，不计入实载率与准点率。", cols, [c[1] for c in cols])
for i, x in enumerate(op):
    a = i % 2 == 1
    rr = h + i
    ws.write_datetime(rr, 0, x["date"], fmt("date", a))
    ws.write(rr, 1, x["branch"], fmt("ctr", a)); ws.write(rr, 2, x["branch_name"], fmt("txt", a))
    ws.write(rr, 3, x["rcode"], fmt("ctr", a)); ws.write(rr, 4, x["rname"], fmt("txt", a))
    ws.write(rr, 5, x["trip"], fmt("ctr", a))
    ws.write_datetime(rr, 6, datetime.datetime.combine(x["date"], x["plan"]), fmt("time", a))
    if x["actual"]:
        ws.write_datetime(rr, 7, datetime.datetime.combine(x["date"], x["actual"]), fmt("time", a))
    else:
        ws.write_blank(rr, 7, None, fmt("time", a))
    ws.write(rr, 8, x["status"], fmt("ctr", a)); ws.write(rr, 9, x["plate"], fmt("ctr", a))
    ws.write_number(rr, 10, x["seats"], fmt("int", a))
    ws.write_number(rr, 11, x["pax"], fmt("int", a))
    ws.write_number(rr, 12, x["prefer"], fmt("int", a))
    ws.write_number(rr, 13, x["km"], fmt("dec", a))
    ws.write_formula(rr, 14, f"=IFERROR(L{rr+1}*N{rr+1},0)", fmt("int", a), x["pax"] * x["km"])
    ws.write_formula(rr, 15, f"=IFERROR(L{rr+1}/K{rr+1},0)", fmt("pct", a),
                     round(x["pax"] / x["seats"], 4) if x["seats"] else 0)
    ws.write(rr, 16, x["ontime"], fmt("ctr", a)); ws.write(rr, 17, x["reason"], fmt("txt", a))
LAST02 = h + len(op)
close_sheet(ws, h, LAST02, len(cols))

# ---------------- 03 收 ----------------
ws = wb.add_worksheet("03收-票务营收日报")
cols = [("统计日期", 11, "date"), ("分公司代码", 9, "code"), ("分公司名称", 12, "txt"),
        ("班线代码", 9, "code"), ("班线名称", 22, "txt"),
        ("窗口张数", 9, "int"), ("自助张数", 9, "int"), ("网售张数", 9, "int"), ("代售张数", 9, "int"),
        ("售票总张数", 10, "int"),
        ("窗口票款", 11, "dec2"), ("自助票款", 11, "dec2"), ("网售票款", 11, "dec2"), ("代售票款", 11, "dec2"),
        ("票款收入", 12, "dec2"), ("网售收入占比", 11, "pct"),
        ("退票张数", 9, "int"), ("退票金额", 11, "dec2"), ("站务费收入", 11, "dec2"),
        ("实收金额", 12, "dec2"), ("人均票价", 10, "dec2")]
h = build(ws, "03 收-票务营收日报", "一行 = 某日某班线的全部售票；渠道拆成四列而非四行，避免同一班线重复登记日期与班线信息。", cols, [c[1] for c in cols])
for i, x in enumerate(rev):
    a = i % 2 == 1
    rr = h + i
    ws.write_datetime(rr, 0, x["date"], fmt("date", a))
    ws.write(rr, 1, x["branch"], fmt("ctr", a)); ws.write(rr, 2, x["branch_name"], fmt("txt", a))
    ws.write(rr, 3, x["rcode"], fmt("ctr", a)); ws.write(rr, 4, x["rname"], fmt("txt", a))
    for j, k in enumerate(["w", "s", "o", "t"]):
        ws.write_number(rr, 5 + j, x[k], fmt("int", a))
    ws.write_formula(rr, 9, f"=SUM(F{rr+1}:I{rr+1})", fmt("int", a), x["total"])
    for j, k in enumerate(["kw", "ks", "ko", "kt"]):
        ws.write_number(rr, 10 + j, x[k], fmt("dec2", a))
    ws.write_formula(rr, 14, f"=SUM(K{rr+1}:N{rr+1})", fmt("dec2", a), round(x["gross"], 2))
    ws.write_formula(rr, 15, f"=IFERROR(M{rr+1}/O{rr+1},0)", fmt("pct", a),
                     round(x["ko"] / x["gross"], 4) if x["gross"] else 0)
    ws.write_number(rr, 16, x["refund_n"], fmt("int", a))
    ws.write_number(rr, 17, x["refund_a"], fmt("dec2", a))
    ws.write_number(rr, 18, x["station_fee"], fmt("dec2", a))
    ws.write_formula(rr, 19, f"=O{rr+1}-R{rr+1}+S{rr+1}", fmt("dec2", a),
                     round(x["gross"] - x["refund_a"] + x["station_fee"], 2))
    ws.write_formula(rr, 20, f"=IFERROR(O{rr+1}/J{rr+1},0)", fmt("dec2", a),
                     round(x["gross"] / x["total"], 2))
LAST03 = h + len(rev)
close_sheet(ws, h, LAST03, len(cols))

# ---------------- 04 本 ----------------
ws = wb.add_worksheet("04本-班线成本月报")
cols = [("统计月份", 10, "code"), ("分公司代码", 9, "code"), ("分公司名称", 12, "txt"),
        ("班线代码", 9, "code"), ("班线名称", 22, "txt"), ("车牌号", 12, "code"),
        ("行驶里程(km)", 11, "dec"), ("载客人次", 10, "int"), ("客运周转量(人公里)", 15, "int"),
        ("燃料消耗(L)", 10, "dec"), ("百公里油耗(L)", 11, "dec"),
        ("燃料费", 10, "dec2"), ("轮胎费", 9, "dec2"), ("维修保养", 10, "dec2"),
        ("路桥通行费", 10, "dec2"), ("保险费", 9, "dec2"), ("折旧", 10, "dec2"),
        ("工资社保", 10, "dec2"), ("站务及其他", 10, "dec2"), ("总成本", 11, "dec2"),
        ("票款收入", 11, "dec2"), ("单车毛利", 11, "dec2"), ("毛利率", 9, "pct")]
h = build(ws, "04 本-班线成本月报", "一行 = 某月某车在某班线的成本效益；车型、座位不在本表重复填写，按车牌号关联台账。负数毛利即为亏损班线。成本为单车直接成本口径，未含总部管理费与税费分摊。", cols, [c[1] for c in cols])
for i, x in enumerate(cost):
    a = i % 2 == 1
    rr = h + i
    ws.write(rr, 0, x["month"], fmt("ctr", a))
    ws.write(rr, 1, x["branch"], fmt("ctr", a)); ws.write(rr, 2, x["branch_name"], fmt("txt", a))
    ws.write(rr, 3, x["rcode"], fmt("ctr", a)); ws.write(rr, 4, x["rname"], fmt("txt", a))
    ws.write(rr, 5, x["plate"], fmt("ctr", a))
    ws.write_number(rr, 6, x["km"], fmt("dec", a))
    ws.write_number(rr, 7, x["pax"], fmt("int", a))
    ws.write_number(rr, 8, x["turnover"], fmt("int", a))
    ws.write_number(rr, 9, x["liters"], fmt("dec", a))
    ws.write_formula(rr, 10, f"=IFERROR(J{rr+1}/G{rr+1}*100,0)", fmt("dec", a),
                     round(x["liters"] / x["km"] * 100, 2))
    for j, k in enumerate(["fuel_fee", "tire", "repair", "toll", "insure", "deprec", "wage", "other"]):
        ws.write_number(rr, 11 + j, x[k], fmt("dec2", a))
    ws.write_formula(rr, 19, f"=SUM(L{rr+1}:S{rr+1})", fmt("dec2", a), x["total"])
    ws.write_number(rr, 20, x["income"], fmt("dec2", a))
    ws.write_formula(rr, 21, f"=U{rr+1}-T{rr+1}", fmt("dec2", a), round(x["income"] - x["total"], 2))
    ws.write_formula(rr, 22, f"=IFERROR(V{rr+1}/U{rr+1},0)", fmt("pct", a),
                     round((x["income"] - x["total"]) / x["income"], 4) if x["income"] else 0)
LAST04 = h + len(cost)
ws.conditional_format(h, 21, LAST04 - 1, 22,
                      {"type": "cell", "criteria": "<", "value": 0,
                       "format": wb.add_format({"font_color": "#C00000", "bold": True})})
close_sheet(ws, h, LAST04, len(cols))

# ---------------- 05 安 ----------------
ws = wb.add_worksheet("05安-动态监控日报")
cols = [("统计日期", 11, "date"), ("分公司代码", 9, "code"), ("分公司名称", 12, "txt"),
        ("车牌号", 12, "code"), ("班线代码", 9, "code"), ("驾驶员工号", 10, "code"),
        ("在线时长占比", 12, "pct"), ("超速告警", 9, "int"), ("疲劳驾驶告警", 12, "int"),
        ("夜间违规行驶", 12, "int"), ("离线/信号异常", 12, "int"), ("告警合计", 10, "int"),
        ("已处置", 9, "int"), ("处置闭环率", 11, "pct"), ("违章记录", 9, "int"),
        ("事故起数", 9, "int"), ("事故损失(元)", 11, "dec2")]
h = build(ws, "05 安-动态监控日报", "一行 = 某日某车的监控与安全记录；告警合计与闭环率由公式汇总，事故按起数登记、损失单列。", cols, [c[1] for c in cols])
for i, x in enumerate(safe):
    a = i % 2 == 1
    rr = h + i
    ws.write_datetime(rr, 0, x["date"], fmt("date", a))
    ws.write(rr, 1, x["branch"], fmt("ctr", a)); ws.write(rr, 2, x["branch_name"], fmt("txt", a))
    ws.write(rr, 3, x["plate"], fmt("ctr", a)); ws.write(rr, 4, x["rcode"], fmt("ctr", a))
    ws.write(rr, 5, x["did"], fmt("ctr", a))
    ws.write_number(rr, 6, x["online"], fmt("pct", a))
    for j, k in enumerate(["over", "tired", "night", "off"]):
        ws.write_number(rr, 7 + j, x[k], fmt("int", a))
    ws.write_formula(rr, 11, f"=SUM(H{rr+1}:K{rr+1})", fmt("int", a), x["tot"])
    ws.write_number(rr, 12, x["done"], fmt("int", a))
    if x["tot"]:
        ws.write_formula(rr, 13, f"=IFERROR(M{rr+1}/L{rr+1},\"\")", fmt("pct", a), round(x["done"] / x["tot"], 4))
    else:
        ws.write_formula(rr, 13, f"=IFERROR(M{rr+1}/L{rr+1},\"\")", fmt("pct", a), "")
    ws.write_number(rr, 14, x["viol"], fmt("int", a))
    ws.write_number(rr, 15, x["acc"], fmt("int", a))
    ws.write_number(rr, 16, x["loss"], fmt("dec2", a))
LAST05 = h + len(safe)
close_sheet(ws, h, LAST05, len(cols))

# ---------------- 06 服 ----------------
ws = wb.add_worksheet("06服-服务质量月报")
cols = [("统计月份", 10, "code"), ("分公司代码", 9, "code"), ("分公司名称", 12, "txt"),
        ("发送旅客(人次)", 13, "int"), ("有效投诉(件)", 11, "int"), ("投诉率(件/万人次)", 15, "dec2"),
        ("办结件数", 9, "int"), ("办结率", 9, "pct"), ("平均办结时长\\n(小时)", 15, "dec"),
        ("满意度得分", 11, "dec"), ("行李差错(件)", 11, "int"), ("表扬(件)", 9, "int")]
h = build(ws, "06 服-服务质量月报", "一行 = 某月某分公司；投诉率按万人次口径计算，与发送旅客量联动，不单独跨月比较绝对件数。", cols, [c[1] for c in cols])
for i, x in enumerate(svc):
    a = i % 2 == 1
    rr = h + i
    ws.write(rr, 0, x["month"], fmt("ctr", a))
    ws.write(rr, 1, x["branch"], fmt("ctr", a)); ws.write(rr, 2, x["branch_name"], fmt("txt", a))
    ws.write_number(rr, 3, x["pax"], fmt("int", a))
    ws.write_number(rr, 4, x["comp"], fmt("int", a))
    ws.write_formula(rr, 5, f"=IFERROR(E{rr+1}/D{rr+1}*10000,0)", fmt("dec2", a),
                     round(x["comp"] / x["pax"] * 10000, 2))
    ws.write_number(rr, 6, x["done"], fmt("int", a))
    ws.write_formula(rr, 7, f"=IFERROR(G{rr+1}/E{rr+1},0)", fmt("pct", a), round(x["done"] / x["comp"], 4))
    ws.write_number(rr, 8, x["hours"], fmt("dec", a))
    ws.write_number(rr, 9, x["sat"], fmt("dec", a))
    ws.write_number(rr, 10, x["bag"], fmt("int", a))
    ws.write_number(rr, 11, x["praise"], fmt("int", a))
LAST06 = h + len(svc)
close_sheet(ws, h, LAST06, len(cols))

# ---------------- 07 资 ----------------
ws = wb.add_worksheet("07资-车辆人员台账")
cols = [("车牌号", 12, "code"), ("分公司代码", 9, "code"), ("分公司名称", 12, "txt"),
        ("车辆类型", 12, "txt"), ("品牌型号", 15, "txt"), ("核定座位", 9, "int"),
        ("注册日期", 11, "date"), ("车龄(年)", 9, "dec"), ("燃料类型", 10, "code"),
        ("技术等级", 9, "code"), ("例检合格率", 11, "pct"), ("完好率", 9, "pct"),
        ("工作率", 9, "pct"), ("本月行驶里程(km)", 15, "int"), ("累计里程(km)", 13, "int"),
        ("驾驶员工号", 11, "code"), ("驾驶员姓名", 11, "txt"), ("驾龄(年)", 9, "int"),
        ("违法记分", 9, "int")]
h = build(ws, "07 资-车辆人员台账", "一行 = 一台车及其定车驾驶员；车龄由注册日期与基准日 2026-12-31 推导，政府监管口径一致。", cols, [c[1] for c in cols])
for i, v in enumerate(vehicles):
    a = i % 2 == 1
    rr = h + i
    km = next(c["km"] for c in cost if c["plate"] == v["plate"])
    base_km = (2026 - v["reg"].year) * 95000
    ws.write(rr, 0, v["plate"], fmt("ctr", a)); ws.write(rr, 1, v["branch"], fmt("ctr", a))
    ws.write(rr, 2, v["branch_name"], fmt("txt", a)); ws.write(rr, 3, v["vtype"], fmt("txt", a))
    ws.write(rr, 4, v["brand"], fmt("txt", a)); ws.write_number(rr, 5, v["seats"], fmt("int", a))
    ws.write_datetime(rr, 6, v["reg"], fmt("date", a))
    age = round((datetime.date(2026, 12, 31) - v["reg"]).days / 365, 1)
    ws.write_formula(rr, 7, f"=ROUND((DATE(2026,12,31)-G{rr+1})/365,1)", fmt("dec", a), age)
    ws.write(rr, 8, v["fuel"], fmt("ctr", a)); ws.write(rr, 9, v["tech"], fmt("ctr", a))
    ws.write_number(rr, 10, round(random.uniform(0.95, 1.0), 4), fmt("pct", a))
    ws.write_number(rr, 11, round(random.uniform(0.93, 0.995), 4), fmt("pct", a))
    ws.write_number(rr, 12, round(random.uniform(0.85, 0.97), 4), fmt("pct", a))
    ws.write_number(rr, 13, int(km), fmt("int", a))
    ws.write_number(rr, 14, int(base_km + km), fmt("int", a))
    ws.write(rr, 15, v["driver_id"], fmt("ctr", a)); ws.write(rr, 16, v["driver_name"], fmt("txt", a))
    ws.write_number(rr, 17, v["drive_years"], fmt("int", a))
    ws.write_number(rr, 18, v["points"], fmt("int", a))
LAST07 = h + len(vehicles)
close_sheet(ws, h, LAST07, len(cols))

# ---------------- 08 汇总看板 ----------------
ws = wb.add_worksheet("08汇总看板")
ws.hide_gridlines(2)
for c, w in enumerate([12, 15, 15, 15, 15, 15, 15, 16, 15]):
    ws.set_column(c, c, w)
H8, C8, T8, I8, M8, P8 = F["h"], F["ctr"], F["txt"], F["int"], F["dec2"], F["pct"]
D3 = wb.add_format({**BASE, "num_format": "0.000", "align": "right"})
TOT = F["tot_txt"]; TOTI = F["tot_int"]; TOTM = F["tot_dec2"]; TOTP = F["tot_pct"]
TOTD = wb.add_format({**BASE, "bold": True, "num_format": "0.0", "bg_color": "#D9E2F3",
                      "font_color": NAVY, "align": "right"})

ws.merge_range(0, 0, 0, 8, "08 汇总看板 · 六本账六大核心指标", F["title"]); ws.set_row(0, 32)
ws.merge_range(1, 0, 1, 8, "运量与效率：2026-12-16 至 12-20（5 天）｜经营效益与服务：2026年11月｜安全：2026-12-16 至 12-20｜全部指标由明细表公式引用，禁止手工填数", F["sub"])

S02 = "'02运-班次客流日报'"; S03 = "'03收-票务营收日报'"; S04 = "'04本-班线成本月报'"
S05 = "'05安-动态监控日报'"; S06 = "'06服-服务质量月报'"; S07 = "'07资-车辆人员台账'"
R02 = f"{S02}!$B$4:$B${LAST02}"; R02I = f"{S02}!$I$4:$I${LAST02}"; R02L = f"{S02}!$L$4:$L${LAST02}"
R02K = f"{S02}!$K$4:$K${LAST02}"; R02O = f"{S02}!$O$4:$O${LAST02}"; R02Q = f"{S02}!$Q$4:$Q${LAST02}"
R04B = f"{S04}!$B$4:$B${LAST04}"
R05B = f"{S05}!$B$4:$B${LAST05}"
R06B = f"{S06}!$B$4:$B${LAST06}"

# ---- 块1 运量与效率 ----
ws.merge_range(3, 0, 3, 8, "一、运量与效率（班次客流日报口径）", F["sec"])
h1 = ["分公司代码", "分公司名称", "发班班次", "旅客发送量", "客运周转量\n(人公里)", "实载率", "正班率", "准点率", "班次兑现"]
for c, x in enumerate(h1):
    ws.write(4, c, x, H8)
ws.set_row(4, 32)

def b1(b):
    recs = [x for x in op if x["branch"] == b]
    run = [x for x in recs if x["status"] != "停班"]
    pax = sum(x["pax"] for x in recs); turn = sum(x["pax"] * x["km"] for x in recs)
    seat = sum(x["seats"] for x in run)
    stop = sum(1 for x in recs if x["status"] == "停班")
    okt = sum(1 for x in run if x["ontime"] == "是")
    return [len(run), pax, turn, (pax / seat if seat else 0),
            1 - stop / len(recs), (okt / len(run) if run else 0),
            (len(run) / len(recs))]

for i, (b, bn) in enumerate(BR):
    r = 5 + i
    v = b1(b)
    ws.write(r, 0, b, C8); ws.write(r, 1, bn, T8)
    ws.write_formula(r, 2, f'=COUNTIFS({R02},$A{r+1},{R02I},"<>停班")', I8, v[0])
    ws.write_formula(r, 3, f'=SUMIFS({R02L},{R02},$A{r+1})', I8, v[1])
    ws.write_formula(r, 4, f'=SUMIFS({R02O},{R02},$A{r+1})', I8, int(v[2]))
    ws.write_formula(r, 5, f'=IFERROR(SUMIFS({R02L},{R02},$A{r+1},{R02I},"<>停班")/SUMIFS({R02K},{R02},$A{r+1},{R02I},"<>停班"),0)', P8, round(v[3], 4))
    ws.write_formula(r, 6, f'=IFERROR(1-COUNTIFS({R02},$A{r+1},{R02I},"停班")/COUNTIFS({R02},$A{r+1}),0)', P8, round(v[4], 4))
    ws.write_formula(r, 7, f'=IFERROR(COUNTIFS({R02},$A{r+1},{R02Q},"是")/COUNTIFS({R02},$A{r+1},{R02I},"<>停班"),0)', P8, round(v[5], 4))
    ws.write_formula(r, 8, f'=IFERROR(C{r+1}/COUNTIF({R02},$A{r+1}),0)', P8, round(v[6], 4))

tv = [sum(b1(b)[k] for b, _ in BR) for k in range(7)]
allrun = sum(1 for x in op if x["status"] != "停班")
allrec = len(op)
tot_pax = sum(x["pax"] for x in op)
tot_seat = sum(x["seats"] for x in op if x["status"] != "停班")
tot_ok = sum(1 for x in op if x["status"] != "停班" and x["ontime"] == "是")
r = 10
ws.write(r, 0, "合计", TOT); ws.write(r, 1, "5 家分公司", TOT)
ws.write_formula(r, 2, "=SUM(C6:C10)", TOTI, allrun)
ws.write_formula(r, 3, "=SUM(D6:D10)", TOTI, tot_pax)
ws.write_formula(r, 4, "=SUM(E6:E10)", TOTI, int(tv[2]))
ws.write_formula(r, 5, f'=IFERROR(D11/SUMIFS({R02K},{R02I},"<>停班"),0)', TOTP, round(tot_pax / tot_seat, 4))
ws.write_formula(r, 6, f'=IFERROR(1-(COUNTA({R02})-C11)/COUNTA({R02}),0)', TOTP, round(1 - (allrec - allrun) / allrec, 4))
ws.write_formula(r, 7, f'=IFERROR(COUNTIFS({R02Q},"是")/C11,0)', TOTP, round(tot_ok / allrun, 4))
ws.write_formula(r, 8, f'=IFERROR(C11/COUNTA({R02}),0)', TOTP, round(allrun / allrec, 4))

# ---- 块2 经营效益 ----
ws.merge_range(12, 0, 12, 8, "二、经营效益（班线成本月报口径，2026年11月）", F["sec"])
h2 = ["分公司代码", "分公司名称", "票款收入(元)", "总成本(元)", "单车毛利(元)", "毛利率", "单位人公里成本\n(元)", "百公里油耗(L)", "单车月产值(元)"]
for c, x in enumerate(h2):
    ws.write(13, c, x, H8)
ws.set_row(13, 32)

def b2(b):
    recs = [x for x in cost if x["branch"] == b]
    inc = sum(x["income"] for x in recs); tot = sum(x["total"] for x in recs)
    return [inc, tot, inc - tot, (inc - tot) / inc if inc else 0,
            tot / sum(x["turnover"] for x in recs), sum(x["liters"] for x in recs) / sum(x["km"] for x in recs) * 100,
            inc / len(recs)]

for i, (b, bn) in enumerate(BR):
    r = 14 + i
    v = b2(b)
    ws.write(r, 0, b, C8); ws.write(r, 1, bn, T8)
    ws.write_formula(r, 2, f'=SUMIFS({S04}!$U$4:$U${LAST04},{R04B},$A{r+1})', M8, round(v[0], 2))
    ws.write_formula(r, 3, f'=SUMIFS({S04}!$T$4:$T${LAST04},{R04B},$A{r+1})', M8, round(v[1], 2))
    ws.write_formula(r, 4, f'=C{r+1}-D{r+1}', M8, round(v[2], 2))
    ws.write_formula(r, 5, f'=IFERROR(E{r+1}/C{r+1},0)', P8, round(v[3], 4))
    ws.write_formula(r, 6, f'=IFERROR(D{r+1}/SUMIFS({S04}!$I$4:$I${LAST04},{R04B},$A{r+1}),0)', D3, round(v[4], 4))
    ws.write_formula(r, 7, f'=IFERROR(SUMIFS({S04}!$J$4:$J${LAST04},{R04B},$A{r+1})/SUMIFS({S04}!$G$4:$G${LAST04},{R04B},$A{r+1})*100,0)', M8, round(v[5], 2))
    ws.write_formula(r, 8, f'=C{r+1}/COUNTIFS({R04B},$A{r+1})', M8, round(v[6], 2))

r = 19
inc_t = sum(x["income"] for x in cost); cost_t = sum(x["total"] for x in cost)
ws.write(r, 0, "合计", TOT); ws.write(r, 1, "5 家分公司", TOT)
ws.write_formula(r, 2, "=SUM(C15:C19)", TOTM, round(inc_t, 2))
ws.write_formula(r, 3, "=SUM(D15:D19)", TOTM, round(cost_t, 2))
ws.write_formula(r, 4, "=C20-D20", TOTM, round(inc_t - cost_t, 2))
ws.write_formula(r, 5, "=IFERROR(E20/C20,0)", TOTP, round((inc_t - cost_t) / inc_t, 4))
ws.write_formula(r, 6, f'=IFERROR(D20/SUM({S04}!$I$4:$I${LAST04}),0)', D3, round(cost_t / sum(x["turnover"] for x in cost), 4))
ws.write_formula(r, 7, f'=IFERROR(SUM({S04}!$J$4:$J${LAST04})/SUM({S04}!$G$4:$G${LAST04})*100,0)', TOTM, round(sum(x["liters"] for x in cost) / sum(x["km"] for x in cost) * 100, 2))
ws.write_formula(r, 8, "=C20/40", TOTM, round(inc_t / 40, 2))

# ---- 块3 安全与服务 ----
ws.merge_range(21, 0, 21, 8, "三、安全与服务（监控日报 5 天 + 服务质量 11 月）", F["sec"])
h3 = ["分公司代码", "分公司名称", "监控告警(次)", "处置闭环率", "行车事故(起)", "有效投诉(件)", "投诉率(件/万人次)", "满意度得分", "违章记录(起)"]
for c, x in enumerate(h3):
    ws.write(22, c, x, H8)
ws.set_row(22, 32)

def b3(b):
    s = [x for x in safe if x["branch"] == b]
    v = [x for x in svc if x["branch"] == b and x["month"] == "2026-11"]
    warn = sum(x["tot"] for x in s); done = sum(x["done"] for x in s)
    return [warn, done / warn if warn else 0, sum(x["acc"] for x in s),
            v[0]["comp"], v[0]["comp"] / v[0]["pax"] * 10000, v[0]["sat"], sum(x["viol"] for x in s)]

for i, (b, bn) in enumerate(BR):
    r = 23 + i
    v = b3(b)
    ws.write(r, 0, b, C8); ws.write(r, 1, bn, T8)
    ws.write_formula(r, 2, f'=SUMIFS({S05}!$L$4:$L${LAST05},{R05B},$A{r+1})', I8, v[0])
    ws.write_formula(r, 3, f'=IFERROR(SUMIFS({S05}!$M$4:$M${LAST05},{R05B},$A{r+1})/SUMIFS({S05}!$L$4:$L${LAST05},{R05B},$A{r+1}),0)', P8, round(v[1], 4))
    ws.write_formula(r, 4, f'=SUMIFS({S05}!$P$4:$P${LAST05},{R05B},$A{r+1})', I8, v[2])
    ws.write_formula(r, 5, f'=SUMIFS({S06}!$E$4:$E${LAST06},{R06B},$A{r+1},{S06}!$A$4:$A${LAST06},"2026-11")', I8, v[3])
    ws.write_formula(r, 6, f'=IFERROR(F{r+1}/SUMIFS({S06}!$D$4:$D${LAST06},{R06B},$A{r+1},{S06}!$A$4:$A${LAST06},"2026-11")*10000,0)', M8, round(v[4], 2))
    ws.write_formula(r, 7, f'=IFERROR(AVERAGEIFS({S06}!$J$4:$J${LAST06},{R06B},$A{r+1},{S06}!$A$4:$A${LAST06},"2026-11"),0)', F["dec"], v[5])
    ws.write_formula(r, 8, f'=SUMIFS({S05}!$O$4:$O${LAST05},{R05B},$A{r+1})', I8, v[6])

warn_t = sum(x["tot"] for x in safe); done_t = sum(x["done"] for x in safe)
nov = [x for x in svc if x["month"] == "2026-11"]
comp_t = sum(x["comp"] for x in nov); pax_t = sum(x["pax"] for x in nov)
r = 28
ws.write(r, 0, "合计", TOT); ws.write(r, 1, "5 家分公司", TOT)
ws.write_formula(r, 2, "=SUM(C24:C28)", TOTI, warn_t)
ws.write_formula(r, 3, f'=IFERROR(SUM({S05}!$M$4:$M${LAST05})/SUM({S05}!$L$4:$L${LAST05}),0)', TOTP, round(done_t / warn_t, 4))
ws.write_formula(r, 4, "=SUM(E24:E28)", TOTI, sum(x["acc"] for x in safe))
ws.write_formula(r, 5, "=SUM(F24:F28)", TOTI, comp_t)
ws.write_formula(r, 6, "=IFERROR(F29/SUMIFS('06服-服务质量月报'!$D$4:$D$18,'06服-服务质量月报'!$A$4:$A$18,\"2026-11\")*10000,0)", TOTM, round(comp_t / pax_t * 10000, 2))
ws.write_formula(r, 7, "=IFERROR(AVERAGEIFS('06服-服务质量月报'!$J$4:$J$18,'06服-服务质量月报'!$A$4:$A$18,\"2026-11\"),0)", TOTD, round(sum(x["sat"] for x in nov) / len(nov), 2))
ws.write_formula(r, 8, "=SUM(I24:I28)", TOTI, sum(x["viol"] for x in safe))

ws.merge_range(30, 0, 30, 8, "读法与提示", F["sec"])
tips = [
    "1. 实载率低于 50% 的班线优先考虑并班或改小车；超过 85% 的班线考虑加班或换大车。",
    "2. 正班率与班次兑现率看的是同一件事的两个角度：正班率反映有没有停班，兑现率反映计划是否定得合理。",
    "3. 毛利率为负的分公司要下钻到 04 表的单车毛利，区分「成本高」还是「票价低、实载低」。",
    "4. 单位人公里成本是本行业最硬的对标指标，跨分公司比较时注意线路长短差异，长线通常更低。",
    "5. 投诉率必须用万人次口径，绝对件数会随客流规模失真。",
]
for i, t in enumerate(tips):
    ws.merge_range(31 + i, 0, 31 + i, 8, t, F["note"]); ws.set_row(31 + i, 17)

# ---- 图表 ----
ch1 = wb.add_chart({"type": "column"})
ch1.add_series({"name": "实载率", "categories": ["08汇总看板", 5, 1, 9, 1],
                "values": ["08汇总看板", 5, 5, 9, 5], "fill": {"color": NAVY},
                "data_labels": {"value": True, "num_format": "0.0%"}})
ch1.set_title({"name": "各分公司实载率对比（12/16-12/20）", "name_font": {"size": 12}})
ch1.set_y_axis({"min": 0, "num_format": "0%", "major_gridlines": {"visible": True, "line": {"color": "#E0E0E0"}}})
ch1.set_legend({"none": True})
ch1.set_x_axis({"num_font": {"size": 9}})
ch1.set_size({"width": 500, "height": 265})
ws.insert_chart("J5", ch1, {"x_offset": 12, "y_offset": 6})

ch2 = wb.add_chart({"type": "column"})
ch2.add_series({"name": "票款收入", "categories": ["08汇总看板", 14, 1, 18, 1],
                "values": ["08汇总看板", 14, 2, 18, 2], "fill": {"color": "#C0922E"},
                "data_labels": {"value": True, "num_format": "#,##0"}})
ch2.set_title({"name": "各分公司票款收入（2026年11月）", "name_font": {"size": 12}})
ch2.set_y_axis({"min": 0, "num_format": "#,##0", "major_gridlines": {"visible": True, "line": {"color": "#E0E0E0"}}})
ch2.set_legend({"none": True})
ch2.set_size({"width": 500, "height": 265})
ws.insert_chart("J15", ch2, {"x_offset": 12, "y_offset": 6})

ws.print_area(0, 0, 35, 17)
ws.set_landscape(); ws.set_paper(9); ws.fit_to_pages(1, 1)
ws.set_margins(0.3, 0.3, 0.35, 0.35)

wb.close()
print("OK", OUT, "| 02:", len(op), "03:", len(rev), "04:", len(cost), "05:", len(safe), "06:", len(svc), "07:", len(vehicles))
