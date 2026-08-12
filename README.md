# Open Workbench｜开放工作台

Open Workbench 是一个开源的本地工作台生成器。你只需要说明自己的岗位、重复工作和常用数据，它就能帮助你搭建一个匹配实际工作的个人工作台。

当前版本为 **v0.2.0 工作流版**：除了生成岗位看板，还可以把重复工作整理成结构化 SOP，在本地人工试运行，并查看步骤状态、确认点和运行回执。

它既支持 Codex、WorkBuddy、Claude Code、Gemini CLI、Cursor 等 Agent 引导搭建，也提供可视化配置页面，没有使用过 Agent 的同事同样可以完成安装和生成。

项目默认本地运行，支持 Windows 10+ 和 macOS 12+。飞书 CLI、企微 CLI 以及其他外部连接器均为可选项：只有用户主动选择后才会连接，默认只读，不会自动安装、授权或获得写入权限。

## 能做什么

- 根据岗位和工作流程生成自由布局的本地工作台
- 通过四步可视化向导完成需求配置
- 导入 CSV，自动推断字段类型并检查隐私与凭证风险
- 先确认指标口径，再计算和展示数据
- 记录数据源 SHA-256 指纹，避免误用或悄悄替换数据
- 生成验证回执，检查页面、指标和数据是否符合约定
- 按需连接飞书 CLI、企微 CLI，或完全不连接外部系统
- 适配 Codex、WorkBuddy、Claude Code、Gemini CLI 和 Cursor
- 人工触发工作流并进行安全的本地模拟执行
- 在确认步骤暂停，由用户选择继续或拒绝
- 保存运行历史、步骤状态和执行回执

> v0.2.0 不执行任意脚本、不定时运行，也不向飞书或企微发送、回写或删除数据。真实连接器执行属于后续版本。

## 不使用 Agent

需要先安装 Node.js 20 或更高版本。

```bash
npm start
```

浏览器打开 `http://127.0.0.1:4180`，完成四步配置，然后执行生成结果中显示的启动命令。

Windows 用户可以先运行：

```powershell
installers/windows/install.ps1
```

macOS 用户可以先运行：

```bash
installers/macos/install.sh
```

安装脚本只检查本地环境和可选连接器，不会代替用户完成账号授权。

## 使用 Agent

- 通用 Agent：让 Agent 先阅读 [`AGENTS.md`](AGENTS.md)
- Codex：安装或引用 [`adapters/codex/build-open-workbench`](adapters/codex/build-open-workbench)
- WorkBuddy：将 [`adapters/workbuddy/SKILL.md`](adapters/workbuddy/SKILL.md) 导入为自定义 Skill，并允许它在本地运行项目 CLI
- Claude Code、Gemini CLI、Cursor：使用 `adapters/` 中对应的提示词，并同时提供 `AGENTS.md`

所有适配器调用同一套本地核心能力，因此生成逻辑、指标契约和安全规则保持一致。

## 飞书 CLI 和企微 CLI

运行以下命令检查可选连接器是否已安装和授权：

```bash
npm run doctor
```

### 飞书个人版与企业版

个人飞书账号和企业飞书账号使用同一个 `lark-cli`，但建议分别创建独立 profile 和应用授权，避免登录状态互相覆盖。

- 个人账号：适合访问个人空间中已授权的文档、表格、日历和云盘资源
- 企业账号：适合访问企业租户内、当前账号或应用被明确授权的资源，通常还受到企业管理员权限策略约束
- 用户身份授权：继承该用户被授予的资源访问范围
- 应用或机器人身份：不会自动获得用户的文档、日历、云盘等权限，需要单独配置应用权限和资源授权

安装 `lark-cli` 不等于完成授权。Open Workbench 会检查安装和登录状态，并引导用户选择是否连接，但不会擅自发起授权或申请写权限。

### 企业微信

企微连接器会检查 `wecom-cli` 的安装与授权状态。用户可以跳过连接；选择连接时，MVP 生成的配置默认只声明读取能力。

## 使用业务数据生成工作台

先检查 UTF-8 CSV：

```bash
node packages/core/src/cli.mjs inspect --input "/absolute/path/data.csv"
```

逐项确认指标使用的字段、计算方式、单位和比率公式后，再生成工作台：

```bash
node packages/core/src/cli.mjs generate --spec "/absolute/path/workbench.spec.json" --output-root "/absolute/path/output"
```

生成器不会覆盖已有项目，并会在生成前验证数据源的 SHA-256 指纹。

## 测试与验证

```bash
npm run demo
npm test
npm run validate
```

Demo 使用合成的内容运营数据，不包含真实公司信息。生成过程中的私有明细默认由 Git 忽略。

## 当前版本范围

- 岗位与工作流定义
- 可视化配置助手
- CSV 检查、类型推断、隐私警告和数据源指纹
- 指标契约与基础聚合
- 可自由调整的本地工作台模板
- 飞书 CLI 与企微 CLI 诊断
- 生成结果验证回执
- Codex、WorkBuddy 和通用 Agent 入口
- 结构化 SOP、人工试运行、确认点和本地运行记录

数据库直连、实时刷新、受控写入、桌面安装包和更深入的 Agent 安装流程将在后续版本逐步提供。

## 设计借鉴

数据处理流水线、指标契约、安全机制和测试思路借鉴了 [data-to-dashboard-skill](https://github.com/axing22/data-to-dashboard-skill)。详细说明见 [`NOTICE.md`](NOTICE.md)。

## 开源协议

[MIT License](LICENSE)
