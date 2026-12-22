// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { NextRequest, NextResponse } from "next/server";
import { getBackend, unauthorized } from "@/lib/storage";

export async function GET() {
  const storage = await getBackend();
  if (!storage) return unauthorized();
  const projects = await storage.listProjects();
  return NextResponse.json(projects);
}

export async function POST(req: NextRequest) {
  const storage = await getBackend();
  if (!storage) return unauthorized();
  const { name } = await req.json();
  if (!name?.trim()) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }
  const project = await storage.createProject(name.trim());
  return NextResponse.json(project, { status: 201 });
}
