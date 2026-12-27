// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { NextRequest, NextResponse } from "next/server";
import { getBackend, unauthorized } from "@/lib/storage";
import { createFromPlan } from "@/lib/import/create";
import type { ImportPlan } from "@/lib/import/types";

export async function POST(req: NextRequest) {
  const storage = await getBackend();
  if (!storage) return unauthorized();
  const plan = (await req.json().catch(() => null)) as ImportPlan | null;
  if (!plan?.name?.trim() || !Array.isArray(plan.binder) || !Array.isArray(plan.pieces)) {
    return NextResponse.json({ error: "Invalid import" }, { status: 400 });
  }
  try {
    const project = await createFromPlan(storage, { ...plan, name: plan.name.trim() });
    return NextResponse.json(project, { status: 201 });
  } catch (e) {
    console.error("Import failed", e);
    return NextResponse.json(
      { error: "The import stopped partway. Check the new project before deleting anything." },
      { status: 500 }
    );
  }
}
