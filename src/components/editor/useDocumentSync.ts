// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
"use client";

import type { Editor } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { docCache, pendingQueue } from "@/lib/cache/db";

const AUTOSAVE_DELAY_MS = 1500;

/** The stored version that won, when a save found the document changed elsewhere. */
export interface DocumentConflict {
  html: string;
  version?: string;
}

/**
 * Loads a document into a TipTap editor and keeps it saved.
 *
 * - Autosaves 1.5s after the last edit, one save at a time.
 * - Sends the version it loaded; if the file changed outside Cavafy (e.g. in
 *   Obsidian), the save is refused and `conflict` is set. Autosave then pauses
 *   until the writer picks resolveUseFile() or resolveKeepMine().
 * - Saves nobody is watching (unmount, offline replay) can't ask, so on a
 *   conflict they write a "conflicted copy" next to the file instead.
 * - When the window regains focus and there are no unsaved edits, picks up
 *   any outside change silently.
 *
 * Backends that don't report versions (Google Drive) never conflict, so for
 * them this behaves like a plain autosave.
 */
export function useDocumentSync({
  projectId,
  docRef,
  editor,
  onLoaded,
}: {
  projectId: string;
  docRef: string | undefined;
  editor: Editor | null;
  /** Called after content from storage is put into the editor. */
  onLoaded?: () => void;
}) {
  const url = docRef ? `/api/projects/${projectId}/documents/${docRef}` : null;

  const lastSaved = useRef("");                 // editor HTML known to match storage
  const version = useRef<string | undefined>(undefined);
  const chain = useRef<Promise<void>>(Promise.resolve());
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const conflictRef = useRef<DocumentConflict | null>(null);
  const onLoadedRef = useRef(onLoaded);
  const [conflict, setConflictState] = useState<DocumentConflict | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => { onLoadedRef.current = onLoaded; }, [onLoaded]);

  const setConflict = useCallback((c: DocumentConflict | null) => {
    conflictRef.current = c;
    setConflictState(c);
  }, []);

  const applyFromStorage = useCallback((html: string, v: string | undefined) => {
    if (!editor) return;
    if (html) editor.commands.setContent(html);
    // Compare against what the editor will produce, not the server's HTML,
    // so the editor isn't treated as having unsaved changes.
    lastSaved.current = editor.getHTML();
    version.current = v;
    onLoadedRef.current?.();
  }, [editor]);

  const doSave = useCallback(async (html: string, mode: "interactive" | "background") => {
    if (!url || !docRef) return;
    if (mode === "interactive" && conflictRef.current) return; // paused until resolved
    if (html === lastSaved.current) return;

    // Always update local cache immediately so offline reads are fresh
    docCache.set({ driveId: docRef, projectId, content: html, savedAt: new Date().toISOString() });
    const body = {
      content: html,
      baseVersion: version.current,
      ...(mode === "background" ? { onConflict: "copy" } : {}),
    };

    let res: Response;
    try {
      res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      // Offline — queue for sync when back online. Replayed later, unattended.
      pendingQueue.push({
        url,
        method: "PUT",
        body: JSON.stringify({ ...body, onConflict: "copy" }),
        createdAt: new Date().toISOString(),
      });
      window.dispatchEvent(new CustomEvent("cavafy:pending-writes-changed"));
      lastSaved.current = html;
      return;
    }

    if (res.status === 409) {
      const data = await res.json();
      setConflict({ html: data.content ?? "", version: data.version });
      return;
    }
    if (!res.ok) return; // server error: leave lastSaved so the next edit retries

    const data = await res.json().catch(() => ({}));
    lastSaved.current = html;
    version.current = data.version;
    if (data.conflictCopy) setNotice(`Your latest edits were saved as “${data.conflictCopy}”.`);
  }, [url, docRef, projectId, setConflict]);

  /** Queue a save after any save already in flight. */
  const save = useCallback(
    (html: string, mode: "interactive" | "background" = "interactive") => {
      chain.current = chain.current.then(() => doSave(html, mode)).catch(() => {});
      return chain.current;
    },
    [doSave]
  );

  // Load — try storage first, fall back to the IndexedDB cache
  useEffect(() => {
    if (!editor || !url || !docRef) return;
    let cancelled = false;

    fetch(url)
      .then((r) => r.json())
      .then(({ content, version: v }) => {
        if (cancelled) return;
        applyFromStorage(content ?? "", v);
        // Freshen the cache on every successful load
        if (content) docCache.set({ driveId: docRef, projectId, content, savedAt: new Date().toISOString() });
      })
      .catch(async () => {
        const cached = await docCache.get(docRef);
        if (cancelled) return;
        if (cached) applyFromStorage(cached.content, undefined);
        else console.warn("Document not in cache and storage unreachable:", docRef);
      });

    return () => { cancelled = true; };
  }, [editor, url, docRef, projectId, applyFromStorage]);

  // Autosave on edits
  useEffect(() => {
    if (!editor) return;
    const onUpdate = () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        saveTimer.current = null;
        save(editor.getHTML());
      }, AUTOSAVE_DELAY_MS);
    };
    editor.on("update", onUpdate);
    return () => { editor.off("update", onUpdate); };
  }, [editor, save]);

  // On returning to the window, pick up outside edits if nothing is unsaved
  useEffect(() => {
    if (!editor || !url) return;
    const isClean = () =>
      !conflictRef.current && !saveTimer.current && editor.getHTML() === lastSaved.current;

    const refresh = () => {
      if (document.visibilityState !== "visible" || !isClean()) return;
      chain.current = chain.current.then(async () => {
        const r = await fetch(url);
        if (!r.ok) return;
        const { content, version: v } = await r.json();
        if (!v || v === version.current || !isClean()) return;
        applyFromStorage(content ?? "", v);
      }).catch(() => {});
    };

    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [editor, url, applyFromStorage]);

  // Flush unsaved edits on unmount (unattended: a conflict becomes a copy)
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; }, [save]);
  useEffect(() => {
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = null;
      if (editor) saveRef.current(editor.getHTML(), "background");
    };
  }, [editor]);

  /** Load the stored version; first keep the writer's text as a conflicted copy. */
  const resolveUseFile = useCallback(async () => {
    const c = conflictRef.current;
    if (!c || !editor || !url) return;
    try {
      const res = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: editor.getHTML(), saveAsCopy: true }),
      });
      if (!res.ok) throw new Error(String(res.status));
      const { conflictCopy } = await res.json();
      applyFromStorage(c.html, c.version);
      setConflict(null);
      setNotice(`Your version was saved as “${conflictCopy}”.`);
    } catch {
      setNotice("Couldn’t save a copy of your version, so nothing was replaced. Try again.");
    }
  }, [editor, url, applyFromStorage, setConflict]);

  /** Overwrite the stored version with the editor's content. */
  const resolveKeepMine = useCallback(() => {
    const c = conflictRef.current;
    if (!c || !editor) return;
    version.current = c.version;
    lastSaved.current = "";
    setConflict(null);
    save(editor.getHTML());
  }, [editor, save, setConflict]);

  /** Replace the editor's content and save it (e.g. restoring a snapshot). */
  const replaceContent = useCallback((html: string) => {
    if (!editor) return;
    editor.commands.setContent(html);
    lastSaved.current = "";
    save(editor.getHTML());
  }, [editor, save]);

  return {
    conflict,
    notice,
    dismissNotice: useCallback(() => setNotice(null), []),
    resolveUseFile,
    resolveKeepMine,
    replaceContent,
  };
}
