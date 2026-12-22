// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { NextRequest, NextResponse } from "next/server";
import { getBackend, unauthorized } from "@/lib/storage";

type Params = { params: Promise<{ projectId: string }> };

export async function POST(req: NextRequest, { params }: Params) {
  const storage = await getBackend();
  if (!storage) return unauthorized();
  const { projectId } = await params;
  const project = await storage.loadProject(projectId);
  if (!project) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { title, parentFolderId } = await req.json();
  const driveId = await storage.createFolder(
    parentFolderId ?? project.driveRootId,
    title ?? "New Folder"
  );
  return NextResponse.json({ driveId });
}
