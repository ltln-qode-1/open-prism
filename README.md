<div align="center">

<img src="packaging/open-prism.svg" alt="Open Prism logo" width="96" height="96">

# Open Prism

**The open-source LaTeX editor with an AI assistant.<br>Bring any LLM, and keep your work on your own machine.**

[![CI](https://github.com/nttung245/open-prism/actions/workflows/ci.yml/badge.svg)](https://github.com/nttung245/open-prism/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/nttung245/open-prism?sort=semver)](https://github.com/nttung245/open-prism/releases)
[![Docker image](https://img.shields.io/badge/docker-ghcr.io%2Fnttung245%2Fopen--prism-2496ED?logo=docker&logoColor=white)](https://github.com/nttung245/open-prism/pkgs/container/open-prism)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

**English** · [Tiếng Việt](README.vi.md) · [简体中文](README.zh-CN.md)

[Quickstart](#quickstart) · [Architecture](#architecture) · [Documentation](GUIDE.md)

<img src="assets/readme/workspace.webp" alt="Open Prism: the LaTeX source, the compiled PDF, and the AI assistant proposing two fixes as a diff to accept or reject" width="100%">

</div>

## Why Open Prism

OpenAI Prism, the AI writing environment for LaTeX, shuts down on **January 1, 2027**. Open Prism
is an open-source alternative that you run yourself:

- **Your choice of model.** OpenAI, Anthropic, Gemini, DeepSeek, Mistral, OpenRouter, Groq, xAI
  and OpenCode Go, or local models through Ollama, vLLM, LM Studio and llama.cpp.
- **Your files stay yours.** Projects are plain folders of `.tex` files on your disk. The app
  listens on `127.0.0.1` only. Nothing leaves your computer except the requests sent to the
  model provider you chose.
- **The AI proposes, you decide.** Every edit arrives as a diff that you accept or reject.
  Nothing is written before you decide, and every change lands in a version history that you
  can roll back.
- **Bring your projects with you.** Import ZIP exports from Prism, Overleaf and arXiv, or turn
  any PDF, even a scan, into an editable LaTeX project.

## Quickstart

Open Prism runs on your own computer. Pick one way to install it:

| You have | Use | What you need |
|---|---|---|
| Linux (x64 or arm64) | [the prebuilt package](#linux-prebuilt-package) | Docker, for TeX Live |
| macOS, Windows or Linux | [the Docker image](#docker-macos-windows-linux) | Docker Desktop or Docker |
| Any machine with a toolchain | [a build from source](#build-from-source) | Rust, Node.js 22, pnpm, just, Docker |

### Linux: prebuilt package

Download `open-prism-<version>-linux-x64.tar.gz` (or `-arm64`) from
[Releases](https://github.com/nttung245/open-prism/releases), then:

```sh
docker pull texlive/texlive:latest   # TeX Live, once: a 2.6 GB download
tar -xzf open-prism-<version>-linux-x64.tar.gz
cd open-prism-<version>-linux-x64
./open-prism                         # starts Open Prism and opens the sign-in page
```

### Docker: macOS, Windows, Linux

Save [`compose.yaml`](compose.yaml) in a folder, then in that folder:

```sh
docker compose up -d              # downloads the image the first time, then starts Open Prism
docker compose logs open-prism    # shows the sign-in link
```

The image holds everything, TeX Live included, for amd64 and arm64 (Apple Silicon too).

### Build from source

```sh
git clone https://github.com/nttung245/open-prism.git && cd open-prism
just tex-pull   # TeX Live as a Docker image, once
just build      # release build of the API and the web app
just start      # runs both and prints a sign-in link
```

### Connect a model

1. Open **Settings** from the project list. Under **Add a provider**, pick the type, paste
   your API key and click **Add provider**. See [AI providers](GUIDE.md#ai-providers) for where to get
   a key, or how to use a model on your own machine.
2. Click **Test connection**: it lists the provider's models.
3. Under **Models**, choose a model for **Agent** (the assistant) and, if you like, a quicker
   one for **Fast** (quick actions, suggestions, Image to LaTeX). Click **Save models**.
4. Create a project, compile it with `Ctrl+Enter`, and open the assistant with the robot
   button.

Installation details (checking downloads, the desktop menu entry, ports, backups) and the full
documentation (server mode, features, AI providers, troubleshooting) are in [GUIDE.md](GUIDE.md).

## Architecture

```mermaid
flowchart LR
    browser["Browser"] --> web["Next.js web app<br/>Node 22 · 127.0.0.1:3737"]
    web -- "/api/* (streamed)" --> api["open-prism-api<br/>Rust · Axum · 127.0.0.1:8787"]
    api --> files[("Projects<br/>plain folders")]
    api --> db[("SQLite<br/>settings, chats, jobs")]
    api --> history[("Version history<br/>git")]
    api --> tex["TeX Live in Docker<br/>no network access"]
    api --> llm["The LLM provider<br/>you chose"]
```

| Layer | Built with |
|---|---|
| Backend | Rust, Axum, Tokio, SQLite (sqlx), libgit2, [genai](https://github.com/jeremychone/rust-genai) for LLM providers, hayro and lopdf for PDF pages and text |
| Frontend | Next.js 16, React 19, TypeScript, CodeMirror 6, pdf.js, TanStack Query, Tailwind CSS 4 |
| TeX | The official TeX Live image, latexmk and SyncTeX; Tectonic or a native TeX Live also work |
| Quality | Rust and TypeScript unit tests, end-to-end tests in Chromium against a fake model, clippy, Biome and cargo-deny in CI on every pull request; release builds with verifiable build provenance |

- **One entry point.** The Rust API only listens on `127.0.0.1`. The Next.js server serves
  the pages and forwards `/api/*` to it through a streaming route.
- **Background jobs.** Long work, such as a PDF import, runs in steps whose state is kept in
  the database, so a job interrupted by a restart resumes where it stopped.
- **Fair use of the model.** Background requests share a gate that allows three at a time
  per provider and waits out rate limits, so chat and suggestions never queue behind a job.
