//! Preview sources and auxiliary files are temporary, so a preview cannot change the
//! project's main build or the incremental state of another preview.

use std::fs;
use std::path::{Path, PathBuf};

use tempfile::TempDir;

use super::{CompileJob, without_comments};
use crate::files::{EntryKind, list_tree};
use crate::paths::{RelPath, resolve};

const WRAPPER: &str = "openprism-preview";

pub(super) struct Preview {
    pub job: CompileJob,
    pub source: Option<PathBuf>,
    _dir: TempDir,
}

pub(super) fn prepare(mut job: CompileJob, target: &RelPath) -> Result<Preview, String> {
    let target_source = read_source(&job.project_root, target)?;
    let build_dir = job.build_dir.clone();
    let dir = fs::create_dir_all(&build_dir)
        .and_then(|()| {
            tempfile::Builder::new()
                .prefix(".preview-")
                .tempdir_in(&build_dir)
        })
        .map_err(|err| format!("cannot create a preview build directory: {err}"))?;
    job.build_dir = dir.path().to_owned();

    let source = if has_document_class(&without_comments(&target_source)) {
        job.main_file = target.clone();
        None
    } else {
        let main_source = without_comments(&read_source(&job.project_root, &job.main_file)?);
        let body = literal_arguments(&main_source, "begin")
            .find_map(|(argument, rest)| (argument == "document").then_some(rest))
            .ok_or_else(|| format!("cannot find the document body in {}", job.main_file))?;
        let root = tex_filename(&job.main_file)?;
        let target_name = tex_filename(target)?;
        let include_name = target_name.strip_suffix(".tex");
        let include = include_name.filter(|name| {
            !name.contains(',')
                && literal_arguments(body, "include").any(|(argument, _)| {
                    let argument = argument.trim_start_matches("./");
                    argument.strip_suffix(".tex").unwrap_or(argument) == *name
                })
        });
        let wrapper = if let Some(name) = include {
            seed_auxiliaries(&job, &build_dir)
                .map_err(|err| format!("cannot copy preview references: {err}"))?;
            format!(
                "\\newif\\ifOpenPrismPreview\n\
                 \\AddToHook{{begindocument/before}}{{\\includeonly{{{name}}}}}\n\
                 \\AddToHook{{shipout/before}}{{\\ifOpenPrismPreview\\else\\DiscardShipoutBox\\fi}}\n\
                 \\AddToHook{{include/before}}{{\\global\\OpenPrismPreviewtrue}}\n\
                 \\AddToHook{{include/after}}{{\\global\\OpenPrismPreviewfalse}}\n\
                 \\input{{\\detokenize{{{root}}}}}\n"
            )
        } else {
            // An input fragment has no separate auxiliary checkpoint. Read it in the main
            // document's preamble context, ending the job before the rest of its body.
            format!(
                "\\AddToHook{{begindocument/end}}{{%\n\
                 \\ifcsname mainmatter\\endcsname\\mainmatter\\fi\n\
                 \\input{{\\detokenize{{{target_name}}}}}\\end{{document}}}}\n\
                 \\input{{\\detokenize{{{root}}}}}\n"
            )
        };
        let path = job.build_dir.join(format!("{WRAPPER}.tex"));
        fs::write(&path, wrapper)
            .map_err(|err| format!("cannot write the preview source: {err}"))?;
        Some(path)
    };
    Ok(Preview {
        job,
        source,
        _dir: dir,
    })
}

fn read_source(root: &Path, file: &RelPath) -> Result<String, String> {
    let path = resolve(root, file).map_err(|err| err.to_string())?;
    fs::read(path)
        .map(|bytes| String::from_utf8_lossy(&bytes).into_owned())
        .map_err(|err| format!("cannot read `{file}`: {err}"))
}

fn tex_filename(file: &RelPath) -> Result<&str, String> {
    let name = file.as_str();
    if name.contains(['{', '}', '#', '%', '"', '^']) {
        return Err(format!(
            "`{file}` has characters that cannot be used in a preview filename"
        ));
    }
    Ok(name)
}

fn has_document_class(source: &str) -> bool {
    source
        .match_indices("\\documentclass")
        .any(|(at, command)| {
            source[at + command.len()..]
                .trim_start()
                .starts_with(['[', '{'])
        })
}

/// Recognizes literal braced arguments such as `\\include{chapters/intro}`.
fn literal_arguments<'a>(
    source: &'a str,
    command: &'a str,
) -> impl Iterator<Item = (&'a str, &'a str)> {
    source.match_indices('\\').filter_map(move |(at, _)| {
        let rest = source[at + 1..].strip_prefix(command)?.trim_start();
        let (argument, rest) = rest.strip_prefix('{')?.split_once('}')?;
        Some((argument.trim(), rest))
    })
}

/// Reuse the last full build's labels and counters if it exists. LaTeX updates only its
/// copies of those files when it compiles the selected include.
fn seed_auxiliaries(job: &CompileJob, full_build: &Path) -> std::io::Result<()> {
    let main_aux = format!("{}.aux", job.main_file.file_stem());
    if !copy_if_present(
        &full_build.join(main_aux),
        &job.build_dir.join(format!("{WRAPPER}.aux")),
    )? {
        return Ok(());
    }
    let Ok(entries) = list_tree(&job.project_root) else {
        return Ok(());
    };
    for entry in entries
        .into_iter()
        .filter(|entry| entry.kind == EntryKind::File)
    {
        let Some(stem) = entry.path.strip_suffix(".tex") else {
            continue;
        };
        let Ok(aux) = RelPath::parse(&format!("{stem}.aux")) else {
            continue;
        };
        let Ok(source) = resolve(full_build, &aux) else {
            continue;
        };
        copy_if_present(&source, &aux.to_path(&job.build_dir))?;
    }
    Ok(())
}

fn copy_if_present(source: &Path, destination: &Path) -> std::io::Result<bool> {
    let metadata = match fs::symlink_metadata(source) {
        Ok(metadata) => metadata,
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(false),
        Err(err) => return Err(err),
    };
    if !metadata.is_file() {
        return Ok(false);
    }
    if let Some(parent) = destination.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::copy(source, destination)?;
    Ok(true)
}
