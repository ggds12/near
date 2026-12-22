# NEAR

An open source workspace for issues, projects and docs. It runs on your own computer, or on your own server for a team, and keeps everything in one SQLite file.

[Guia completo em português](README.pt-BR.md)

## Install the app

- [Download for Mac](https://github.com/ggds12/near/releases/latest/download/NEAR-mac.dmg) (macOS 13 or later): open it and drag NEAR to Applications.
- [Download for Windows](https://github.com/ggds12/near/releases/latest/download/NEAR-windows.exe) (64-bit): open it and NEAR installs itself.

The installers are not signed by a paid certificate yet, so the system asks you to confirm the first time. On a Mac, try to open NEAR, then go to **System Settings → Privacy & Security** and choose **Open Anyway**. On Windows, choose **More info → Run anyway**.

On first launch, choose between keeping everything on this computer and joining a NEAR server with its address or an invitation link. New versions download by themselves. When one is ready, the icon at the top right becomes an **Update** button.

## Run from the source

You need [Node.js 26](https://nodejs.org).

```bash
git clone https://github.com/ggds12/near.git
cd near
npm install
npm start
```

Open http://127.0.0.1:5184 and create your account. The first account on the computer becomes the main one. Choose a password you will remember, because there is no recovery by email.

NEAR runs on macOS and Windows. Only the AI assistant needs a Mac. `npm run desktop` makes an app that uses this folder and its data. It does not update by itself.

## What you get

- **Issues:** list, board, timeline, sub-issues, dependencies, labels, SLAs, triage and recurring work.
- **Planning:** projects with milestones, cycles, initiatives, dashboards and reports.
- **Writing:** documents with a block editor, Markdown, files, mentions and 19 ready-made templates in English and Portuguese.
- **Teams:** private teams by invitation, with owner, editor and viewer roles and live updates.
- **Connections:** GitHub pull requests (read only), Slack and Discord notifications, CSV import from Linear, and a local MCP server for AI agents.
- **Look:** 12 themes, team and project photos, and an app for Mac and Windows that updates itself.

## Know before you use it

- `npm start` listens only on `127.0.0.1` and must not be exposed to the internet. To work with people on other computers, install the server version, which is by invitation only: [deploy guide (Portuguese)](deploy/README.md).
- Your data is in `.near/workspace.sqlite`. Close NEAR and copy that file to make a backup. Git ignores the folder. The installed app keeps its own data in `~/Library/Application Support/NEAR` or `%APPDATA%\NEAR`, with a copy from before each of the last five updates in `backups`.
- GitHub sync uses the login of the [GitHub CLI](https://cli.github.com). NEAR never stores that token. The server version uses a read-only token instead.

## Develop

```bash
npm run build   # type check and production bundle
npm test        # server checks and browser tests (needs the build and Google Chrome)
npm ci --prefix desktop/app && npm run installer   # installer for this system
```

A push to `main` with a commit that starts with `feat:` or `fix:` publishes a new version after all tests pass. The installed apps look for it every minute. If a change needs a new Electron, raise `shell` in `desktop/app/boot.cjs`, and the apps will ask for the new installer instead.

The interface is React and TypeScript in `src`. The API is in `server` and runs inside the Vite server, or in `server/main.ts` on a server. Tests use fictional data and temporary databases.

The structure of the interface is inspired by Linear. NEAR is an independent project, with its own code, name and logo, and is not affiliated with Linear or with NEAR Protocol.

## License

Copyright (C) 2026 Gustavo Gomes dos Santos. NEAR is free software under the [GNU AGPL, version 3](LICENSE). If you change it and let other people use it over a network, you must offer them the source code of your version.
