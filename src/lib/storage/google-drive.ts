// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { google, drive_v3 } from "googleapis";
import { createDefaultProject, BinderNode, ProjectData } from "@/lib/project/schema";
import { materializeBinder } from "./shared";
import type { DocumentContent, StorageBackend, StorageRef } from "./types";

const CAVAFY_ROOT = "Cavafy";
const PROJECT_META_FILENAME = ".cavafy-project.json";

/**
 * Stores projects in the user's Google Drive under a top-level "Cavafy" folder.
 * Each project is a Drive folder holding `.cavafy-project.json`; documents are
 * native Google Docs; snapshots are plain HTML files.
 */
export class GoogleDriveBackend implements StorageBackend {
  private readonly drive: drive_v3.Drive;

  constructor(accessToken: string) {
    const auth = new google.auth.OAuth2();
    auth.setCredentials({ access_token: accessToken });
    this.drive = google.drive({ version: "v3", auth });
  }

  // ── Projects ──────────────────────────────────────────────────────────

  async listProjects(): Promise<ProjectData[]> {
    const rootId = await this.getOrCreateCavafyRoot();

    const foldersRes = await this.drive.files.list({
      q: `'${rootId}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`,
      fields: "files(id, name, createdTime, modifiedTime)",
      orderBy: "modifiedTime desc",
    });

    const folders = foldersRes.data.files ?? [];
    const projects: ProjectData[] = [];

    for (const folder of folders) {
      if (!folder.id) continue;
      const metaRes = await this.drive.files.list({
        q: `'${folder.id}' in parents and name='${PROJECT_META_FILENAME}' and trashed=false`,
        fields: "files(id)",
      });
      const metaId = metaRes.data.files?.[0]?.id;
      if (!metaId) continue;
      const content = await this.getFileContent(metaId);
      try {
        projects.push(JSON.parse(content) as ProjectData);
      } catch {
        // corrupted meta, skip
      }
    }
    return projects;
  }

  async loadProject(projectId: string): Promise<ProjectData | null> {
    const projects = await this.listProjects();
    return projects.find((p) => p.id === projectId) ?? null;
  }

  async createProject(name: string, binder?: BinderNode[]): Promise<ProjectData> {
    const rootId = await this.getOrCreateCavafyRoot();

    const folderRes = await this.drive.files.create({
      requestBody: {
        name,
        mimeType: "application/vnd.google-apps.folder",
        parents: [rootId],
      },
      fields: "id",
    });
    if (!folderRes.data.id) throw new Error("Failed to create project folder");
    const folderId = folderRes.data.id;

    const projectId = crypto.randomUUID();
    const projectData = createDefaultProject(projectId, name, folderId);

    // Mirror binder structure into Drive: create subfolders and documents recursively
    projectData.binder = await materializeBinder(this, binder ?? projectData.binder, folderId);

    await this.saveProject(projectData);
    return projectData;
  }

  async saveProject(project: ProjectData): Promise<void> {
    const folderId = project.driveRootId;
    const existing = await this.drive.files.list({
      q: `'${folderId}' in parents and name='${PROJECT_META_FILENAME}' and trashed=false`,
      fields: "files(id)",
    });

    const content = JSON.stringify(project, null, 2);
    const media = { mimeType: "application/json", body: content };
    const existingId = existing.data.files?.[0]?.id;

    if (existingId) {
      await this.drive.files.update({ fileId: existingId, media });
    } else {
      await this.drive.files.create({
        requestBody: {
          name: PROJECT_META_FILENAME,
          mimeType: "application/json",
          parents: [folderId],
        },
        media,
        fields: "id",
      });
    }
  }

  // ── Binder items ──────────────────────────────────────────────────────

  async createDocument(parent: StorageRef, title: string): Promise<StorageRef> {
    const res = await this.drive.files.create({
      requestBody: {
        name: title,
        mimeType: "application/vnd.google-apps.document",
        parents: [parent],
      },
      fields: "id",
    });
    if (!res.data.id) throw new Error("Failed to create document");
    return res.data.id;
  }

