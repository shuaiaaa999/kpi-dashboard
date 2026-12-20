# scripts · 依赖与复现

本 Skill 的网页本身零依赖（浏览器打开 `web/index.html` 即可）。scripts 用于**重新生成数据模板与样例数据**，便于评委复现或替换为真实数据。

## 依赖
```bash
python -m pip install openpyxl xlsxwriter
```

## 1) 生成六本账 Excel 模板（虚拟样例）
```bash
python scripts/make_template.py
# 输出：../模板/公路客运六本账报表体系_虚拟样例.xlsx（9 个 sheet，含公式与格式）
```

## 2) 从模板抽取精简样例数据（供网页离线载入）
```bash
python scripts/extract_sample.py
# 输出：../web/assets/sample-data.js（供 index.html 直接 fetch 不到的离线兜底）
```

## 3) 部署为公网网址（GitHub Pages 示例）
```bash
cd web
git init && git add . && git commit -m "init"
gh repo create kpi-dashboard --public --source=. --push
gh api -X POST repos/<owner>/kpi-dashboard/pages -f build_type=legacy
# 访问 https://<owner>.github.io/kpi-dashboard/
```

## 替换为真实数据
1. 用真实系统导出四张表（02/04/05/06），保持表头列名与模板一致。
2. 打开网页 → 导入该 xlsx 即可，无需改代码。

> AI生成
