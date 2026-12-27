// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { ProjectData, BinderNode, Piece, PieceNote } from "@/lib/project/schema";
import { generateId } from "@/lib/utils";

const MIGRATE_FOLDERS: Record<string, string> = {
  Characters: "character",
  Places: "place",
};

function makeDescriptionNote(body: string): PieceNote {
  return { id: generateId(), title: "Description", body };
}

/** The documents this migration will turn into Pieces, so their text can be read first. */
export function documentsToMigrate(project: ProjectData): BinderNode[] {
  if (project.migrations?.placesImported) return [];
  const found: BinderNode[] = [];
  const scan = (node: BinderNode) => {
    if (node.type !== "folder" || !node.children) return;
    if (MIGRATE_FOLDERS[node.title]) found.push(...node.children.filter((c) => c.type === "document"));
    node.children.forEach(scan);
  };
  project.binder.forEach(scan);
  return found;
}

function removeNodes(nodes: BinderNode[], idsToRemove: Set<string>): BinderNode[] {
  return nodes
    .filter((n) => !idsToRemove.has(n.id))
    .map((n) => n.children ? { ...n, children: removeNodes(n.children, idsToRemove) } : n);
}

/**
 * `texts` holds the plain text of each document, by binder node ID. Returns null
 * (change nothing) if already migrated or if any document's text is missing.
 */
export function migrateBinderFoldersToPieces(
  project: ProjectData,
  texts: Map<string, string>
): ProjectData | null {
  if (project.migrations?.placesImported) return null;
  if (documentsToMigrate(project).some((d) => !texts.has(d.id))) return null;

  const newPieces: Piece[] = [];
  const migratedNodeIds = new Set<string>();
  const emptyFolderIds = new Set<string>();

  function scanNode(node: BinderNode) {
    if (node.type !== "folder" || !node.children) return;
    const pieceType = MIGRATE_FOLDERS[node.title];
    if (pieceType) {
      node.children.filter((c) => c.type === "document").forEach((doc) => {
        const meta = project.metadata[doc.id];
        const description = [meta?.synopsis, texts.get(doc.id), meta?.notes].filter(Boolean).join("\n\n");
        newPieces.push({
          id: generateId(),
          name: doc.title,
          alternativeNames: [],
          pieceType,
          pieceNotes: [makeDescriptionNote(description)],
          tags: [],
          relations: [],
          createdAt: Date.now(),
          updatedAt: Date.now(),
        });
        migratedNodeIds.add(doc.id);
      });
      const remaining = node.children.filter((c) => !migratedNodeIds.has(c.id));
      if (remaining.length === 0) emptyFolderIds.add(node.id);
    }
    node.children.forEach(scanNode);
  }

  project.binder.forEach(scanNode);

  const migrations = { ...project.migrations, placesImported: true };

  if (newPieces.length === 0) {
    return { ...project, migrations };
  }

  const allRemove = new Set([...migratedNodeIds, ...emptyFolderIds]);
  return {
    ...project,
    binder: removeNodes(project.binder, allRemove),
    pieces: [...(project.pieces ?? []), ...newPieces],
    migrations,
  };
}
