use std::convert::Infallible;
use std::time::Duration;

use axum::extract::{Path, Query, Request, State};
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use futures_util::{Stream, StreamExt};
use openprism_core::compile::{CONSOLE_FILE, LOG_FILE, PDF_FILE, SYNCTEX_FILE};
use openprism_core::paths::{RelPath, resolve};
use openprism_core::pdf_pages::{
    MAX_PDF_BYTES, PdfPages, PdfPagesError, describe_pages, parse_pages,
};
use serde::Deserialize;
use tokio_stream::wrappers::BroadcastStream;
use tokio_stream::wrappers::errors::BroadcastStreamRecvError;
use tower::ServiceExt;
use tower_http::services::ServeFile;

use crate::compiler::{self, CompileResult, CompileStarted};
use crate::error::ApiError;
use crate::events::ProjectEvent;
use crate::members::ProjectAccess;
use crate::projects;
use crate::routes::projects::content_disposition;
use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/projects/{id}/compile", post(start))
        .route("/projects/{id}/compile/latest", get(latest))
        .route("/projects/{id}/compile/{run_id}", get(show))
        .route("/projects/{id}/runs/{run_id}/pages", get(pages))
        .route("/projects/{id}/runs/{run_id}/{file}", get(output))
        .route("/projects/{id}/events", get(events))
}

#[derive(Debug, Deserialize)]
struct CompileQuery {
    file: Option<String>,
}

async fn start(
    State(state): State<AppState>,
    ProjectAccess { id, principal, .. }: ProjectAccess,
    Query(query): Query<CompileQuery>,
) -> Result<(StatusCode, Json<CompileStarted>), ApiError> {
    let project = projects::get(&state, &id).await?;
    let target = query.file.as_deref().map(RelPath::parse).transpose()?;
    if let Some(file) = &target {
        let extension = file.extension().map(str::to_ascii_lowercase);
        if !matches!(extension.as_deref(), Some("tex" | "ltx" | "latex")) {
            return Err(ApiError::bad_request("select a LaTeX document to compile"));
        }
        let resolved = resolve(&state.paths.project_dir(&id), file)?;
        match tokio::fs::metadata(resolved).await {
            Ok(metadata) if metadata.is_file() => {}
            Ok(_) => return Err(ApiError::bad_request("the compile target must be a file")),
            Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
                return Err(ApiError::not_found("no such LaTeX file"));
            }
            Err(err) => return Err(ApiError::internal(err)),
        }
    }
    let run_id = state
        .compiler
        .start(&state, &project, principal.user_id(), target)?;
    projects::touch(&state, &id).await?;
    Ok((StatusCode::ACCEPTED, Json(CompileStarted { run_id })))
}

/// The newest finished compilation, or `null` if the project was never compiled.
async fn latest(
    State(state): State<AppState>,
    ProjectAccess { id, .. }: ProjectAccess,
) -> Result<Json<Option<CompileResult>>, ApiError> {
    projects::get(&state, &id).await?;
    Ok(Json(compiler::latest(&state, &id).await?))
}

async fn show(
    State(state): State<AppState>,
    _access: ProjectAccess,
    Path((id, run_id)): Path<(String, String)>,
) -> Result<Json<CompileResult>, ApiError> {
    projects::get(&state, &id).await?;
    Ok(Json(compiler::load(&state, &id, &run_id).await?))
}

/// Files of a finished run. They never change, so they may be cached for good; `ServeFile`
/// answers range requests, which pdf.js uses to load large PDFs progressively.
async fn output(
    State(state): State<AppState>,
    _access: ProjectAccess,
    Path((id, run_id, file)): Path<(String, String, String)>,
    request: Request,
) -> Result<Response, ApiError> {
    projects::get(&state, &id).await?;
    let content_type = match file.as_str() {
        PDF_FILE => "application/pdf",
        SYNCTEX_FILE => "application/gzip",
        LOG_FILE | CONSOLE_FILE => "text/plain; charset=utf-8",
        _ => return Err(ApiError::not_found("no such output file")),
    };
    // The run must belong to this project (and the id must not be a path).
    compiler::load(&state, &id, &run_id).await?;
    let path = state.paths.run_dir(&id, &run_id).join(&file);
    let mut response = ServeFile::new_with_mime(
        path,
        &content_type
            .parse()
            .map_err(|_| ApiError::internal("bad mime type"))?,
    )
    .oneshot(request)
    .await
    .map_err(ApiError::internal)?
    .map(axum::body::Body::new);
    if response.status() == StatusCode::NOT_FOUND {
        return Err(ApiError::not_found("this run has no such output"));
    }
    response.headers_mut().insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("private, max-age=31536000, immutable"),
    );
    Ok(response.into_response())
}

