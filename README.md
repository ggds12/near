# NEAR

An open source workspace for issues, projects and docs. It runs on your own computer and keeps everything in one SQLite file.

[Guia completo em português](README.pt-BR.md)

## Start

You need [Node.js 26](https://nodejs.org).

```bash
git clone https://github.com/ggds12/near.git
cd near
npm install
npm start
```

Open http://127.0.0.1:5184 and create your account. The first account on the computer becomes the main one. Choose a password you will remember, because there is no recovery by email.

NEAR runs on macOS and Windows. On Windows, `npm run desktop` adds a NEAR shortcut to the Desktop and the Start menu. Only the AI assistant needs a Mac.

## What you get

- **Issues:** list, board, timeline, sub-issues, dependencies, labels, SLAs, triage and recurring work.
- **Planning:** projects with milestones, cycles, initiatives, dashboards and reports.
- **Writing:** documents with a block editor, Markdown, files, mentions and 19 ready-made templates in English and Portuguese.
- **Teams:** private teams by invitation, with owner, editor and viewer roles and live updates.
- **Connections:** GitHub pull requests (read only), Slack and Discord notifications, CSV import from Linear, and a local MCP server for AI agents.
- **Look:** 12 themes, team and project photos, and an optional app for Mac and Windows (`npm run desktop`).

## Know before you use it

- NEAR listens only on `127.0.0.1`. It is not ready to be exposed to the internet, and people on other computers cannot join yet.
- Your data is in `.near/workspace.sqlite`. Close NEAR and copy that file to make a backup. Git ignores the folder.
- GitHub sync uses the login of the [GitHub CLI](https://cli.github.com). NEAR never stores that token.

## Develop

```bash
npm test        # server checks and browser tests (needs Google Chrome)
npm run build   # type check and production bundle
```

The interface is React and TypeScript in `src`. The API is in `server` and runs inside the Vite server. Tests use fictional data and an in-memory database.

The structure of the interface is inspired by Linear. NEAR is an independent project, with its own code, name and logo, and is not affiliated with Linear or with NEAR Protocol.

## License

Copyright (C) 2026 Gustavo Gomes dos Santos. NEAR is free software under the [GNU AGPL, version 3](LICENSE). If you change it and let other people use it over a network, you must offer them the source code of your version.
