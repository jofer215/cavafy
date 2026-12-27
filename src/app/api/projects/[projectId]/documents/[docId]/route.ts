// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { NextRequest, NextResponse } from "next/server";
import { ConflictError, getBackend, unauthorized } from "@/lib/storage";

type Params = { params: Promise<{ projectId: string; docId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const storage = await getBackend();
  if (!storage) return unauthorized();
  const { docId } = await params;
  try {
    const { html, version } = await storage.readDocument(docId);
    return NextResponse.json({ content: html, version });
  } catch (e) {
    console.error(`Failed to load document ${docId}:`, e);
    return NextResponse.json({ content: "", failed: true });
  }
}

/**
 * Body: { content, baseVersion?, onConflict?: "copy", saveAsCopy?: true }
 *
 *   baseVersion   the version the editor loaded; if the stored document has
 *                 changed since, the write is refused with 409 and the current
 *                 { content, version }, unless…
 *   onConflict    "copy": …instead save `content` as a conflicted copy and
 *                 return 200 { ok, conflictCopy }. For saves no one is
 *                 watching (unmount, offline queue), so nothing is lost.
 *   saveAsCopy    always write a conflicted copy; never touch the document.
 */
export async function PUT(req: NextRequest, { params }: Params) {
  const storage = await getBackend();
  if (!storage) return unauthorized();
  const { docId } = await params;
  const { content, baseVersion, onConflict, saveAsCopy } = await req.json();
  if (typeof content !== "string") {
    return NextResponse.json({ error: "content is required" }, { status: 400 });
  }

  if (saveAsCopy === true) {
    const conflictCopy = await storage.writeConflictCopy(docId, content);
    return NextResponse.json({ ok: true, conflictCopy });
  }

  try {
    const { version } = await storage.writeDocument(docId, content, {
      baseVersion: typeof baseVersion === "string" ? baseVersion : undefined,
    });
    return NextResponse.json({ ok: true, version });
  } catch (e) {
    if (!(e instanceof ConflictError)) throw e;
    if (onConflict === "copy") {
      const conflictCopy = await storage.writeConflictCopy(docId, content);
      return NextResponse.json({ ok: true, conflictCopy, version: e.current.version });
    }
    return NextResponse.json(
      { error: "conflict", content: e.current.html, version: e.current.version },
      { status: 409 }
    );
  }
}
