/* ================= 客运经营六指标驾驶舱 ================= */
(function () {
  'use strict';

  /* ---------- 内控基准（可在演示时按企业实际调整） ---------- */
  var BENCH = {
    load:      { target: 0.65, low: 0.50, high: 0.85, label: '实载率' },
    regular:   { target: 0.95, low: 0.90,  label: '正班率' },
    ontime:    { target: 0.95, low: 0.88,  label: '准点率' },
    value:     { target: 3200, low: 2400,   label: '单车日产值' },
    unitCost:  { target: 0.24, high: 0.28,  label: '单位人公里成本' },
    accRate:   { target: 0.50, label: '百万车公里事故率' },
    compRate:  { target: 2.00, high: 3.00,  label: '投诉率' }
  };

  var MODULES = [
    { id: 'load',    idx: '01', name: '实载率',           short: '实载率',   src: '02 运 - 班次客流日报', def: '售票人数 ÷ 核定座位，剔除停班班次' },
    { id: 'punctual',idx: '02', name: '正班率与准点率',   short: '正班准点', src: '02 运 - 班次客流日报', def: '正班率 = 1 − 停班 ÷ 计划；准点率 = 准点班次 ÷ 实发班次' },
    { id: 'value',   idx: '03', name: '单车日产值',       short: '单车产值', src: '04 本 - 班线成本月报', def: '票款收入 ÷（营运车辆数 × 日历天数）' },
    { id: 'cost',    idx: '04', name: '单位人公里成本',   short: '人公里成本', src: '04 本 - 班线成本月报', def: '总成本 ÷ 客运周转量（人公里）' },
    { id: 'safety',  idx: '05', name: '百万车公里事故率', short: '事故率',   src: '05 安 + 04 本',        def: '事故起数 ÷ 同期行驶车公里 × 100 万' },
    { id: 'service', idx: '06', name: '投诉率',           short: '投诉率',   src: '06 服 - 服务质量月报', def: '有效投诉 ÷ 发送旅客 × 1 万（件/万人次）' }
  ];

  var C = null;
  var DATA = null;
  var charts = [];
  var curView = 'overview';

  function n(v) { var x = Number(v); return isFinite(x) ? x : 0; }
  function sum(arr, f) { var s = 0; for (var i = 0; i < arr.length; i++) s += n(f ? f(arr[i]) : arr[i]); return s; }
  function div(a, b) { return b ? a / b : 0; }
  function pct(v, d) { return (v * 100).toFixed(d === undefined ? 1 : d) + '%'; }
  function money(v, d) {
    var s = Math.abs(v).toFixed(d === undefined ? 0 : d).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (v < 0 ? '-' : '') + s;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function uniq(arr, f) { var s = {}; return arr.filter(function (x) { var k = f(x); if (s[k]) return false; s[k] = 1; return true; }); }

  function toast(msg, err) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.className = 'toast on' + (err ? ' err' : '');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.className = 'toast'; }, 2600);
  }

  /* ================= 计算引擎 ================= */
  function compute(d) {
    var op = d.op || [], cost = d.cost || [], safe = d.safe || [], svc = d.svc || [];
    var days = 30;
    var months = uniq(cost, function (x) { return x.m; }).length || 1;
    var cars = uniq(cost, function (x) { return x.pl; }).length;
    var opDays = uniq(op, function (x) { return x.d; }).length || 1;
    var safeDays = uniq(safe, function (x) { return x.d; }).length || 1;

    var run = op.filter(function (x) { return x.st !== '停班'; });
    var branchMap = {};
    function bslot(b, bn) {
      if (!branchMap[b]) branchMap[b] = { b: b, bn: bn || b, pax: 0, seat: 0, trip: 0, run: 0, stop: 0, ok: 0 };
      return branchMap[b];
    }
    op.forEach(function (x) {
      var s = bslot(x.b, x.bn);
      s.trip++;
      if (x.st === '停班') s.stop++;
      else { s.run++; s.seat += n(x.seat); s.pax += n(x.pax); if (x.ok === '是') s.ok++; }
    });

    var load = div(sum(run, function (x) { return x.pax; }), sum(run, function (x) { return x.seat; }));
    var regular = div(run.length, op.length);
    var ontime = div(run.filter(function (x) { return x.ok === '是'; }).length, run.length);

    var routeMap = {};
    run.forEach(function (x) {
      var k = x.r || x.rn;
      if (!routeMap[k]) routeMap[k] = { r: k, rn: x.rn || k, b: x.b, pax: 0, seat: 0, trip: 0, km: n(x.km) };
      var o = routeMap[k];
      o.pax += n(x.pax); o.seat += n(x.seat); o.trip++;
    });
    var routes = Object.keys(routeMap).map(function (k) {
      var o = routeMap[k];
      o.load = div(o.pax, o.seat);
      o.gap = o.seat - o.pax;
      o.kmDay = o.km * 2 * (o.trip / opDays);
      return o;
    }).sort(function (a, b) { return a.load - b.load; });

    var reasonMap = {};
    op.filter(function (x) { return x.st === '停班'; }).forEach(function (x) {
      var k = x.why || '未登记';
      reasonMap[k] = (reasonMap[k] || 0) + 1;
    });
    var reasons = Object.keys(reasonMap).map(function (k) { return { name: k, v: reasonMap[k] }; }).sort(function (a, b) { return b.v - a.v; });

    var inc = sum(cost, function (x) { return x.inc; });
    var totalCost = sum(cost, function (x) { return x.cost; });
    var turn = sum(cost, function (x) { return x.turn; });
    var km = sum(cost, function (x) { return x.km; });
    var carDays = cars * days * months;
    var valuePerCarDay = div(inc, carDays);
    var unitCost = div(totalCost, turn);

    var parts = [
      { k: '燃料费', v: sum(cost, function (x) { return x.fuel; }) },
      { k: '工资社保', v: sum(cost, function (x) { return x.wage; }) },
      { k: '折旧', v: sum(cost, function (x) { return x.dep; }) },
      { k: '路桥通行', v: sum(cost, function (x) { return x.toll; }) },
      { k: '维修保养', v: sum(cost, function (x) { return x.rep; }) },
      { k: '轮胎', v: sum(cost, function (x) { return x.tire; }) },
      { k: '保险', v: sum(cost, function (x) { return x.ins; }) },
      { k: '站务及其他', v: sum(cost, function (x) { return x.oth; }) }
    ].sort(function (a, b) { return b.v - a.v; });

    var kmPeriod = div(km, days * months) * safeDays;
    var accTotal = sum(safe, function (x) { return x.acc; });
    var accRate = div(accTotal, kmPeriod) * 1e6;
    var alert = {
      over: sum(safe, function (x) { return x.over; }),
      tired: sum(safe, function (x) { return x.tired; }),
      night: sum(safe, function (x) { return x.night; }),
      off: sum(safe, function (x) { return x.off; }),
      tot: sum(safe, function (x) { return x.tot; }),
      done: sum(safe, function (x) { return x.done; }),
      viol: sum(safe, function (x) { return x.viol; })
    };
    alert.close = div(alert.done, alert.tot);
    alert.perCarDay = div(alert.tot, cars * safeDays);

    var latest = svc.reduce(function (a, x) { return (!a || x.m > a) ? x.m : a; }, '');
    var svcLatest = svc.filter(function (x) { return x.m === latest; });
    var compRate = div(sum(svcLatest, function (x) { return x.comp; }), sum(svcLatest, function (x) { return x.pax; })) * 1e4;
    var sat = div(sum(svcLatest, function (x) { return x.sat; }), svcLatest.length || 1);
    var trend = uniq(svc, function (x) { return x.m; }).sort().map(function (m) {
      var rs = svc.filter(function (x) { return x.m === m; });
      return {
        m: m,
        rate: div(sum(rs, function (x) { return x.comp; }), sum(rs, function (x) { return x.pax; })) * 1e4,
        sat: div(sum(rs, function (x) { return x.sat; }), rs.length || 1),
        comp: sum(rs, function (x) { return x.comp; })
      };
    });

    var branches = Object.keys(branchMap).map(function (b) {
      var s = branchMap[b];
      var cs = cost.filter(function (x) { return x.b === b; });
      var ss = safe.filter(function (x) { return x.b === b; });
      var vs = svcLatest.filter(function (x) { return x.b === b; });
      var bCars = uniq(cs, function (x) { return x.pl; }).length;
      var bKm = sum(cs, function (x) { return x.km; });
      var bKmPeriod = div(bKm, days * months) * safeDays;
      return {
        b: b, bn: s.bn,
        pax: s.pax, seat: s.seat, run: s.run, stop: s.stop, trip: s.trip,
        load: div(s.pax, s.seat),
        regular: div(s.trip - s.stop, s.trip),
        ontime: div(s.ok, s.run),
        inc: sum(cs, function (x) { return x.inc; }),
        cost: sum(cs, function (x) { return x.cost; }),
        turn: sum(cs, function (x) { return x.turn; }),
        cars: bCars,
        value: div(sum(cs, function (x) { return x.inc; }), bCars * days * months),
        unitCost: div(sum(cs, function (x) { return x.cost; }), sum(cs, function (x) { return x.turn; })),
        acc: sum(ss, function (x) { return x.acc; }),
        accRate: div(sum(ss, function (x) { return x.acc; }), bKmPeriod) * 1e6,
        alertTot: sum(ss, function (x) { return x.tot; }),
        alertClose: div(sum(ss, function (x) { return x.done; }), sum(ss, function (x) { return x.tot; })),
        comp: sum(vs, function (x) { return x.comp; }),
        svcPax: sum(vs, function (x) { return x.pax; }),
        compRate: div(sum(vs, function (x) { return x.comp; }), sum(vs, function (x) { return x.pax; })) * 1e4,
        sat: div(sum(vs, function (x) { return x.sat; }), vs.length || 1)
      };
    }).sort(function (a, b) { return a.b.localeCompare(b.b); });

    return {
      meta: { days: days, months: months, cars: cars, opDays: opDays, safeDays: safeDays,
        latest: latest, kmTotal: km, kmPeriod: kmPeriod,
        opFrom: (op[0] || {}).d, opTo: (op[op.length - 1] || {}).d, costMonth: (cost[0] || {}).m },
      load: load, regular: regular, ontime: ontime,
      inc: inc, totalCost: totalCost, turn: turn, valuePerCarDay: valuePerCarDay, unitCost: unitCost,
      accRate: accRate, accTotal: accTotal, alert: alert,
      compRate: compRate, sat: sat, svcTrend: trend, latest: latest,
      branches: branches, routes: routes, reasons: reasons, costParts: parts, costSum: totalCost
    };
  }

  /* ================= 建议引擎 ================= */
  function A(level, title, basis, action, effect) { return { level: level, title: title, basis: basis, action: action, effect: effect }; }

  function adviseLoad(c) {
    var out = [];
    var low = c.routes.filter(function (r) { return r.load < BENCH.load.low; });
    var high = c.routes.filter(function (r) { return r.load >= BENCH.load.high; });
    var worst = c.branches.slice().sort(function (a, b) { return a.load - b.load; })[0];
    var best = c.branches.slice().sort(function (a, b) { return b.load - a.load; })[0];
    var gapSeat = sum(low, function (r) { return r.gap; });
    var gapKm = sum(low, function (r) { return r.gap * r.kmDay / 100; });
    if (low.length) {
      out.push(A('high', low.length + ' 条班线实载率低于 ' + pct(BENCH.load.low, 0) + '，建议并班或改派小车',
        '这 ' + low.length + ' 条班线每期合计发班 <em>' + sum(low, function (r) { return r.trip; }) + '</em> 班，核定座位 <em>' + sum(low, function (r) { return r.seat; }) + '</em> 个，实载 <em>' + sum(low, function (r) { return r.pax; }) + '</em> 人次，空驶座位 <em>' + gapSeat + '</em> 个；最低为 ' + esc(low[0].rn) + '（<em>' + pct(low[0].load) + '</em>）。',
        '<b>处置</b>同向班线并入相邻班次，或改派 19 座小车；释放的运力投向需求旺盛班次。',
        '按空驶座位折算，每期可减少无效车公里约 <b>' + money(Math.max(gapKm, 0)) + ' km</b>。'));
    }
    if (high.length) {
      out.push(A('low', high.length + ' 条班线实载率已达 ' + pct(BENCH.load.high, 0) + ' 以上，具备加班条件',
        '其中 ' + esc(high[high.length - 1].rn) + ' 最高，达 <em>' + pct(high[high.length - 1].load) + '</em>；这 ' + high.length + ' 条班线合计载客 <em>' + sum(high, function (r) { return r.pax; }) + '</em> 人次。',
        '<b>处置</b>在高峰时段增开加班车，或换 45 座以上大车，避免旅客溢出到其他方式。',
        '按单班增载测算，每期可新增载客 <b>' + money(sum(high, function (r) { return r.seat * 0.05; })) + '</b> 人次量级。'));
    }
    if (worst && best) {
      out.push(A('mid', '分公司之间实载率差 ' + ((best.load - worst.load) * 100).toFixed(1) + ' 个百分点，属结构性差异',
        esc(best.bn) + ' 达 <em>' + pct(best.load) + '</em>，' + esc(worst.bn) + ' 仅 <em>' + pct(worst.load) + '</em>；两家的核定座位规模分别为 <em>' + best.seat + '</em> 与 <em>' + worst.seat + '</em>。',
        '<b>处置</b>把差异拆成「线路结构」与「班次密度」两个因素，先比同类班线，再判断是市场问题还是排班问题。',
        '同等线路口径下对齐后，差异通常可收窄至 <b>5</b> 个百分点以内。'));
    }
    return out;
  }

  function advisePunctual(c) {
    var out = [];
    var lows = c.branches.filter(function (b) { return b.regular < BENCH.regular.low; });
    var lowO = c.branches.slice().sort(function (a, b) { return a.ontime - b.ontime; });
    var topReason = c.reasons[0];
    var stopTotal = sum(c.branches, function (b) { return b.stop; });
    if (lows.length) {
      out.push(A('high', lows.length + ' 家分公司正班率未达 ' + pct(BENCH.regular.target, 0),
        lows.map(function (b) { return esc(b.bn) + ' <em>' + pct(b.regular) + '</em>（停 <em>' + b.stop + '</em> 班）'; }).join('、') + '；全网停班 <em>' + stopTotal + '</em> 班。',
        '<b>处置</b>停班必须登记原因并闭环；连续两周同一线路停班的，改运行图而不是临时停。',
        '正班率每提升 <b>1</b> 个百分点，约等于每期多兑现 <b>' + Math.round(sum(c.branches, function (b) { return b.trip; }) * 0.01) + '</b> 个班次。'));
    }
    if (lowO[0] && lowO[0].ontime < BENCH.ontime.low) {
      out.push(A('mid', esc(lowO[0].bn) + '准点率 ' + pct(lowO[0].ontime) + '，为全网最低',
        '该司实发 <em>' + lowO[0].run + '</em> 班，准点 <em>' + Math.round(lowO[0].ontime * lowO[0].run) + '</em> 班；全网准点率 <em>' + pct(c.ontime) + '</em>。',
        '<b>处置</b>核对发车时刻表与实际道路时间，把易堵时段的计划时刻放宽 5–10 分钟，或调整发车顺序。',
        '时刻表贴合实际后，准点率一般可回升 <b>3–6</b> 个百分点。'));
    }
    if (topReason) {
      out.push(A('mid', '停班原因集中在「' + esc(topReason.name) + '」，占 ' + Math.round(topReason.v / Math.max(stopTotal, 1) * 100) + '%',
        '共 <em>' + topReason.v + '</em> 班停运，涉及 <em>' + c.reasons.length + '</em> 类原因。',
        '<b>处置</b>把占比最高的原因转成可预防动作（路况备案、备班车、提前公告），而不是事后补记。',
        '集中治理单一原因，可将非计划停班压降 <b>30%</b> 左右。'));
    }
    return out;
  }

  function adviseValue(c) {
    var out = [];
    var lowB = c.branches.slice().sort(function (a, b) { return a.value - b.value; });
    var highB = lowB.slice().reverse();
    var avg = c.valuePerCarDay;
    if (lowB[0].value < BENCH.value.low) {
      out.push(A('high', esc(lowB[0].bn) + '单车日产值 ' + money(lowB[0].value) + ' 元，低于内控线',
        '该司 <em>' + lowB[0].cars + '</em> 台车，月票款 <em>' + money(lowB[0].inc) + '</em> 元；全网单车日产值 <em>' + money(avg) + '</em> 元，最高为 ' + esc(highB[0].bn) + ' <em>' + money(highB[0].value) + '</em> 元。',
        '<b>处置</b>下钻到 04 表的单车毛利，先分清是「票价低」还是「实载低」；连续两月低于内控线的车辆，调线或停运。',
        '补齐到全网均值，该司月增收入约 <b>' + money((avg - lowB[0].value) * lowB[0].cars * 30) + '</b> 元。'));
    }
    out.push(A('mid', '全网单车日产值 ' + money(avg) + ' 元，与内控目标 ' + money(BENCH.value.target) + ' 元差 ' + money(BENCH.value.target - avg) + ' 元',
      '共 <em>' + c.meta.cars + '</em> 台车、<em>' + c.meta.months + '</em> 个月口径，月票款 <em>' + money(c.inc) + '</em> 元。',
      '<b>处置</b>产值由「票价 × 人次 ÷ 车日」决定，优先做分子（提实载、加高峰班），再动分母（减冗余车日）。',
      '产值每提升 <b>100</b> 元/车日，全网月增收约 <b>' + money(100 * c.meta.cars * 30) + '</b> 元。'));
    if (highB[0].value > avg * 1.1) {
      out.push(A('low', esc(highB[0].bn) + '单车日产值 ' + money(highB[0].value) + ' 元，高出均值 ' + Math.round((highB[0].value / avg - 1) * 100) + '%',
        '该司 <em>' + highB[0].cars + '</em> 台车贡献月票款 <em>' + money(highB[0].inc) + '</em> 元，占全网 <em>' + pct(div(highB[0].inc, c.inc)) + '</em>。',
        '<b>处置</b>把它的线路结构、发班密度、票价策略提炼成模板，复制到低产值分公司。',
        '对标复制后，低位分公司有望缩小 <b>一半</b> 差距。'));
    }
    return out;
  }

  function adviseCost(c) {
    var out = [];
    var highB = c.branches.slice().sort(function (a, b) { return b.unitCost - a.unitCost; });
    var fuel = c.costParts[0];
    var fuelShare = div(fuel.v, c.costSum);
    var wage = c.costParts.filter(function (p) { return p.k === '工资社保'; })[0];
    if (highB[0].unitCost > BENCH.unitCost.high) {
      out.push(A('high', esc(highB[0].bn) + '单位人公里成本 ' + highB[0].unitCost.toFixed(3) + ' 元，高于参考带',
        '该司总成本 <em>' + money(highB[0].cost) + '</em> 元、周转量 <em>' + money(highB[0].turn) + '</em> 人公里；全网 <em>' + c.unitCost.toFixed(3) + '</em> 元。',
        '<b>处置</b>拆成「燃料 / 人工 / 折旧 / 通行」四块与全网对比，哪块超均值就治哪块，不要笼统压成本。',
        '拉回参考带上沿，该司月可节约成本约 <b>' + money((highB[0].unitCost - BENCH.unitCost.high) * highB[0].turn) + '</b> 元。'));
    }
    out.push(A('mid', '燃料费占单车成本 ' + pct(fuelShare) + '，是第一大可压缩项',
      '本期燃料费 <em>' + money(fuel.v) + '</em> 元，其次是工资社保 <em>' + money(wage ? wage.v : 0) + '</em> 元（<em>' + pct(div(wage ? wage.v : 0, c.costSum)) + '</em>）。',
      '<b>处置</b>按百公里油耗给单车排名，超均值 10% 的车查驾驶习惯与车况；长线优先置换燃气或新能源车型。',
      '油耗压降 <b>5%</b>，全网月节支约 <b>' + money(fuel.v * 0.05) + '</b> 元。'));
    out.push(A('low', '单位人公里成本 ' + c.unitCost.toFixed(3) + ' 元，需与线路结构一起看',
      '全网周转量 <em>' + money(c.turn) + '</em> 人公里、总成本 <em>' + money(c.costSum) + '</em> 元；长短线混合会天然拉低或抬高该值。',
      '<b>处置</b>先按线路里程分组（<60km / 60–120km / >120km）再横向比，避免拿长线跟短线比。',
      '分组对标后，异常值识别准确率显著高于整体对标。'));
    return out;
  }

  function adviseSafety(c) {
    var out = [];
    var a = c.alert;
    var top = [['超速', a.over], ['疲劳驾驶', a.tired], ['夜间违规', a.night], ['离线异常', a.off]].sort(function (x, y) { return y[1] - x[1]; })[0];
    if (c.accTotal === 0) {
      out.push(A('low', '本期零责任事故，但告警密度仍有下降空间',
        '监控周期 <em>' + c.meta.safeDays + '</em> 天、<em>' + c.meta.cars + '</em> 台车，共触发告警 <em>' + a.tot + '</em> 次，折合每车每日 <em>' + a.perCarDay.toFixed(2) + '</em> 次；按月度日均折算车公里 <em>' + money(c.meta.kmPeriod) + '</em> km。',
        '<b>处置</b>保持零事故的同时，把告警当作事故前兆管理，目标压到每车每日 0.5 次以内。',
        '告警密度每降 0.1 次/车日，全年可少 <b>' + Math.round(0.1 * c.meta.cars * 365) + '</b> 次风险暴露。'));
    } else {
      out.push(A('high', '本期发生 ' + c.accTotal + ' 起责任事故，百万车公里事故率 ' + c.accRate.toFixed(2),
        '同期折算车公里 <em>' + money(c.meta.kmPeriod) + '</em> km，事故率内控线 <em>' + BENCH.accRate.target + '</em> 起/百万车公里。',
        '<b>处置</b>事故必须 24 小时内录入并复盘，形成「原因—措施—责任人—关闭时间」闭环。',
        '事故率压到内控线以内，对应每百万公里减少 <b>' + Math.max(c.accRate - BENCH.accRate.target, 0).toFixed(2) + '</b> 起。'));
    }
    if (top[1] > 0) {
      out.push(A('high', '告警集中在「' + top[0] + '」，占全部告警 ' + Math.round(top[1] / Math.max(a.tot, 1) * 100) + '%',
        '超速 <em>' + a.over + '</em> 次、疲劳 <em>' + a.tired + '</em> 次、夜间 <em>' + a.night + '</em> 次、离线 <em>' + a.off + '</em> 次；处置闭环率 <em>' + pct(a.close) + '</em>。',
        '<b>处置</b>对高频车辆与驾驶员做专项约谈，把「告警—处置—复核」记入驾驶员安全档案并与绩效挂钩。',
        '单一类型告警减少 <b>40%</b>，等于每期少 <b>' + Math.round(top[1] * 0.4) + '</b> 次风险暴露。'));
    }
    if (a.close < 0.95) {
      out.push(A('mid', '告警处置闭环率 ' + pct(a.close) + '，未达 95% 要求',
        '已处置 <em>' + a.done + '</em> 次，未处置 <em>' + (a.tot - a.done) + '</em> 次；违章记录 <em>' + a.viol + '</em> 起。',
        '<b>处置</b>未处置告警当日清零，监控中心设专人复核，超时未处置自动升级到安全部。',
        '闭环率补到 95%，可减少 <b>' + Math.max(0, Math.round(a.tot * 0.95 - a.done)) + '</b> 次挂账告警。'));
    }
    return out;
  }

  function adviseService(c) {
    var out = [];
    var highB = c.branches.slice().sort(function (a, b) { return b.compRate - a.compRate; });
    var lowSat = c.branches.slice().sort(function (a, b) { return a.sat - b.sat; })[0];
    if (highB[0].compRate > BENCH.compRate.high) {
      out.push(A('high', esc(highB[0].bn) + '投诉率 ' + highB[0].compRate.toFixed(2) + ' 件/万人次，超出阈值',
        '该司 ' + c.latest + ' 受理投诉 <em>' + highB[0].comp + '</em> 件、发送旅客 <em>' + money(highB[0].svcPax) + '</em> 人次；全网 <em>' + c.compRate.toFixed(2) + '</em> 件/万人次。',
        '<b>处置</b>把投诉按「班次延误 / 服务态度 / 票价争议 / 行李」分类，占比最高的那类做专项整改。',
        '投诉率降到阈值以内，约减少 <b>' + Math.round((highB[0].compRate - BENCH.compRate.high) / 1e4 * highB[0].svcPax) + '</b> 件/月。'));
    }
    if (lowSat && lowSat.sat < 88) {
      out.push(A('mid', esc(lowSat.bn) + '满意度 ' + lowSat.sat.toFixed(1) + ' 分，为全网最低',
        '全网平均 <em>' + c.sat.toFixed(1) + '</em> 分；该司 ' + c.latest + ' 投诉 <em>' + lowSat.comp + '</em> 件。',
        '<b>处置</b>满意度与投诉率高企的分公司，优先补站务引导、发车信息播报和退改签便利度。',
        '短板补齐后，满意度通常可提升 <b>3–5</b> 分。'));
    }
    if (c.svcTrend.length > 1) {
      var first = c.svcTrend[0], last = c.svcTrend[c.svcTrend.length - 1];
      var delta = last.rate - first.rate;
      out.push(A(delta > 0 ? 'mid' : 'low',
        '投诉率 ' + (delta > 0 ? '上升' : '下降') + ' ' + Math.abs(delta).toFixed(2) + ' 件/万人次（' + first.m + ' → ' + last.m + '）',
        '三个月的投诉率依次为 ' + c.svcTrend.map(function (t) { return '<em>' + t.rate.toFixed(2) + '</em>'; }).join('、') + '；满意度 ' + c.svcTrend.map(function (t) { return '<em>' + t.sat.toFixed(1) + '</em>'; }).join('、') + '。',
        delta > 0 ? '<b>处置</b>锁定投诉上升的月份与班线，排查是否与停班、晚点集中出现同期。' : '<b>处置</b>把有效的服务动作固化成站务标准，避免指标回落。',
        '趋势比单月值更可信，建议纳入月度经营例会固定议题。'));
    }
    return out;
  }

  var ADVISE = { load: adviseLoad, punctual: advisePunctual, value: adviseValue, cost: adviseCost, safety: adviseSafety, service: adviseService };

  /* ================= ECharts ================= */
  var GOLD = '#D4AF37', GOLD_L = '#F0D68A', GOLD_D = '#8C6E36';
  var OKC = '#49B39D', BADC = '#C2604A', WARNC = '#D9A441';

  function grad(c1, c2) { return { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: c1 }, { offset: 1, color: c2 }] }; }
  function gradH(c1, c2) { return { type: 'linear', x: 0, y: 0, x2: 1, y2: 0, colorStops: [{ offset: 0, color: c1 }, { offset: 1, color: c2 }] }; }
  function baseOption() {
    return {
      backgroundColor: 'transparent',
      textStyle: { fontFamily: 'PingFang SC, Microsoft YaHei, sans-serif', color: '#B9B2A2' },
      animationDuration: 900, animationEasing: 'cubicOut',
      grid: { left: 8, right: 18, top: 30, bottom: 6, containLabel: true },
      tooltip: {
        backgroundColor: 'rgba(12,12,16,.95)', borderColor: 'rgba(212,175,55,.35)', borderWidth: 1,
        textStyle: { color: '#EFE8D8', fontSize: 12 },
        axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(212,175,55,.06)' } }
      },
      legend: { top: 0, right: 4, icon: 'roundRect', itemWidth: 9, itemHeight: 9, itemGap: 14, textStyle: { color: '#8B8578', fontSize: 11 } }
    };
  }
  function axisX(data, rot) {
    return { type: 'category', data: data, axisLine: { lineStyle: { color: 'rgba(212,175,55,.20)' } }, axisTick: { show: false },
      axisLabel: { color: '#8B8578', fontSize: 11, interval: 0, rotate: rot || 0 } };
  }
  function axisY(fmt, max) {
    return { type: 'value', max: max, splitLine: { lineStyle: { color: 'rgba(255,255,255,.055)', type: 'dashed' } }, axisLabel: { color: '#7E7A70', fontSize: 11, formatter: fmt } };
  }
  function mk(id, opt) {
    var el = document.getElementById(id);
    if (!el) return;
    var ch = echarts.init(el, null, { renderer: 'canvas' });
    ch.setOption(opt);
    charts.push(ch);
  }
  function clearCharts() { charts.forEach(function (c) { try { c.dispose(); } catch (e) {} }); charts = []; }

  function valText(id, c) {
    switch (id) {
      case 'load': return { v: (c.load * 100).toFixed(1), u: '%', st: c.load >= BENCH.load.target ? 'ok' : c.load >= BENCH.load.low ? 'mid' : 'bad' };
      case 'punctual': return { v: (c.regular * 100).toFixed(1), u: '%', st: c.regular >= BENCH.regular.target ? 'ok' : 'mid' };
      case 'value': return { v: money(c.valuePerCarDay), u: '元', st: c.valuePerCarDay >= BENCH.value.target ? 'ok' : c.valuePerCarDay >= BENCH.value.low ? 'mid' : 'bad' };
      case 'cost': return { v: c.unitCost.toFixed(3), u: '元', st: c.unitCost <= BENCH.unitCost.target ? 'ok' : c.unitCost <= BENCH.unitCost.high ? 'mid' : 'bad' };
      case 'safety': return { v: c.accRate.toFixed(2), u: '起', st: c.accRate <= BENCH.accRate.target ? 'ok' : 'bad' };
      case 'service': return { v: c.compRate.toFixed(2), u: '件', st: c.compRate <= BENCH.compRate.target ? 'ok' : c.compRate <= BENCH.compRate.high ? 'mid' : 'bad' };
    }
  }
  function navVal(id, c) { var t = valText(id, c); return t.v + t.u; }
  function stColor(st) { return st === 'ok' ? OKC : st === 'bad' ? BADC : WARNC; }
  function stText(st) { return st === 'ok' ? '达标' : st === 'bad' ? '预警' : '临界'; }
  function benchText(id) { return { load: '≥65%', punctual: '≥95%', value: '≥3,200元', cost: '≤0.240', safety: '≤0.50', service: '≤2.00' }[id]; }

  function renderOverview() {
    var c = C;
    var html = '<section class="sec">';
    html += '<div class="hero">';
    html += '<div class="hero-t">BUS OPS COCKPIT · 经营指标驾驶舱</div>';
    html += '<h1 class="hero-h">六本账驱动的<br>客运经营体检表</h1>';
    html += '<div class="hero-s">数据来自《公路客运六本账报表体系》模板 · ' + (c.meta.opFrom ? c.meta.opFrom + ' 至 ' + c.meta.opTo : '') + ' · 成本口径 ' + (c.meta.costMonth || '') + '</div>';
    html += '<div class="hero-chips">' +
      '<span class="chip">分公司<b>' + c.branches.length + '</b></span>' +
      '<span class="chip">营运车辆<b>' + c.meta.cars + '</b></span>' +
      '<span class="chip">客运周转量<b>' + money(c.turn / 1e4) + ' 万人公里</b></span>' +
      '<span class="chip">票款收入<b>' + money(c.inc / 1e4) + ' 万元</b></span></div></div>';
    html += '<div class="grid-6">';
    MODULES.forEach(function (m) {
      var t = valText(m.id, c);
      var ratio = m.id === 'cost' ? Math.min(1, BENCH.unitCost.target / (c.unitCost || 1))
        : m.id === 'safety' ? Math.max(0, 1 - c.accRate / 3)
        : m.id === 'service' ? Math.max(0, 1 - c.compRate / 5)
        : m.id === 'value' ? Math.min(1, c.valuePerCarDay / (BENCH.value.target * 1.2))
        : m.id === 'load' ? Math.min(1, c.load / 0.9) : Math.min(1, c.regular / 1);
      html += '<div class="mcard" data-go="' + m.id + '">' +
        '<div class="mc-top"><span class="mc-i">' + m.idx + '</span>' +
        '<span class="mc-st" style="color:' + stColor(t.st) + ';border-color:' + stColor(t.st) + '55;background:' + stColor(t.st) + '14">' + stText(t.st) + '</span></div>' +
        '<div class="mc-name">' + m.name + '</div>' +
        '<div class="mc-val">' + t.v + '<small>' + t.u + '</small></div>' +
        '<div class="mc-bar"><i style="width:' + (ratio * 100).toFixed(1) + '%"></i></div>' +
        '<div class="mc-x"><span>内控 ' + benchText(m.id) + '</span><span>' + m.idx + ' / 06</span></div></div>';
    });
    html += '</div>';
    html += '<div class="two">' +
      '<div class="card"><div class="card-h"><span class="card-t"><i></i>分公司六指标雷达</span><span class="card-note">越靠外越好 · 已按内控值归一</span></div><div id="chRadar" class="chart tall"></div></div>' +
      '<div class="card"><div class="card-h"><span class="card-t"><i></i>待处置清单</span><span class="card-note">按优先级自动排序</span></div><div id="riskList" class="risk" style="padding:8px 0"></div></div></div>';
    html += '</section>';
    document.getElementById('view').innerHTML = html;
    document.querySelectorAll('.mcard').forEach(function (el) { el.addEventListener('click', function () { go(el.getAttribute('data-go')); }); });

    var dims = ['实载率', '正班率', '准点率', '单车日产值', '人公里成本', '投诉率'];
    var series = c.branches.map(function (b, i) {
      var vals = [
        Math.min(1, b.load / 0.9) * 100, Math.min(1, b.regular / 1) * 100, Math.min(1, b.ontime / 1) * 100,
        Math.min(1, b.value / (BENCH.value.target * 1.2)) * 100, b.unitCost ? Math.min(1, BENCH.unitCost.target / b.unitCost) * 100 : 0,
        Math.max(0, 1 - b.compRate / 5) * 100
      ];
      var palette = ['#F0D68A', '#D4AF37', '#B8912F', '#49B39D', '#C88A5A', '#8C6E36'];
      return { name: b.bn, value: vals, lineStyle: { width: 1.4, color: palette[i % 6] }, itemStyle: { color: palette[i % 6] }, areaStyle: { color: palette[i % 6], opacity: i === 0 ? 0.18 : 0.05 } };
    });
    var ro = baseOption();
    ro.radar = { indicator: dims.map(function (d) { return { name: d, max: 100 }; }), radius: '64%', center: ['50%', '56%'],
      axisName: { color: '#8B8578', fontSize: 11 }, splitLine: { lineStyle: { color: 'rgba(212,175,55,.14)' } },
      splitArea: { areaStyle: { color: ['rgba(255,255,255,.012)', 'rgba(255,255,255,.028)'] } }, axisLine: { lineStyle: { color: 'rgba(212,175,55,.14)' } } };
    ro.legend = { bottom: 0, icon: 'roundRect', itemWidth: 9, itemHeight: 9, itemGap: 12, textStyle: { color: '#8B8578', fontSize: 11 } };
    ro.series = [{ type: 'radar', symbolSize: 3, data: series }];
    mk('chRadar', ro);

    var list = [];
    MODULES.forEach(function (m) { var ad = ADVISE[m.id](c)[0]; if (ad) list.push({ m: m, a: ad }); });
    var order = { high: 0, mid: 1, low: 2 };
    list.sort(function (x, y) { return order[x.a.level] - order[y.a.level]; });
    document.getElementById('riskList').innerHTML = list.map(function (o, i) {
      return '<div class="risk-i ' + (o.a.level === 'high' ? 'hi' : o.a.level === 'low' ? 'lo' : '') + '" data-go="' + o.m.id + '">' +
        '<span class="risk-n">0' + (i + 1) + '</span><span class="risk-t"><b>' + esc(o.m.name) + '</b> · ' + o.a.title + '</span>' +
        '<span class="risk-v">' + (o.a.level === 'high' ? '优先处置' : o.a.level === 'mid' ? '关注' : '保持') + '</span></div>';
    }).join('');
    document.querySelectorAll('.risk-i').forEach(function (el) { el.addEventListener('click', function () { go(el.getAttribute('data-go')); }); });
    bumpBars();
  }
  function bumpBars() {
    setTimeout(function () {
      document.querySelectorAll('.mc-bar i').forEach(function (el) {
        var w = el.style.width; el.style.width = '0';
        requestAnimationFrame(function () { setTimeout(function () { el.style.width = w; }, 30); });
      });
    }, 60);
  }

  function kpiCard(k, v, u, x, cls) {
    return '<div class="kpi ' + (cls || '') + '"><div class="kpi-k">' + k + '</div><div class="kpi-v">' + v + '<span class="kpi-u">' + (u || '') + '</span></div><div class="kpi-x">' + (x || '') + '</div></div>';
  }
  function chartCard(title, note, id, cls) {
    return '<div class="card"><div class="card-h"><span class="card-t"><i></i>' + title + '</span><span class="card-note">' + (note || '') + '</span></div><div id="' + id + '" class="chart ' + (cls || '') + '"></div></div>';
  }
  function adviceBlock(list) {
    var order = { high: '高优先', mid: '中优先', low: '低优先' };
    return '<div class="advice"><div class="advice-h"><h3>优化建议</h3><span class="rule"></span><span class="cnt">' + list.length + ' 条 · 依据均取自当前数据</span></div><div class="advice-list">' + list.map(function (a) {
      return '<div class="adv ' + a.level + '"><div class="adv-top"><span class="tag ' + a.level + '">' + order[a.level] + '</span></div>' +
        '<div class="adv-t">' + a.title + '</div><div class="adv-basis"><b style="color:#8C6E36;font-size:11px;letter-spacing:.1em">依据</b>　' + a.basis + '</div>' +
        '<div class="adv-act">' + a.action + '</div>' + (a.effect ? '<div class="adv-eff">测算　' + a.effect + '</div>' : '') + '</div>';
    }).join('') + '</div></div>';
  }
  function head(m) {
    return '<div class="mod-head"><span class="mod-idx">' + m.idx + '</span><div><div class="mod-title">' + m.name + '</div><div class="mod-def">' + m.def + '</div></div><div class="mod-src">数据源<b>' + m.src + '</b></div></div>';
  }
  function shell(m, body) { document.getElementById('view').innerHTML = '<section class="sec">' + head(m) + body + '</section>'; }

  function renderLoad() {
    var c = C, B = c.branches.slice().sort(function (a, b) { return a.load - b.load; });
    var low = c.routes.filter(function (r) { return r.load < BENCH.load.low; });
    var high = c.routes.filter(function (r) { return r.load >= BENCH.load.high; });
    var best = B[B.length - 1];
    var body = '<div class="kpi-row">' +
      kpiCard('全网实载率', (c.load * 100).toFixed(1), '%', '内控 ≥65% · ' + (c.load >= 0.65 ? '达标' : '未达标'), 'xl') +
      kpiCard('最高分公司', (best.load * 100).toFixed(1), '%', esc(best.bn)) +
      kpiCard('低于 50% 班线', low.length, '条', '占班线总数 ' + pct(div(low.length, c.routes.length))) +
      kpiCard('85% 以上班线', high.length, '条', '具备加班与换大车条件') + '</div>';
    body += '<div class="chart-row">' + chartCard('分公司实载率对比', '虚线为内控目标 65%', 'chA') + chartCard('班线实载率分布', '按 10 个百分点分档', 'chB') + '</div>';
    body += adviceBlock(ADVISE.load(c));
    shell(MODULES[0], body);
    var o1 = baseOption();
    o1.grid = { left: 8, right: 46, top: 14, bottom: 6, containLabel: true };
    o1.xAxis = axisY(function (v) { return (v * 100).toFixed(0) + '%'; }, 1);
    o1.yAxis = { type: 'category', data: B.map(function (x) { return x.bn; }), axisLine: { lineStyle: { color: 'rgba(212,175,55,.20)' } }, axisTick: { show: false }, axisLabel: { color: '#8B8578', fontSize: 11.5 } };
    o1.series = [{ type: 'bar', barWidth: 16, data: B.map(function (x) { return { value: x.load, itemStyle: { color: x.load >= BENCH.load.target ? gradH(GOLD_D, GOLD_L) : (x.load >= BENCH.load.low ? gradH('#6B5626', '#B8912F') : gradH('#5A2E24', BADC)) } }; }),
      label: { show: true, position: 'right', color: '#EFE8D8', fontSize: 11.5, formatter: function (p) { return (p.value * 100).toFixed(1) + '%'; } },
      markLine: { silent: true, symbol: 'none', lineStyle: { color: GOLD, type: 'dashed', width: 1, opacity: .7 }, data: [{ xAxis: BENCH.load.target }], label: { formatter: '目标 65%', color: GOLD, fontSize: 10, position: 'end' } } }];
    mk('chA', o1);
    var buckets = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    c.routes.forEach(function (r) { var i = Math.min(9, Math.floor(r.load * 10)); buckets[i]++; });
    var o2 = baseOption();
    o2.xAxis = axisX(['0-10', '10-20', '20-30', '30-40', '40-50', '50-60', '60-70', '70-80', '80-90', '90-100'].map(function (s) { return s + '%'; }), 34);
    o2.yAxis = axisY(null);
    o2.series = [{ type: 'bar', barWidth: '52%', data: buckets.map(function (v, i) { var col = i < 5 ? grad('#C2604A', '#5A2E24') : (i < 8 ? grad('#B8912F', '#6B5626') : grad(GOLD_L, GOLD_D)); return { value: v, itemStyle: { color: col, borderRadius: [3, 3, 0, 0] } }; }), label: { show: true, position: 'top', color: '#8B8578', fontSize: 10.5 } }];
    mk('chB', o2);
  }

  function renderPunctual() {
    var c = C, B = c.branches;
    var stopTotal = sum(B, function (b) { return b.stop; });
    var lowO = B.slice().sort(function (a, b) { return a.ontime - b.ontime; })[0];
    var body = '<div class="kpi-row">' +
      kpiCard('全网正班率', (c.regular * 100).toFixed(1), '%', '内控 ≥95%', 'xl') +
      kpiCard('全网准点率', (c.ontime * 100).toFixed(1), '%', '内控 ≥95%') +
      kpiCard('停班班次', stopTotal, '班', '占计划 ' + pct(div(stopTotal, sum(B, function (b) { return b.trip; })))) +
      kpiCard('准点率最低', (lowO.ontime * 100).toFixed(1), '%', esc(lowO.bn)) + '</div>';
    body += '<div class="chart-row">' + chartCard('分公司正班率与准点率', '两率同时看，才知道是「没开」还是「开晚了」', 'chA') + chartCard('停班原因构成', '原因未登记的班次单独成柱', 'chB') + '</div>';
    body += adviceBlock(ADVISE.punctual(c));
    shell(MODULES[1], body);
    var o1 = baseOption();
    o1.legend = { top: 0, right: 4, icon: 'roundRect', itemWidth: 9, itemHeight: 9, textStyle: { color: '#8B8578', fontSize: 11 } };
    o1.xAxis = axisX(B.map(function (b) { return b.bn; }), 0);
    o1.yAxis = axisY(function (v) { return (v * 100).toFixed(0) + '%'; }, 1);
    o1.series = [
      { name: '正班率', type: 'bar', barWidth: 18, data: B.map(function (b) { return b.regular; }), itemStyle: { color: grad(GOLD_L, GOLD_D), borderRadius: [3, 3, 0, 0] }, label: { show: true, position: 'top', color: '#8B8578', fontSize: 10, formatter: function (p) { return (p.value * 100).toFixed(1); } } },
      { name: '准点率', type: 'line', smooth: true, symbol: 'circle', symbolSize: 6, data: B.map(function (b) { return b.ontime; }), lineStyle: { width: 2, color: OKC }, itemStyle: { color: OKC, borderColor: '#08080A', borderWidth: 2 }, label: { show: true, position: 'bottom', color: '#6FCBB7', fontSize: 10, formatter: function (p) { return (p.value * 100).toFixed(1); } } },
      { name: '准点目标', type: 'line', data: B.map(function () { return BENCH.ontime.target; }), symbol: 'none', lineStyle: { color: 'rgba(212,175,55,.45)', type: 'dashed', width: 1 }, silent: true }
    ];
    mk('chA', o1);
    var rs = c.reasons.length ? c.reasons : [{ name: '无停班', v: 0 }];
    var o2 = baseOption();
    o2.xAxis = axisX(rs.map(function (r) { return r.name; }), rs.length > 4 ? 18 : 0);
    o2.yAxis = axisY(null);
    o2.series = [{ type: 'bar', barWidth: '46%', data: rs.map(function (r) { return { value: r.v, itemStyle: { color: grad('#C2604A', '#6B3529'), borderRadius: [3, 3, 0, 0] } }; }), label: { show: true, position: 'top', color: '#8B8578', fontSize: 11 } }];
    mk('chB', o2);
  }

  function renderValue() {
    var c = C, B = c.branches.slice().sort(function (a, b) { return a.value - b.value; });
    var avg = c.valuePerCarDay;
    var body = '<div class="kpi-row">' +
      kpiCard('全网单车日产值', money(avg), '元', '内控 ≥3,200 元', 'xl') +
      kpiCard('月票款收入', money(c.inc / 1e4, 1), '万元', c.meta.cars + ' 台车 · ' + c.meta.months + ' 个月') +
      kpiCard('最高分公司', money(B[B.length - 1].value), '元', esc(B[B.length - 1].bn)) +
      kpiCard('最低分公司', money(B[0].value), '元', esc(B[0].bn)) + '</div>';
    body += '<div class="chart-row">' + chartCard('分公司单车日产值', '虚线为全网均值', 'chA') + chartCard('成本结构占比', '单车直接成本，未含总部管理费', 'chB') + '</div>';
    body += adviceBlock(ADVISE.value(c));
    shell(MODULES[2], body);
    var o1 = baseOption();
    o1.grid = { left: 8, right: 18, top: 26, bottom: 6, containLabel: true };
    o1.xAxis = axisX(B.map(function (b) { return b.bn; }), 0);
    o1.yAxis = axisY(function (v) { return (v / 1000).toFixed(1) + 'k'; });
    o1.series = [{ type: 'bar', barWidth: 26, data: B.map(function (b) { return { value: b.value, itemStyle: { color: b.value >= BENCH.value.target ? grad(GOLD_L, GOLD_D) : grad('#8C6E36', '#4A3A18'), borderRadius: [3, 3, 0, 0] } }; }),
      label: { show: true, position: 'top', color: '#EFE8D8', fontSize: 10.5, formatter: function (p) { return money(p.value); } },
      markLine: { silent: true, symbol: 'none', lineStyle: { color: GOLD, type: 'dashed', width: 1, opacity: .65 }, data: [{ yAxis: avg }], label: { formatter: '均值', color: GOLD, fontSize: 10 } } }];
    mk('chA', o1);
    var o2 = baseOption();
    o2.tooltip = { trigger: 'item', backgroundColor: 'rgba(12,12,16,.95)', borderColor: 'rgba(212,175,55,.35)', textStyle: { color: '#EFE8D8', fontSize: 12 }, formatter: function (p) { return p.name + '<br/>' + money(p.value) + ' 元 · ' + p.percent + '%'; } };
    o2.legend = { orient: 'vertical', right: 0, top: 'center', icon: 'roundRect', itemWidth: 9, itemHeight: 9, itemGap: 9, textStyle: { color: '#8B8578', fontSize: 11 } };
    o2.series = [{ type: 'pie', radius: ['46%', '70%'], center: ['34%', '52%'], avoidLabelOverlap: true, itemStyle: { borderColor: '#0A0A0C', borderWidth: 2 }, label: { show: false },
      data: c.costParts.map(function (p, i) { var cols = ['#F0D68A', '#D4AF37', '#B8912F', '#8C6E36', '#6B5626', '#49B39D', '#4A7C74', '#3D3A32']; return { name: p.k, value: Math.round(p.v), itemStyle: { color: cols[i % 8] } }; }) }];
    mk('chB', o2);
  }

  function renderCost() {
    var c = C, B = c.branches.slice().sort(function (a, b) { return b.unitCost - a.unitCost; });
    var fuel = c.costParts[0];
    var body = '<div class="kpi-row">' +
      kpiCard('单位人公里成本', c.unitCost.toFixed(3), '元', '参考带 0.200–0.280', 'xl') +
      kpiCard('总成本', money(c.totalCost / 1e4, 1), '万元', c.meta.months + ' 个月口径') +
      kpiCard('客运周转量', money(c.turn / 1e4), '万人公里', '分母口径须与成本同周期') +
      kpiCard('燃料占成本', (div(fuel.v, c.costSum) * 100).toFixed(1), '%', '第一大可压缩项') + '</div>';
    body += '<div class="chart-row">' + chartCard('分公司单位人公里成本', '绿色带为内控参考区间', 'chA') + chartCard('成本结构（元）', '按分公司拆解，便于横向对标', 'chB') + '</div>';
    body += adviceBlock(ADVISE.cost(c));
    shell(MODULES[3], body);
    var o1 = baseOption();
    o1.grid = { left: 8, right: 22, top: 26, bottom: 6, containLabel: true };
    o1.xAxis = axisX(B.map(function (b) { return b.bn; }), 0);
    o1.yAxis = axisY(function (v) { return v.toFixed(2); });
    o1.series = [{ type: 'bar', barWidth: 26, data: B.map(function (b) { return { value: b.unitCost, itemStyle: { color: b.unitCost <= BENCH.unitCost.high ? grad(GOLD_L, GOLD_D) : grad('#C2604A', '#5A2E24'), borderRadius: [3, 3, 0, 0] } }; }),
      label: { show: true, position: 'top', color: '#EFE8D8', fontSize: 10.5, formatter: function (p) { return p.value.toFixed(3); } },
      markArea: { silent: true, itemStyle: { color: 'rgba(73,179,157,.07)' }, data: [[{ yAxis: 0.20, name: '参考带' }, { yAxis: 0.28 }]] },
      markLine: { silent: true, symbol: 'none', lineStyle: { color: OKC, type: 'dashed', width: 1, opacity: .6 }, data: [{ yAxis: 0.24 }], label: { formatter: '内控 0.240', color: OKC, fontSize: 10 } } }];
    mk('chA', o1);
    var o2 = baseOption();
    o2.legend = { top: 0, right: 0, icon: 'roundRect', itemWidth: 8, itemHeight: 8, itemGap: 8, textStyle: { color: '#8B8578', fontSize: 10 } };
    o2.grid = { left: 8, right: 12, top: 44, bottom: 6, containLabel: true };
    o2.xAxis = axisX(B.map(function (b) { return b.bn; }), 0);
    o2.yAxis = axisY(function (v) { return (v / 1e4).toFixed(0) + '万'; });
    var keys = ['fuel', 'wage', 'dep', 'toll', 'rep', 'oth'];
    var names = { fuel: '燃料', wage: '人工', dep: '折旧', toll: '路桥', rep: '维修', oth: '其他' };
    var cols = ['#F0D68A', '#D4AF37', '#B8912F', '#8C6E36', '#49B39D', '#4A7C74'];
    o2.series = keys.map(function (k, i) {
      return { name: names[k], type: 'bar', stack: 'total', barWidth: 30, itemStyle: { color: cols[i], borderColor: '#0A0A0C', borderWidth: 1 },
        data: B.map(function (b) { var rs = (DATA.cost || []).filter(function (x) { return x.b === b.b; }); return sum(rs, function (x) { return x[k] || 0; }); }) };
    });
    mk('chB', o2);
  }

  function renderSafety() {
    var c = C, B = c.branches.slice().sort(function (a, b) { return b.accRate - a.accRate; });
    var a = c.alert;
    var body = '<div class="kpi-row">' +
      kpiCard('百万车公里事故率', c.accRate.toFixed(2), '起', '内控 ≤0.50', 'xl') +
      kpiCard('本期责任事故', c.accTotal, '起', '同期折算 ' + money(c.meta.kmPeriod / 1e4, 1) + ' 万车公里') +
      kpiCard('监控告警', a.tot, '次', '每车每日 ' + a.perCarDay.toFixed(2) + ' 次') +
      kpiCard('处置闭环率', (a.close * 100).toFixed(1), '%', '内控 ≥95%') + '</div>';
    body += '<div class="chart-row">' + chartCard('分公司事故率与告警密度', '事故率为零不等于安全，告警密度才是先行指标', 'chA') + chartCard('告警类型构成', '处置闭环率 ' + (a.close * 100).toFixed(1) + '%', 'chB') + '</div>';
    body += adviceBlock(ADVISE.safety(c));
    shell(MODULES[4], body);
    var o1 = baseOption();
    o1.legend = { top: 0, right: 4, icon: 'roundRect', itemWidth: 9, itemHeight: 9, textStyle: { color: '#8B8578', fontSize: 11 } };
    o1.xAxis = axisX(B.map(function (b) { return b.bn; }), 0);
    o1.yAxis = [axisY(function (v) { return v.toFixed(1); }), { type: 'value', name: '次', nameTextStyle: { color: '#7E7A70', fontSize: 10 }, splitLine: { show: false }, axisLabel: { color: '#7E7A70', fontSize: 10 } }];
    o1.series = [
      { name: '事故率（起/百万公里）', type: 'bar', barWidth: 22, data: B.map(function (b) { return b.accRate; }), itemStyle: { color: grad('#C2604A', '#5A2E24'), borderRadius: [3, 3, 0, 0] }, label: { show: true, position: 'top', color: '#E5896F', fontSize: 10.5, formatter: function (p) { return p.value.toFixed(2); } } },
      { name: '告警次数', type: 'line', yAxisIndex: 1, smooth: true, symbol: 'circle', symbolSize: 6, data: B.map(function (b) { return b.alertTot; }), lineStyle: { color: GOLD, width: 2 }, itemStyle: { color: GOLD_L, borderColor: '#08080A', borderWidth: 2 } }
    ];
    mk('chA', o1);
    var o2 = baseOption();
    o2.tooltip = { trigger: 'item', backgroundColor: 'rgba(12,12,16,.95)', borderColor: 'rgba(212,175,55,.35)', textStyle: { color: '#EFE8D8', fontSize: 12 }, formatter: function (p) { return p.name + '<br/>' + p.value + ' 次 · ' + p.percent + '%'; } };
    o2.legend = { orient: 'vertical', right: 0, top: 'center', icon: 'roundRect', itemWidth: 9, itemHeight: 9, itemGap: 10, textStyle: { color: '#8B8578', fontSize: 11 } };
    o2.series = [{ type: 'pie', radius: ['48%', '70%'], center: ['34%', '52%'], itemStyle: { borderColor: '#0A0A0C', borderWidth: 2 }, label: { show: false },
      data: [{ name: '超速告警', value: a.over, itemStyle: { color: '#C2604A' } }, { name: '疲劳驾驶', value: a.tired, itemStyle: { color: '#D9A441' } }, { name: '夜间违规', value: a.night, itemStyle: { color: '#D4AF37' } }, { name: '离线异常', value: a.off, itemStyle: { color: '#8C6E36' } }] }];
    mk('chB', o2);
  }

  function renderService() {
    var c = C, B = c.branches.slice().sort(function (a, b) { return b.compRate - a.compRate; });
    var body = '<div class="kpi-row">' +
      kpiCard('投诉率', c.compRate.toFixed(2), '件/万', '内控 ≤2.00 · ' + c.latest, 'xl') +
      kpiCard('有效投诉', sum(B, function (b) { return b.comp; }), '件', c.latest + ' 当月') +
      kpiCard('满意度', c.sat.toFixed(1), '分', '满分 100') +
      kpiCard('最高分公司', B[0].compRate.toFixed(2), '件/万', esc(B[0].bn)) + '</div>';
    body += '<div class="chart-row">' + chartCard('分公司投诉率对比', '虚线为内控阈值 2.00 件/万人次', 'chA') + chartCard('投诉率与满意度趋势', '左轴投诉率，右轴满意度', 'chB') + '</div>';
    body += adviceBlock(ADVISE.service(c));
    shell(MODULES[5], body);
    var o1 = baseOption();
    o1.grid = { left: 8, right: 22, top: 26, bottom: 6, containLabel: true };
    o1.xAxis = axisX(B.map(function (b) { return b.bn; }), 0);
    o1.yAxis = axisY(function (v) { return v.toFixed(1); });
    o1.series = [{ type: 'bar', barWidth: 26, data: B.map(function (b) { return { value: b.compRate, itemStyle: { color: b.compRate <= BENCH.compRate.target ? grad(GOLD_L, GOLD_D) : grad('#C2604A', '#5A2E24'), borderRadius: [3, 3, 0, 0] } }; }),
      label: { show: true, position: 'top', color: '#EFE8D8', fontSize: 10.5, formatter: function (p) { return p.value.toFixed(2); } },
      markLine: { silent: true, symbol: 'none', lineStyle: { color: BADC, type: 'dashed', width: 1, opacity: .7 }, data: [{ yAxis: BENCH.compRate.target }], label: { formatter: '阈值 2.0', color: BADC, fontSize: 10 } } }];
    mk('chA', o1);
    var o2 = baseOption();
    o2.legend = { top: 0, right: 4, icon: 'roundRect', itemWidth: 9, itemHeight: 9, textStyle: { color: '#8B8578', fontSize: 11 } };
    o2.grid = { left: 8, right: 14, top: 30, bottom: 6, containLabel: true };
    o2.xAxis = axisX(c.svcTrend.map(function (t) { return t.m; }), 0);
    o2.yAxis = [axisY(function (v) { return v.toFixed(1); }), { type: 'value', min: 70, max: 100, name: '分', nameTextStyle: { color: '#7E7A70', fontSize: 10 }, splitLine: { show: false }, axisLabel: { color: '#7E7A70', fontSize: 10 } }];
    o2.series = [
      { name: '投诉率', type: 'line', smooth: true, symbol: 'circle', symbolSize: 8, data: c.svcTrend.map(function (t) { return t.rate; }),
        lineStyle: { width: 2.4, color: BADC, shadowColor: 'rgba(194,96,74,.5)', shadowBlur: 12 }, itemStyle: { color: BADC, borderColor: '#08080A', borderWidth: 2 },
        areaStyle: { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: 'rgba(194,96,74,.28)' }, { offset: 1, color: 'rgba(194,96,74,0)' }] } },
        label: { show: true, position: 'top', color: '#E5896F', fontSize: 10.5, formatter: function (p) { return p.value.toFixed(2); } } },
      { name: '满意度', type: 'line', yAxisIndex: 1, smooth: true, symbol: 'circle', symbolSize: 7, data: c.svcTrend.map(function (t) { return t.sat; }),
        lineStyle: { width: 2, color: OKC }, itemStyle: { color: OKC, borderColor: '#08080A', borderWidth: 2 }, label: { show: true, position: 'bottom', color: '#6FCBB7', fontSize: 10, formatter: function (p) { return p.value.toFixed(1); } } }
    ];
    mk('chB', o2);
  }

  function go(id, keepHash) {
    curView = id;
    clearCharts();
    if (!keepHash) { try { history.replaceState(null, '', id === 'overview' ? location.pathname + location.search : '#' + id); } catch (e) {} }
    var list = document.querySelectorAll('.nav-item');
    list.forEach(function (el) { el.classList.toggle('active', el.getAttribute('data-go') === id); });
    if (id === 'overview') renderOverview();
    else { var map = { load: renderLoad, punctual: renderPunctual, value: renderValue, cost: renderCost, safety: renderSafety, service: renderService }; (map[id] || renderOverview)(); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function buildNav(c) {
    var html = '<button class="nav-item' + (curView === 'overview' ? ' active' : '') + '" data-go="overview"><span class="ni-idx">00</span><span class="ni-name">总览</span><span class="ni-val">' + c.branches.length + ' 司</span></button>';
    MODULES.forEach(function (m) {
      html += '<button class="nav-item' + (curView === m.id ? ' active' : '') + '" data-go="' + m.id + '"><span class="ni-idx">' + m.idx + '</span><span class="ni-name">' + m.short + '</span><span class="ni-val">' + navVal(m.id, c) + '</span></button>';
    });
    document.getElementById('navList').innerHTML = html;
    document.querySelectorAll('.nav-item').forEach(function (el) { el.addEventListener('click', function () { go(el.getAttribute('data-go')); }); });
  }

  function setData(d, label, sub) {
    DATA = d; C = compute(d);
    document.getElementById('dataTitle').textContent = label;
    document.getElementById('dataSub').textContent = sub;
    document.getElementById('statusDot').style.background = OKC;
    buildNav(C);
    go(curView);
  }

  function s(v) { return v == null ? '' : String(v).trim(); }
  function findHeader(rows, keys) {
    for (var i = 0; i < Math.min(rows.length, 12); i++) {
      var line = (rows[i] || []).map(s);
      var hit = keys.filter(function (k) { return line.some(function (x) { return x.indexOf(k) === 0; }); }).length;
      if (hit >= Math.max(2, Math.floor(keys.length / 2))) return i;
    }
    return -1;
  }
  function colMap(header, alias) {
    var m = {};
    header.forEach(function (h, i) {
      Object.keys(alias).forEach(function (k) {
        if (m[k] !== undefined) return;
        if (alias[k].some(function (a) { return h.indexOf(a) === 0 || h === a; })) m[k] = i;
      });
    });
    return m;
  }
  function pick(row, m, k) { return m[k] === undefined ? undefined : row[m[k]]; }

  function parseWorkbook(wb) {
    var out = { op: [], cost: [], safe: [], svc: [], orgs: [], meta: {} };
    var found = [];
    wb.SheetNames.forEach(function (name) {
      var rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
      if (!rows.length) return;
      if (/^0?2|运.*班次|班次客流/.test(name) && found.indexOf('op') < 0) {
        var hi = findHeader(rows, ['统计日期', '班线代码', '运行状态', '售票人数', '核定座位']);
        if (hi >= 0) {
          var m = colMap(rows[hi].map(s), { d: ['统计日期', '日期'], b: ['分公司代码'], bn: ['分公司名称'], r: ['班线代码'], rn: ['班线名称'], st: ['运行状态'], pl: ['车牌号'], seat: ['核定座位'], pax: ['售票人数'], km: ['平均运距'], ok: ['准点'], why: ['停班原因'] });
          for (var i = hi + 1; i < rows.length; i++) {
            var r = rows[i]; if (!s(r[m.d])) continue;
            out.op.push({ d: fmtDate(pick(r, m, 'd')), b: s(pick(r, m, 'b')), bn: s(pick(r, m, 'bn')), r: s(pick(r, m, 'r')), rn: s(pick(r, m, 'rn')), st: s(pick(r, m, 'st')) || '正班', pl: s(pick(r, m, 'pl')), seat: n(pick(r, m, 'seat')), pax: n(pick(r, m, 'pax')), km: n(pick(r, m, 'km')), ok: s(pick(r, m, 'ok')), why: s(pick(r, m, 'why')) });
          }
          found.push('op');
        }
        return;
      }
      if (/^0?4|成本|班线成本/.test(name) && found.indexOf('cost') < 0) {
        var hi2 = findHeader(rows, ['统计月份', '总成本', '票款收入', '行驶里程']);
        if (hi2 >= 0) {
          var m2 = colMap(rows[hi2].map(s), { m: ['统计月份', '月份'], b: ['分公司代码'], bn: ['分公司名称'], r: ['班线代码'], rn: ['班线名称'], pl: ['车牌号'], km: ['行驶里程'], pax: ['载客人次'], turn: ['客运周转量'], lit: ['燃料消耗'], fuel: ['燃料费'], tire: ['轮胎费'], rep: ['维修保养'], toll: ['路桥通行费'], ins: ['保险费'], dep: ['折旧'], wage: ['工资社保'], oth: ['站务及其他'], cost: ['总成本'], inc: ['票款收入'], gp: ['单车毛利'] });
          for (var j = hi2 + 1; j < rows.length; j++) {
            var r2 = rows[j]; if (!s(r2[m2.m])) continue;
            out.cost.push({ m: s(pick(r2, m2, 'm')), b: s(pick(r2, m2, 'b')), bn: s(pick(r2, m2, 'bn')), r: s(pick(r2, m2, 'r')), rn: s(pick(r2, m2, 'rn')), pl: s(pick(r2, m2, 'pl')), km: n(pick(r2, m2, 'km')), pax: n(pick(r2, m2, 'pax')), turn: n(pick(r2, m2, 'turn')), lit: n(pick(r2, m2, 'lit')), fuel: n(pick(r2, m2, 'fuel')), tire: n(pick(r2, m2, 'tire')), rep: n(pick(r2, m2, 'rep')), toll: n(pick(r2, m2, 'toll')), ins: n(pick(r2, m2, 'ins')), dep: n(pick(r2, m2, 'dep')), wage: n(pick(r2, m2, 'wage')), oth: n(pick(r2, m2, 'oth')), cost: n(pick(r2, m2, 'cost')), inc: n(pick(r2, m2, 'inc')), gp: n(pick(r2, m2, 'gp')) });
          }
          found.push('cost');
        }
        return;
      }
      if (/^0?5|监控|安全/.test(name) && found.indexOf('safe') < 0) {
        var hi3 = findHeader(rows, ['统计日期', '告警合计', '事故起数', '车牌号']);
        if (hi3 >= 0) {
          var m3 = colMap(rows[hi3].map(s), { d: ['统计日期', '日期'], b: ['分公司代码'], pl: ['车牌号'], r: ['班线代码'], over: ['超速告警', '超速'], tired: ['疲劳驾驶告警', '疲劳'], night: ['夜间违规'], off: ['离线'], tot: ['告警合计'], done: ['已处置'], viol: ['违章记录'], acc: ['事故起数'], loss: ['事故损失'] });
          for (var k = hi3 + 1; k < rows.length; k++) {
            var r3 = rows[k]; if (!s(r3[m3.d])) continue;
            out.safe.push({ d: fmtDate(pick(r3, m3, 'd')), b: s(pick(r3, m3, 'b')), pl: s(pick(r3, m3, 'pl')), r: s(pick(r3, m3, 'r')), over: n(pick(r3, m3, 'over')), tired: n(pick(r3, m3, 'tired')), night: n(pick(r3, m3, 'night')), off: n(pick(r3, m3, 'off')), tot: n(pick(r3, m3, 'tot')), done: n(pick(r3, m3, 'done')), viol: n(pick(r3, m3, 'viol')), acc: n(pick(r3, m3, 'acc')), loss: n(pick(r3, m3, 'loss')) });
          }
          found.push('safe');
        }
        return;
      }
      if (/^0?6|服务|质量/.test(name) && found.indexOf('svc') < 0) {
        var hi4 = findHeader(rows, ['统计月份', '有效投诉', '发送旅客', '满意度']);
        if (hi4 >= 0) {
          var m4 = colMap(rows[hi4].map(s), { m: ['统计月份', '月份'], b: ['分公司代码'], bn: ['分公司名称'], pax: ['发送旅客'], comp: ['有效投诉'], done: ['办结件数'], hours: ['平均办结时长'], sat: ['满意度'], bag: ['行李差错'], praise: ['表扬'] });
          for (var q = hi4 + 1; q < rows.length; q++) {
            var r4 = rows[q]; if (!s(r4[m4.m])) continue;
            out.svc.push({ m: s(pick(r4, m4, 'm')), b: s(pick(r4, m4, 'b')), bn: s(pick(r4, m4, 'bn')), pax: n(pick(r4, m4, 'pax')), comp: n(pick(r4, m4, 'comp')), done: n(pick(r4, m4, 'done')), hours: n(pick(r4, m4, 'hours')), sat: n(pick(r4, m4, 'sat')), bag: n(pick(r4, m4, 'bag')), praise: n(pick(r4, m4, 'praise')) });
          }
          found.push('svc');
        }
        return;
      }
    });
    out.found = found;
    return out;
  }

  function fmtDate(v) {
    if (v instanceof Date) { var m = ('0' + (v.getMonth() + 1)).slice(-2), d = ('0' + v.getDate()).slice(-2); return v.getFullYear() + '-' + m + '-' + d; }
    if (typeof v === 'number' && v > 20000) { var t = new Date(Math.round((v - 25569) * 86400 * 1000)); return t.getFullYear() + '-' + ('0' + (t.getMonth() + 1)).slice(-2) + '-' + ('0' + t.getDate()).slice(-2); }
    return s(v).slice(0, 10);
  }

  function handleFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (e) {
      try {
        var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array', cellDates: true });
        var d = parseWorkbook(wb);
        var got = d.found || [];
        if (!got.length) { toast('未识别到六本账报表，请确认表头包含「分公司代码」「班次」等字段', true); return; }
        var missing = ['op', 'cost', 'safe', 'svc'].filter(function (k) { return got.indexOf(k) < 0; });
        setData(d, file.name, '已识别 ' + got.length + ' 张报表 · ' + (d.op.length + d.cost.length + d.safe.length + d.svc.length) + ' 条记录' + (missing.length ? ' · 缺 ' + missing.length + ' 类' : ''));
        toast('解析成功：' + got.length + ' 张报表，' + (d.op.length + d.cost.length + d.safe.length + d.svc.length) + ' 条记录');
        if (missing.length) setTimeout(function () { toast('缺少报表：' + missing.map(function (m) { return ({ op: '运', cost: '本', safe: '安', svc: '服' })[m]; }).join('、') + '，对应模块会显示 0', true); }, 2800);
      } catch (err) { console.error(err); toast('解析失败：' + err.message, true); }
    };
    reader.readAsArrayBuffer(file);
  }

  function boot() {
    var h = (location.hash || '').replace('#', '');
    var ok = h === 'overview' || MODULES.some(function (m) { return m.id === h; });
    if (ok) curView = h;
    if (!window.SAMPLE_DATA) {
      document.getElementById('view').innerHTML = '<div class="empty"><b>未载入样例数据</b>请点击右上角「导入报表」，或把六本账 xlsx 拖入页面。</div>';
      return;
    }
    setData(window.SAMPLE_DATA, '样例数据已载入', '集团总部 + 5 家分公司 · 虚拟演示数据');
    document.getElementById('btnSample').addEventListener('click', function () {
      setData(window.SAMPLE_DATA, '样例数据已载入', '集团总部 + 5 家分公司 · 虚拟演示数据');
      toast('已恢复样例数据');
    });
    document.getElementById('btnImport').addEventListener('click', function () { document.getElementById('fileInput').click(); });
    document.getElementById('fileInput').addEventListener('change', function (e) { handleFile(e.target.files[0]); e.target.value = ''; });
    ['dragenter', 'dragover'].forEach(function (ev) { window.addEventListener(ev, function (e) { e.preventDefault(); }); });
    window.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]); });
    window.addEventListener('resize', function () { charts.forEach(function (c) { try { c.resize(); } catch (e) {} }); });
    window.addEventListener('hashchange', function () { var hh = (location.hash || '').replace('#', '') || 'overview'; if (hh !== curView) go(hh, true); });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
