// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { NextRequest, NextResponse } from "next/server";
import { getBackend, unauthorized } from "@/lib/storage";
import { Snapshot } from "@/lib/project/schema";

type Params = { params: Promise<{ projectId: string; docId: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  const storage = await getBackend();
  if (!storage) return unauthorized();
  const { projectId, docId } = await params;
  const project = await storage.loadProject(projectId);
  if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { name, content, nodeId } = await req.json();
  if (!name || typeof content !== "string" || !nodeId) {
    return NextResponse.json({ error: "name, content, and nodeId are required" }, { status: 400 });
  }

  const driveId = await storage.createSnapshot(
    project.driveRootId,
    `${docId}_${Date.now()}`,
    content
  );

  const snapshot: Snapshot = {
    id: crypto.randomUUID(),
    name: name.trim(),
    createdAt: new Date().toISOString(),
    driveId,
  };

  const existing = project.snapshots?.[nodeId] ?? [];
  const updated = {
    ...project,
    snapshots: { ...project.snapshots, [nodeId]: [...existing, snapshot] },
    modified: new Date().toISOString(),
  };
  await storage.saveProject(updated);

  return NextResponse.json({ snapshot });
}