  async createFolder(parent: StorageRef, name: string): Promise<StorageRef> {
    const res = await this.drive.files.create({
      requestBody: {
        name,
        mimeType: "application/vnd.google-apps.folder",
        parents: [parent],
      },
      fields: "id",
    });
    if (!res.data.id) throw new Error("Failed to create folder");
    return res.data.id;
  }

  async rename(ref: StorageRef, newName: string): Promise<StorageRef> {
    await this.drive.files.update({ fileId: ref, requestBody: { name: newName } });
    return ref; // Drive IDs survive renames
  }

  async trash(ref: StorageRef): Promise<void> {
    await this.drive.files.update({ fileId: ref, requestBody: { trashed: true } });
  }

  // ── Document content ──────────────────────────────────────────────────

  // Read a Google Doc as HTML (strips Google's wrapper, returns body content only).
  // No version: outside edits to Google Docs aren't detected (yet), so writes
  // never report conflicts and behave exactly as before.
  async readDocument(ref: StorageRef): Promise<DocumentContent> {
    const res = await this.drive.files.export(
      { fileId: ref, mimeType: "text/html" },
      { responseType: "text" }
    );
    const raw = res.data as string;
    const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    return { html: bodyMatch ? bodyMatch[1].trim() : raw };
  }

  // Write HTML into a Google Doc (Drive converts it to native Docs format)
  async writeDocument(ref: StorageRef, html: string): Promise<{ version?: string }> {
    await this.drive.files.update({ fileId: ref, media: { mimeType: "text/html", body: html } });
    return {};
  }

  async writeConflictCopy(ref: StorageRef, html: string): Promise<string> {
    const { data } = await this.drive.files.get({ fileId: ref, fields: "name, parents" });
    const name = `${data.name ?? "Untitled"} (conflicted copy ${new Date().toISOString().slice(0, 16).replace("T", " ")})`;
    const copyId = await this.createDocument(data.parents?.[0] ?? "root", name);
    await this.writeDocument(copyId, html);
    return name;
  }

  // ── Snapshots ─────────────────────────────────────────────────────────

  // Snapshots are stored as plain HTML files (not Google Docs)
  async createSnapshot(projectRoot: StorageRef, name: string, html: string): Promise<StorageRef> {
    const res = await this.drive.files.create({
      requestBody: {
        name: `snapshot_${name}.html`,
        mimeType: "text/html",
        parents: [projectRoot],
      },
      media: { mimeType: "text/html", body: html },
      fields: "id",
    });
    if (!res.data.id) throw new Error("Failed to create snapshot file");
    return res.data.id;
  }

  async readSnapshot(ref: StorageRef): Promise<string> {
    return this.getFileContent(ref);
  }

  // ── Drive-specific (not part of StorageBackend) ───────────────────────

  /** Reads a raw Drive file. Used by the Drive "Open with" handler. */
  async getFileContent(fileId: string): Promise<string> {
    const res = await this.drive.files.get(
      { fileId, alt: "media" },
      { responseType: "text" }
    );
    return res.data as string;
  }

  private async getOrCreateCavafyRoot(): Promise<string> {
    const res = await this.drive.files.list({
      q: `name='${CAVAFY_ROOT}' and mimeType='application/vnd.google-apps.folder' and trashed=false and 'root' in parents`,
      fields: "files(id, name)",
      spaces: "drive",
    });
    const existingId = res.data.files?.[0]?.id;
    if (existingId) return existingId;

    const folder = await this.drive.files.create({
      requestBody: { name: CAVAFY_ROOT, mimeType: "application/vnd.google-apps.folder" },
      fields: "id",
    });
    if (!folder.data.id) throw new Error("Failed to create Cavafy root folder");
    return folder.data.id;
  }
}
