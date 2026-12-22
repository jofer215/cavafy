// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import type { BinderNode } from "@/lib/project/schema";
import type { StorageBackend, StorageRef } from "./types";

/**
 * Creates storage for every binder node that has none yet (folders become
 * folders, documents become documents) and returns the binder with each
 * node's ref filled in. Used when a new project is created.
 */
export async function materializeBinder(
  storage: Pick<StorageBackend, "createDocument" | "createFolder">,
  nodes: BinderNode[],
  parent: StorageRef
): Promise<BinderNode[]> {
  return Promise.all(nodes.map(async (n) => {
    if (n.type === "document" && !n.driveId) {
      const ref = await storage.createDocument(parent, n.title);
      return { ...n, driveId: ref };
    }
    if (n.type === "folder" && !n.driveId) {
      const ref = await storage.createFolder(parent, n.title);
      const children = n.children ? await materializeBinder(storage, n.children, ref) : [];
      return { ...n, driveId: ref, children };
    }
    if (n.children) return { ...n, children: await materializeBinder(storage, n.children, parent) };
    return n;
  }));
}
