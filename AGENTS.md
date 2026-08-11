# Open Workbench Agent Protocol

Build and modify a local role-based workbench from `workbench.spec.json`.

## Required workflow

1. Map the user's role, outcomes, recurring work, inputs, decisions, outputs,
   exceptions, metrics, and desired automations.
2. Present a short work map and confirm business metric definitions before
   generating code.
3. Keep credentials out of the spec, frontend, logs, and Git.
4. Treat every connector as optional. Default external capabilities to read-only.
5. Use `node packages/core/src/cli.mjs inspect --input <csv>` for CSV sources.
6. Generate with `node packages/core/src/cli.mjs generate --spec <spec> --output-root <dir>`.
7. Validate the generated project and hand off its validation receipt.
8. Update both `workbench.spec.json` and `WORKBENCH.md` after structural changes.

Never silently enable writes, send messages, delete data, bind a server to
`0.0.0.0`, or place real company data in examples.
