// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { redirect } from "next/navigation";
import { getBackend } from "@/lib/storage";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";

export default async function CollectionsPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const storage = await getBackend();
  if (!storage) redirect("/login");

  const { projectId } = await params;
  const project = await storage.loadProject(projectId);
  if (!project) redirect("/projects");

  return <WorkspaceShell initialProject={project} initialView="collections" />;
}
