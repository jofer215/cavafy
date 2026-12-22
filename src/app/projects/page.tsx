// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { redirect } from "next/navigation";
import { getBackend, isLocalMode } from "@/lib/storage";
import { ProjectLibrary } from "@/components/workspace/ProjectLibrary";

export default async function ProjectsPage() {
  const storage = await getBackend();
  if (!storage) redirect("/login");

  const projects = await storage.listProjects();

  return <ProjectLibrary initialProjects={projects} localMode={isLocalMode()} />;
}
