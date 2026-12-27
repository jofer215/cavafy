// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import type { BinderNode } from "@/lib/project/schema";

function htmlToText(html: string): string {
  const spaced = html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|li|h[1-6]|blockquote|pre)>/gi, "$&\n\n");
  const text = new DOMParser().parseFromString(spaced, "text/html").body.textContent ?? "";
  return text.replace(/\n{3,}/g, "\n\n").trim();
}

/** Plain text by binder node ID. Documents that can't be read are left out. */
export async function readDocumentTexts(
  projectId: string,
  docs: BinderNode[]
): Promise<Map<string, string>> {
  const texts = new Map<string, string>();
  // One at a time, to stay within Drive's rate limits.
  for (const doc of docs) {
    if (!doc.driveId) { texts.set(doc.id, ""); continue; }
    try {
      const res = await fetch(`/api/projects/${projectId}/documents/${doc.driveId}`);
      const data = await res.json();
      if (res.ok && !data.failed && typeof data.content === "string") {
        texts.set(doc.id, htmlToText(data.content));
      }
    } catch {
      // offline or signed out: try again next time the project is opened
    }
  }
  return texts;
}
