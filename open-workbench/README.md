# Open Workbench

Open Workbench turns a role, its recurring workflows, and optional business data into a secure local workbench. It supports Agent-guided generation and a visual setup path for people who do not use an Agent.

The MVP is local-only, runs on Windows 10+ and macOS 12+, and keeps external tools optional. Feishu CLI and WeCom CLI are detected but never installed, authorized, or given write access without the user's choice.

## Start without an Agent

Requirements: Node.js 20+.

```bash
npm start
```

Open `http://127.0.0.1:4180`, complete the four setup steps, then run the start command shown after generation.

Windows users can first run `installers/windows/install.ps1`. macOS users can run `installers/macos/install.sh`.

## Start with an Agent

- Universal: ask the Agent to read [`AGENTS.md`](AGENTS.md).
- Codex: install or point Codex to [`adapters/codex/build-open-workbench`](adapters/codex/build-open-workbench).
- WorkBuddy: import [`adapters/workbuddy/SKILL.md`](adapters/workbuddy/SKILL.md) as a custom Skill and allow it to run the repository CLI locally.
- Claude Code, Gemini CLI, and Cursor: use the adapter prompts in `adapters/` together with `AGENTS.md`.

## Data-backed workbenches

Inspect a UTF-8 CSV before using it:

```bash
node packages/core/src/cli.mjs inspect --input "/absolute/path/data.csv"
```

Confirm every metric's field, operation, unit, and ratio formula. Then generate:

```bash
node packages/core/src/cli.mjs generate --spec "/absolute/path/workbench.spec.json" --output-root "/absolute/path/output"
```

The generator refuses to overwrite an existing project and verifies the source SHA-256 fingerprint before generation.

## Connector checks

```bash
npm run doctor
```

Personal and company Feishu accounts use the same `lark-cli` binary but should use separate profiles and application authorization. A user identity accesses resources granted to that user; a bot identity does not automatically see the user's documents, calendar, or drive.

WeCom support checks `wecom-cli` installation and authorization. Both CLIs remain optional, and the MVP only declares read access in generated specs.

## Demo and validation

```bash
npm run demo
npm test
npm run validate
```

The demo uses synthetic content-operations data. Generated private rows are Git-ignored.

## Install Agent adapters

Codex users can download the adapter archive from GitHub Releases and install the
`build-open-workbench` folder as a local Skill. WorkBuddy users can import the
WorkBuddy adapter archive as a custom Skill. Both adapters call the same local
core CLI, so generated projects and safety rules stay consistent.

The source checkout remains the recommended first release installation because
it keeps the generator, setup assistant, examples, and validation tools together.

## Current scope

- Role and workflow specification
- Visual setup assistant
- CSV inspection, type inference, privacy warnings, and source fingerprint
- Confirmed metric contract and basic aggregation
- Freely adaptable local workbench template
- Feishu CLI and WeCom CLI diagnostics
- Validation receipt
- Codex, WorkBuddy, and universal Agent entry points

Database connections, live refresh, controlled writes, packaged desktop installers, and deeper Agent-specific installation flows are planned after the MVP.

## Attribution

The data-to-dashboard pipeline design was informed by [data-to-dashboard-skill](https://github.com/axing22/data-to-dashboard-skill). See [`NOTICE.md`](NOTICE.md).

## License

MIT
