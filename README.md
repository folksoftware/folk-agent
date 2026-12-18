# Folk Agent

An agent with web search and memory. A daemon keeps the conversations in SQLite and survives restarts mid-answer; the CLI and a Telegram bot are its clients. Built on [pi-durable](https://github.com/earendil-works/pi/tree/main/packages/durable).

### Install

Requires Node 24+ (see [`.node-version`](.node-version)) and pnpm.

```sh
pnpm install
cp apps/daemon/.env.example apps/daemon/.env
pnpm start
```

`pnpm start` starts the daemon in the background (if not already running) and opens the CLI. To try it without an API key, run `MODEL=faux pnpm start`.

### Processes

```sh
# -- daemon (or pnpm start:daemon:offline for local Ollama)
pnpm start:daemon

# -- cli
pnpm start:cli

# -- telegram
cp apps/telegram/.env.example apps/telegram/.env
pnpm start:telegram
```

### Docs

Walkthrough: https://folk-agent.vercel.app

```
pnpm start:docs
```

### Deploy

```
# -- deploy daemon to remote host
cp .env.example .env
pnpm remote:deploy
```

### License

Copyright © 2026 [Folk Software](https://folk.software). MIT - see [`LICENSE`](LICENSE).
<small>Except the docs app's [font](apps/docs/src/fonts/LICENSE) (OFL 1.1) and [cursors](apps/docs/public/cursor), borrowed from [tonsky](https://tonsky.me/).</small>
