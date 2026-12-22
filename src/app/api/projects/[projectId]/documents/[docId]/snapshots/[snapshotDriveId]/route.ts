// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { NextRequest, NextResponse } from "next/server";
import { getBackend, unauthorized } from "@/lib/storage";

type Params = { params: Promise<{ projectId: string; docId: string; snapshotDriveId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  const storage = await getBackend();
  if (!storage) return unauthorized();
  const { snapshotDriveId } = await params;
  try {
    const content = await storage.readSnapshot(snapshotDriveId);
    return NextResponse.json({ content });
  } catch (e) {
    console.error(`Failed to load snapshot ${snapshotDriveId}:`, e);
    return NextResponse.json({ error: "Failed to load snapshot" }, { status: 500 });
  }
}
