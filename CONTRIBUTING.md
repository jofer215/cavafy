# Contributing to Cavafy

Cavafy is free software licensed under GPL v3. Contributions are welcome.

## Before you start

Open an issue before starting significant work. This avoids duplicate effort and lets us agree on the right approach before you invest time writing code.

For small fixes — typos, obvious bugs, minor UI polish — you can open a PR directly.

## Setting up locally

Follow the setup instructions in the [README](README.md). Local mode (`npm run dev:local`) needs no accounts; you only need a Google Cloud project if you're working on Google Drive mode.

## How to contribute

1. Fork the repo and create a branch from `main`
2. Make your changes
3. Open a pull request with a clear description of what changed and why

## What we're working on

The active roadmap is in the README. The areas most open to contribution right now are:

- **Phase 3** writing experience features (document merge, split screen, dialogue focus, annotations)
- **Phase 4** export features (PDF, DOCX, ePub)
- **Bug fixes** — open an issue first so we can confirm it's a bug
- **Accessibility** improvements
- **Alternative storage backends** — Nextcloud or other self-hosted options, and improvements to local mode (this is a long-term goal that would bring Cavafy closer to full software freedom)

## Code style

- TypeScript throughout — no `any` if avoidable
- Tailwind for styling — match the existing CSS variable conventions (`var(--bg)`, `var(--text)`, etc.)
- No comments unless the *why* is non-obvious
- Keep components focused — if a component is getting long, split it

## Licensing

By submitting a pull request you agree that your contribution will be licensed under GPL v3, the same license as the rest of the project.

## Storage backends

Projects live in Google Drive or in a local folder of Markdown files. Both implement the `StorageBackend` interface in `src/lib/storage/types.ts`; new features should work with either. Contributions that reduce reliance on proprietary services are especially welcome.