#[derive(Debug, Deserialize)]
struct PagesQuery {
    pages: Option<String>,
}

/// Some pages of a run's PDF (`?pages=3-7, 10`), as a smaller PDF. Like the run's other files it
/// never changes, so it may be cached for good.
async fn pages(
    State(state): State<AppState>,
    _access: ProjectAccess,
    Path((id, run_id)): Path<(String, String)>,
    Query(query): Query<PagesQuery>,
) -> Result<Response, ApiError> {
    let project = projects::get(&state, &id).await?;
    let run = compiler::load(&state, &id, &run_id).await?;
    let name = run.target.as_deref().map_or(project.name, |target| {
        RelPath::parse(target).map_or_else(|_| target.to_owned(), |p| p.file_stem().to_owned())
    });
    let path = state.paths.run_dir(&id, &run_id).join(PDF_FILE);
    let size = match tokio::fs::metadata(&path).await {
        Ok(metadata) => metadata.len(),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            return Err(ApiError::not_found("this run has no PDF"));
        }
        Err(err) => return Err(ApiError::internal(err)),
    };
    if size > MAX_PDF_BYTES {
        return Err(ApiError::new(
            StatusCode::PAYLOAD_TOO_LARGE,
            "pdf_too_large",
            format!(
                "the PDF is larger than {} MB; download the whole file instead",
                MAX_PDF_BYTES / (1024 * 1024)
            ),
        ));
    }
    let spec = query.pages.unwrap_or_default();
    let (pdf, label) = tokio::task::spawn_blocking(move || -> Result<_, ApiError> {
        let source = std::fs::read(&path).map_err(ApiError::internal)?;
        let document = PdfPages::load(&source).map_err(|err| {
            ApiError::new(
                StatusCode::UNPROCESSABLE_ENTITY,
                "unreadable_pdf",
                format!(
                    "cannot extract pages from this PDF ({err}); download the whole file instead"
                ),
            )
        })?;
        let keep = parse_pages(&spec, document.page_count())
            .map_err(|err| ApiError::bad_request(err.to_string()))?;
        let pdf = document.extract(&keep).map_err(|err| match err {
            PdfPagesError::Unreadable(_) | PdfPagesError::Write(_) => ApiError::internal(err),
        })?;
        Ok((pdf, describe_pages(&keep)))
    })
    .await??;
    Ok((
        [
            (header::CONTENT_TYPE, "application/pdf".to_owned()),
            (header::CONTENT_LENGTH, pdf.len().to_string()),
            (
                header::CONTENT_DISPOSITION,
                content_disposition(&format!("{name} (pages {label}).pdf")),
            ),
            (
                header::CACHE_CONTROL,
                "private, max-age=31536000, immutable".to_owned(),
            ),
        ],
        pdf,
    )
        .into_response())
}

/// Server-sent events of one project: file changes and compilations (`ProjectEvent` JSON). The
/// stream of someone removed from the project ends right after the `membersChanged` event.
async fn events(
    State(state): State<AppState>,
    access: ProjectAccess,
) -> Result<Sse<impl Stream<Item = Result<Event, Infallible>>>, ApiError> {
    projects::get(&state, &access.id).await?;
    let me = access.principal.user_id().map(str::to_owned);
    let events = BroadcastStream::new(state.events.subscribe(&access.id));
    let stream = futures_util::stream::unfold((events, false), move |(mut events, ended)| {
        let me = me.clone();
        async move {
            if ended {
                return None;
            }
            let event = match events.next().await? {
                Ok(event) => event,
                Err(BroadcastStreamRecvError::Lagged(_)) => ProjectEvent::Resync,
            };
            let last = me.as_deref().is_some_and(|me| event.ends_stream_of(me));
            let sse = Event::default()
                .json_data(&event)
                .unwrap_or_else(|_| Event::default().comment("unserialisable event"));
            Some((Ok(sse), (events, last)))
        }
    });
    Ok(Sse::new(stream).keep_alive(KeepAlive::new().interval(Duration::from_secs(15))))
}
