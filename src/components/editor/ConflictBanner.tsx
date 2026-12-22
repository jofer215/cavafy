// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
"use client";

import { AlertTriangle, Info, X } from "lucide-react";
import type { DocumentConflict } from "./useDocumentSync";

/**
 * Shown above a document when its file changed outside Cavafy, and for the
 * follow-up notice ("your version was saved as …").
 */
export function ConflictBanner({
  conflict,
  notice,
  onUseFile,
  onKeepMine,
  onDismissNotice,
}: {
  conflict: DocumentConflict | null;
  notice: string | null;
  onUseFile: () => void;
  onKeepMine: () => void;
  onDismissNotice: () => void;
}) {
  if (conflict) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 rounded-lg text-sm"
        style={{ backgroundColor: "var(--bg-panel)", border: "1px solid var(--border)", color: "var(--text)" }}
      >
        <div className="flex items-center gap-2 flex-1 min-w-[16rem]">
          <AlertTriangle size={16} style={{ color: "#d97706" }} className="shrink-0" />
          <span>
            This scene was changed outside Cavafy (for example in Obsidian) since you opened it.
            Autosave is paused.
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={onUseFile}
            title="Load the file's version. Your text is kept as a conflicted copy next to it."
            className="px-3 py-1.5 rounded-md font-medium"
            style={{ backgroundColor: "var(--accent)", color: "white" }}
          >
            Use the file’s version
          </button>
          <button
            onClick={onKeepMine}
            title="Overwrite the file with what's in Cavafy."
            className="px-3 py-1.5 rounded-md hover:bg-[var(--bg-elevated)]"
            style={{ border: "1px solid var(--border)", color: "var(--text)" }}
          >
            Keep mine
          </button>
        </div>
      </div>
    );
  }

  if (notice) {
    return (
      <div
        role="status"
        className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm"
        style={{ backgroundColor: "var(--bg-panel)", border: "1px solid var(--border)", color: "var(--text-muted)" }}
      >
        <Info size={14} className="shrink-0" />
        <span className="flex-1">{notice}</span>
        <button onClick={onDismissNotice} aria-label="Dismiss" className="p-1 rounded hover:bg-[var(--bg-elevated)]">
          <X size={14} />
        </button>
      </div>
    );
  }

  return null;
}
