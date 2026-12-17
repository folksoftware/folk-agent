# folk-agent

Folk agent: a daemon owns durable conversations; the CLI and a Telegram bot are its clients.

```sh
pnpm install

cp apps/daemon/.env.example apps/daemon/.env

pnpm start:daemon
pnpm start:cli
pnpm start:docs


# -- run telegram client
cp apps/telegram/.env.example apps/telegram/.env
pnpm start:telegram


# -- docs, demo, architecture graph
pnpm start:docs


# -- deploy daemon to remote host
cp .env.example .env
pnpm remote:deploy
```

## License

Copyright © 2026 [Folk Software](https://folk.software). MIT - see [`LICENSE`](LICENSE).

Except the docs app's [font](apps/docs/src/fonts/LICENSE) (OFL 1.1) and
[cursors](apps/docs/public/cursor), borrowed from [tonsky](https://tonsky.me/).
