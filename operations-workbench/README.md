# 数分项目运营工作台

个人本地 Web 工作台，汇总训练营期数、每日 Todo、数分资源和自动化报告。

## 本地运行

```powershell
npm install
npm run dev
```

默认地址：`http://127.0.0.1:4173`

## 生产运行

```powershell
npm run build
npm run start
```

环境变量 `PORT` 可修改本地端口。

## 数据来源

- 期数日历：项目根目录 `2026-data-analysis-calendar.html`
- 放量预警：`volume-alert/reports`
- 订单核对：`order-reconciliation/reports`
- Todo：本机 `data/tasks.json`，该文件不进入 Git
