// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import CharacterCount from "@tiptap/extension-character-count";
import Typography from "@tiptap/extension-typography";
import Highlight from "@tiptap/extension-highlight";
import { useEffect, useCallback } from "react";
import { useDocumentSync } from "./useDocumentSync";
import { ConflictBanner } from "./ConflictBanner";

interface TipTapEditorProps {
  docId: string;
  projectId: string;
  title: string;
  onWordCountChange?: (wc: number) => void;
}

export function TipTapEditor({ docId, projectId, title, onWordCountChange }: TipTapEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: "Begin writing…" }),
      CharacterCount,
      Typography,
      Highlight.configure({ multicolor: false }),
    ],
    editorProps: {
      attributes: { class: "focus:outline-none" },
    },
    onUpdate({ editor }) {
      onWordCountChange?.(editor.storage.characterCount.words());
    },
  });

  // Load, autosave, and detect edits made outside Cavafy
  const reportWordCount = useCallback(() => {
    if (editor) onWordCountChange?.(editor.storage.characterCount.words());
  }, [editor, onWordCountChange]);
  const sync = useDocumentSync({ projectId, docRef: docId, editor, onLoaded: reportWordCount });
  const { replaceContent } = sync;

  // Respond to snapshot HTML requests from SnapshotsPanel
  useEffect(() => {
    if (!editor) return;
    const handler = () => {
      window.dispatchEvent(
        new CustomEvent("cavafy:editor-html-response", { detail: editor.getHTML() })
      );
    };
    window.addEventListener("cavafy:editor-html-request", handler);
    return () => window.removeEventListener("cavafy:editor-html-request", handler);
  }, [editor]);

  // Listen for snapshot restore events dispatched by SnapshotsPanel
  useEffect(() => {
    const handler = (e: Event) => replaceContent((e as CustomEvent<string>).detail);
    window.addEventListener("cavafy:restore-content", handler);
    return () => window.removeEventListener("cavafy:restore-content", handler);
  }, [replaceContent]);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Title bar */}
      <div
        className="shrink-0 px-8 pt-8 pb-2"
        style={{ maxWidth: 720, margin: "0 auto", width: "100%" }}
      >
        <h1
          className="text-2xl font-semibold"
          style={{ color: "var(--text)", fontFamily: "var(--font-prose)" }}
        >
          {title}
        </h1>
        {(sync.conflict || sync.notice) && (
          <div className="mt-3">
            <ConflictBanner
              conflict={sync.conflict}
              notice={sync.notice}
              onUseFile={sync.resolveUseFile}
              onKeepMine={sync.resolveKeepMine}
              onDismissNotice={sync.dismissNotice}
            />
          </div>
        )}
      </div>

      {/* Editor */}
      <div className="flex-1 overflow-y-auto">
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}
