<div align="center">

<img src="packaging/open-prism.svg" alt="Open Prism 标志" width="96" height="96">

# Open Prism

**开源的 AI 辅助 LaTeX 编辑器。<br>可接入任意大语言模型，所有数据都留在你自己的电脑上。**

[![CI](https://github.com/nttung245/open-prism/actions/workflows/ci.yml/badge.svg)](https://github.com/nttung245/open-prism/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/nttung245/open-prism?sort=semver)](https://github.com/nttung245/open-prism/releases)
[![Docker image](https://img.shields.io/badge/docker-ghcr.io%2Fnttung245%2Fopen--prism-2496ED?logo=docker&logoColor=white)](https://github.com/nttung245/open-prism/pkgs/container/open-prism)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

[English](README.md) · [Tiếng Việt](README.vi.md) · **简体中文**

[快速开始](#快速开始) · [系统架构](#系统架构) · [文档（英文）](GUIDE.md)

<img src="assets/readme/workspace.webp" alt="Open Prism：LaTeX 源码、编译后的 PDF，以及以 diff 形式提出两处修改、等待接受或拒绝的 AI 助手" width="100%">

</div>

## 为什么需要 Open Prism

OpenAI 的 AI LaTeX 写作环境 OpenAI Prism 将于 **2027 年 1 月 1 日**停止服务。Open Prism
是一个由你自己运行的开源替代品：

- **模型由你选择。** 支持 OpenAI、Anthropic、Gemini、DeepSeek、Mistral、OpenRouter、Groq、xAI
  和 OpenCode Go，也支持通过 Ollama、vLLM、LM Studio 和 llama.cpp 运行的本地模型。
- **文件始终属于你。** 每个项目都是磁盘上一个普通的 `.tex` 文件夹，应用只监听 `127.0.0.1`。
  除了发往你所选模型服务商的请求，没有任何数据离开你的电脑。
- **AI 提议，你来决定。** 每处修改都以 diff 的形式呈现，由你接受或拒绝。在你做出决定之前不会
  写入任何内容，每次修改都会记入可以回滚的版本历史。
- **轻松迁移已有项目。** 可以导入 Prism、Overleaf 和 arXiv 导出的 ZIP，也能把任意 PDF（包括
  扫描件）转换成可编辑的 LaTeX 项目。

## 快速开始

Open Prism 运行在你自己的电脑上。选择一种安装方式：

| 你的环境 | 安装方式 | 需要准备 |
|---|---|---|
| Linux（x64 或 arm64） | [预构建安装包](#linux预构建安装包) | Docker，用于运行 TeX Live |
| macOS、Windows 或 Linux | [Docker 镜像](#dockermacoswindowslinux) | Docker Desktop 或 Docker |
| 已有开发工具链的电脑 | [从源码构建](#从源码构建) | Rust、Node.js 22、pnpm、just、Docker |

### Linux：预构建安装包

从 [Releases](https://github.com/nttung245/open-prism/releases) 下载
`open-prism-<version>-linux-x64.tar.gz`（或 `-arm64`），然后运行：

```sh
docker pull texlive/texlive:latest   # TeX Live，只需一次：约 2.6 GB 下载
tar -xzf open-prism-<version>-linux-x64.tar.gz
cd open-prism-<version>-linux-x64
./open-prism                         # 启动 Open Prism 并打开登录页面
```

### Docker：macOS、Windows、Linux

把 [`compose.yaml`](compose.yaml) 保存到一个文件夹，然后在该文件夹中运行：

```sh
docker compose up -d              # 首次运行会下载镜像，然后启动 Open Prism
docker compose logs open-prism    # 显示登录链接
```

镜像包含全部依赖（含 TeX Live），支持 amd64 和 arm64（包括 Apple Silicon）。

### 从源码构建

```sh
git clone https://github.com/nttung245/open-prism.git && cd open-prism
just tex-pull   # 以 Docker 镜像形式获取 TeX Live，只需一次
just build      # 构建 API 和 Web 应用的发布版本
just start      # 同时运行两者，并打印登录链接
```

### 连接模型

1. 在项目列表中打开 **Settings**。在 **Add a provider** 下选择类型，粘贴 API 密钥，然后点击
   **Add provider**。如何获取密钥或使用本地模型，请参阅（英文）
   [AI providers](GUIDE.md#ai-providers)。
2. 点击 **Test connection**，列出该服务商的可用模型。
3. 在 **Models** 下为 **Agent**（助手）选择模型；如有需要，再为 **Fast**（快捷操作、补全
   建议、图片转 LaTeX）选择一个更快的模型。点击 **Save models**。
4. 新建项目，按 `Ctrl+Enter` 编译，然后点击机器人按钮打开助手。

安装细节（校验下载文件、添加到应用菜单、修改端口、备份）以及完整文档（服务器模式、功能、
AI 提供商、故障排查）请参阅（英文）[GUIDE.md](GUIDE.md)。

## 系统架构

```mermaid
flowchart LR
    browser["浏览器"] --> web["Next.js Web 应用<br/>Node 22 · 127.0.0.1:3737"]
    web -- "/api/*（流式转发）" --> api["open-prism-api<br/>Rust · Axum · 127.0.0.1:8787"]
    api --> files[("项目<br/>普通文件夹")]
    api --> db[("SQLite<br/>设置、对话、任务")]
    api --> history[("版本历史<br/>git")]
    api --> tex["Docker 中的 TeX Live<br/>无网络访问"]
    api --> llm["你选择的<br/>模型服务商"]
```

| 层 | 技术 |
|---|---|
| 后端 | Rust、Axum、Tokio、SQLite（sqlx）、libgit2、用于对接各大模型服务商的 [genai](https://github.com/jeremychone/rust-genai)，以及用于渲染 PDF 页面和读取文字的 hayro 与 lopdf |
| 前端 | Next.js 16、React 19、TypeScript、CodeMirror 6、pdf.js、TanStack Query、Tailwind CSS 4 |
| TeX | 官方 TeX Live 镜像、latexmk 和 SyncTeX；也可使用 Tectonic 或本机安装的 TeX Live |
| 质量保障 | Rust 与 TypeScript 单元测试、在 Chromium 中针对模拟模型运行的端到端测试、clippy、Biome 和 cargo-deny，每个 pull request 都会在 CI 中运行；发布版本附带可验证的构建来源证明 |

- **单一入口。** Rust API 只监听 `127.0.0.1`。Next.js 服务器负责提供页面，并通过流式路由把
  `/api/*` 转发给 API。
- **后台任务。** PDF 导入等耗时工作按步骤执行，状态保存在数据库中，因此任务因重启而中断后会从
  中断处继续。
- **公平使用模型。** 后台请求经过一个共享闸门：每个服务商最多同时三个请求，遇到限流时自动
  等待。因此聊天和补全建议永远不会排在后台任务之后。
