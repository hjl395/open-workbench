---
name: build-open-workbench
description: Map a user's role and recurring work, inspect optional local business data, confirm metric definitions, and generate or incrementally modify a secure local Open Workbench project. Use when the user wants a personal workbench, role dashboard, operating console, workflow home, or data-backed local dashboard. Also use when adapting an existing Open Workbench project to new workflows, connectors, metrics, or page structures.
---

# Build Open Workbench

Generate a local role-based workbench without guessing business definitions or enabling external writes.

## Workflow

1. Read the repository `AGENTS.md` and the selected project's `workbench.spec.json` when one exists.
2. Map the role's outcome, recurring workflows, inputs, decisions, outputs, exceptions, metrics, and automations.
3. Present a concise work map and confirm metric formulas before generation.
4. Keep every connector optional and default it to `none` or `read`.
5. For CSV data, run the repository inspector and read its report instead of loading all raw rows into context.
6. Generate into a new directory. Never overwrite an existing generated project.
7. Run validation and open the local page to verify the primary flows and responsive layout.
8. Hand off the project path, start command, URL, metric definitions, privacy warnings, and validation receipt.

Read [references/interview.md](references/interview.md) for the role interview. Read
[references/metric-contract.md](references/metric-contract.md) when the workbench uses data.

Use the repository CLI:

```text
node packages/core/src/cli.mjs inspect --input <absolute-csv-path>
node packages/core/src/cli.mjs doctor
node packages/core/src/cli.mjs generate --spec <absolute-spec-path> --output-root <absolute-output-directory>
node packages/core/src/cli.mjs validate --project <absolute-project-directory>
```

Do not store credentials, send messages, delete resources, or enable high-risk writes as part of generation.
