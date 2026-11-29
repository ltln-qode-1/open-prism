"use client";

import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { useState } from "react";
import { apiJson } from "@/lib/api/client";
import type { AppUpdate } from "@/lib/app-update";
import { IconButton } from "./button";

const DISMISSED_RELEASE = "openprism:dismissed-update";
const CHECK_INTERVAL_MS = 5 * 60_000;

export function UpdateNotice() {
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(DISMISSED_RELEASE);
    } catch {
      return null;
    }
  });
  const { data: update } = useQuery({
    queryKey: ["app-update"],
    queryFn: ({ signal }) =>
      apiJson<AppUpdate | null>("/api/update", { signal }),
    retry: false,
    staleTime: 2 * 60_000,
    refetchOnWindowFocus: true,
    refetchInterval: CHECK_INTERVAL_MS,
  });

  if (!update || update.version === dismissed) return null;

  const dismiss = () => {
    setDismissed(update.version);
    try {
      window.localStorage.setItem(DISMISSED_RELEASE, update.version);
    } catch {
      // The notice still stays dismissed until this session ends.
    }
  };

  return (
    <aside
      aria-label="Open Prism update"
      className="fixed right-3 bottom-3 left-3 z-40 flex max-w-sm items-start gap-3 rounded-lg border border-border bg-background px-3.5 py-3 text-foreground shadow-lg sm:left-auto"
    >
      <div className="min-w-0 flex-1">
        <output className="block text-sm font-medium">
          Open Prism {update.version} is available
        </output>
        <a
          href={update.url}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-block rounded-sm text-sm text-accent underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
        >
          View release and downloads
        </a>
      </div>
      <IconButton label="Dismiss update notification" onClick={dismiss}>
        <X className="size-4" />
      </IconButton>
    </aside>
  );
}
