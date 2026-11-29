<div align="center">

<img src="packaging/open-prism.svg" alt="Logo Open Prism" width="96" height="96">

# Open Prism

**Trình soạn LaTeX mã nguồn mở có trợ lý AI.<br>Dùng mô hình ngôn ngữ nào cũng được, mọi dữ liệu nằm trên máy của bạn.**

[![CI](https://github.com/nttung245/open-prism/actions/workflows/ci.yml/badge.svg)](https://github.com/nttung245/open-prism/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/nttung245/open-prism?sort=semver)](https://github.com/nttung245/open-prism/releases)
[![Docker image](https://img.shields.io/badge/docker-ghcr.io%2Fnttung245%2Fopen--prism-2496ED?logo=docker&logoColor=white)](https://github.com/nttung245/open-prism/pkgs/container/open-prism)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

[English](README.md) · **Tiếng Việt** · [简体中文](README.zh-CN.md)

[Bắt đầu nhanh](#bắt-đầu-nhanh) · [Kiến trúc hệ thống](#kiến-trúc-hệ-thống) · [Tài liệu (tiếng Anh)](GUIDE.md)

<img src="assets/readme/workspace.webp" alt="Open Prism: mã LaTeX, bản PDF đã biên dịch, và trợ lý AI đề xuất hai chỗ sửa dưới dạng diff để chấp nhận hay từ chối" width="100%">

</div>

## Vì sao có Open Prism

OpenAI Prism, môi trường viết LaTeX có AI của OpenAI, sẽ ngừng hoạt động vào **ngày 1/1/2027**.
Open Prism là bản thay thế mã nguồn mở mà bạn tự chạy:

- **Bạn tự chọn mô hình.** OpenAI, Anthropic, Gemini, DeepSeek, Mistral, OpenRouter, Groq, xAI
  và OpenCode Go, hoặc mô hình chạy ngay trên máy qua Ollama, vLLM, LM Studio và llama.cpp.
- **File vẫn là của bạn.** Mỗi project là một thư mục `.tex` bình thường trên ổ đĩa, và ứng
  dụng chỉ lắng nghe ở `127.0.0.1`. Không có gì rời khỏi máy, ngoài các yêu cầu gửi tới nhà
  cung cấp mô hình mà bạn chọn.
- **AI đề xuất, bạn quyết định.** Mọi chỉnh sửa hiện ra dưới dạng diff để bạn chấp nhận hay từ
  chối. Không có gì được ghi trước khi bạn quyết, và mọi thay đổi đều vào lịch sử phiên bản để
  có thể quay lại.
- **Mang theo project cũ.** Nhập file ZIP xuất từ Prism, Overleaf và arXiv, hoặc biến bất kỳ
  PDF nào, kể cả bản scan, thành một project LaTeX chỉnh sửa được.

## Bắt đầu nhanh

Open Prism chạy ngay trên máy của bạn. Chọn một cách cài:

| Bạn dùng | Cách cài | Cần có |
|---|---|---|
| Linux (x64 hoặc arm64) | [gói dựng sẵn](#linux-gói-dựng-sẵn) | Docker, để chạy TeX Live |
| macOS, Windows hoặc Linux | [image Docker](#docker-macos-windows-linux) | Docker Desktop hoặc Docker |
| Máy có sẵn bộ công cụ lập trình | [build từ mã nguồn](#build-từ-mã-nguồn) | Rust, Node.js 22, pnpm, just, Docker |

### Linux: gói dựng sẵn

Tải `open-prism-<version>-linux-x64.tar.gz` (hoặc `-arm64`) ở trang
[Releases](https://github.com/nttung245/open-prism/releases), rồi chạy:

```sh
docker pull texlive/texlive:latest   # TeX Live, chỉ cần một lần: tải khoảng 2,6 GB
tar -xzf open-prism-<version>-linux-x64.tar.gz
cd open-prism-<version>-linux-x64
./open-prism                         # khởi động Open Prism và mở trang đăng nhập
```

### Docker: macOS, Windows, Linux

Lưu file [`compose.yaml`](compose.yaml) vào một thư mục, rồi chạy trong thư mục đó:

```sh
docker compose up -d              # lần đầu sẽ tải image, sau đó khởi động Open Prism
docker compose logs open-prism    # hiện link đăng nhập
```

Image chứa sẵn mọi thứ, kể cả TeX Live, cho cả amd64 và arm64 (chạy được trên Apple Silicon).

### Build từ mã nguồn

```sh
git clone https://github.com/nttung245/open-prism.git && cd open-prism
just tex-pull   # TeX Live dạng image Docker, chỉ cần một lần
just build      # build bản release của API và web app
just start      # chạy cả hai và in ra link đăng nhập
```

### Kết nối mô hình

1. Mở **Settings** từ danh sách project. Ở mục **Add a provider**, chọn loại provider, dán API
   key rồi bấm **Add provider**. Xem [AI providers](GUIDE.md#ai-providers) (tiếng Anh) để biết
   lấy key ở đâu, hoặc cách dùng mô hình chạy trên máy.
2. Bấm **Test connection** để xem danh sách mô hình của provider.
3. Ở mục **Models**, chọn một mô hình cho **Agent** (trợ lý) và, nếu muốn, một mô hình nhanh
   hơn cho **Fast** (thao tác nhanh, gợi ý khi gõ, ảnh thành LaTeX). Bấm **Save models**.
4. Tạo một project, biên dịch bằng `Ctrl+Enter`, và mở trợ lý bằng nút hình robot.

Chi tiết cài đặt (kiểm tra file tải về, thêm vào menu ứng dụng, đổi cổng, sao lưu) và tài liệu
đầy đủ (server mode, tính năng, provider AI, xử lý sự cố) có ở [GUIDE.md](GUIDE.md) (tiếng Anh).

## Kiến trúc hệ thống

```mermaid
flowchart LR
    browser["Trình duyệt"] --> web["Web app Next.js<br/>Node 22 · 127.0.0.1:3737"]
    web -- "/api/* (truyền luồng)" --> api["open-prism-api<br/>Rust · Axum · 127.0.0.1:8787"]
    api --> files[("Project<br/>thư mục thường")]
    api --> db[("SQLite<br/>cài đặt, hội thoại, job")]
    api --> history[("Lịch sử phiên bản<br/>git")]
    api --> tex["TeX Live trong Docker<br/>không có mạng"]
    api --> llm["Nhà cung cấp mô hình<br/>bạn chọn"]
```

| Tầng | Công nghệ |
|---|---|
| Backend | Rust, Axum, Tokio, SQLite (sqlx), libgit2, [genai](https://github.com/jeremychone/rust-genai) cho các provider LLM, hayro và lopdf để dựng trang và đọc chữ trong PDF |
| Frontend | Next.js 16, React 19, TypeScript, CodeMirror 6, pdf.js, TanStack Query, Tailwind CSS 4 |
| TeX | Image TeX Live chính thức, latexmk và SyncTeX; Tectonic hoặc TeX Live cài trên máy cũng dùng được |
| Chất lượng | Unit test Rust và TypeScript, test end-to-end trên Chromium với một mô hình giả, clippy, Biome và cargo-deny chạy trong CI ở mọi pull request; bản phát hành có chứng nhận nguồn gốc kiểm chứng được |

- **Một cổng vào duy nhất.** API Rust chỉ lắng nghe ở `127.0.0.1`. Server Next.js phục vụ giao
  diện và chuyển tiếp `/api/*` sang API qua một route truyền luồng.
- **Job chạy nền.** Việc dài như nhập PDF chạy theo từng bước, trạng thái lưu trong cơ sở dữ
  liệu, nên một job bị ngắt do khởi động lại sẽ chạy tiếp từ chỗ dừng.
- **Dùng mô hình công bằng.** Các yêu cầu chạy nền đi qua một cổng chung, cho phép tối đa ba yêu
  cầu cùng lúc với mỗi provider và chờ khi bị giới hạn tần suất. Nhờ vậy chat và gợi ý không bao
  giờ phải xếp hàng sau một job.
