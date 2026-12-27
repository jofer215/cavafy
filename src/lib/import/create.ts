// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import {
  DEFAULT_PIECE_TYPES, type BinderNode, type ProjectData,
} from "@/lib/project/schema";
import type { StorageBackend, StorageRef } from "@/lib/storage/types";
import type { ImportPlan, PlanNode } from "./types";

const COLORS = ["#6366f1", "#0ea5e9", "#ec4899", "#f97316", "#22c55e", "#f59e0b", "#8b5cf6", "#94a3b8"];

/** The id of the status or label with this name, adding it if it is new. */
function optionId(list: { id: string; name: string; color: string }[], name: string): string {
  const found = list.find((o) => o.name.toLowerCase() === name.toLowerCase());
  if (found) return found.id;
  const option = { id: crypto.randomUUID(), name, color: COLORS[list.length % COLORS.length] };
  list.push(option);
  return option.id;
}

/** Creates a new project holding everything in `plan`. */
export async function createFromPlan(storage: StorageBackend, plan: ImportPlan): Promise<ProjectData> {
  const project = await storage.createProject(plan.name, []);
  project.statuses = [...project.statuses];
  project.labels = [...project.labels];

  // One item at a time: same-named siblings and API rate limits make parallel
  // creation unsafe.
  const build = async (nodes: PlanNode[], parent: StorageRef, into: BinderNode[]) => {
    for (const p of nodes) {
      const node: BinderNode = { id: crypto.randomUUID(), title: p.title, type: p.type };
      if (p.active === false) node.isActive = false;

      if (p.type === "folder") {
        node.driveId = await storage.createFolder(parent, p.title);
        node.children = [];
        into.push(node);
        await build(p.children ?? [], node.driveId, node.children);
        continue;
      }

      node.driveId = await storage.createDocument(parent, p.title);
      if (p.html) await storage.writeDocument(node.driveId, p.html);
      into.push(node);

      const words = p.html?.replace(/<br>/g, " ").replace(/<\/p>/g, " ").replace(/<[^>]+>/g, "")
        .split(/\s+/).filter(Boolean).length;
      project.metadata[node.id] = {
        synopsis: p.synopsis,
        notes: p.notes,
        status: p.status ? optionId(project.statuses, p.status) : undefined,
        label: p.label ? optionId(project.labels, p.label) : undefined,
        tags: p.keywords?.length ? { custom: p.keywords } : undefined,
        customFields: words ? { _wordCount: words } : undefined,
      };
    }
  };

  const now = Date.now();
  project.pieceTypes = DEFAULT_PIECE_TYPES;
  project.pieces = plan.pieces.map((p) => ({
    id: crypto.randomUUID(),
    name: p.name,
    alternativeNames: [],
    pieceType: p.pieceType,
    pieceNotes: [{ id: crypto.randomUUID(), title: "Description", body: p.description }],
    tags: p.tags,
    relations: [],
    createdAt: now,
    updatedAt: now,
  }));

  try {
    await build(plan.binder, project.driveRootId, project.binder);
    project.binder.push({
      id: crypto.randomUUID(),
      title: "Archive",
      type: "folder",
      role: "archive",
      isExpanded: false,
      driveId: await storage.createFolder(project.driveRootId, "Archive"),
      children: [],
    });
    const manuscript = project.binder.find((n) => n.type === "folder");
    if (manuscript) manuscript.isExpanded = true;
  } finally {
    // Saved even on failure, so whatever was copied is reachable.
    await storage.saveProject(project);
  }
  return project;
}
