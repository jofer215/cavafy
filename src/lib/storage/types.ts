// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import type { BinderNode, ProjectData } from "@/lib/project/schema";

/**
 * An opaque handle to a file or folder in a storage backend.
 * For Google Drive it is a Drive file ID; a local vault backend would use a
 * path relative to the vault root. Callers must never interpret it.
 */
export type StorageRef = string;

/**
 * A document's content plus, where the backend can tell, a version token that
 * changes whenever the stored file changes (by Cavafy or by anything else).
 * Backends that can't detect outside edits leave `version` undefined.
 */
export interface DocumentContent {
  html: string;
  version?: string;
}

/**
 * Thrown by writeDocument when `baseVersion` no longer matches the stored
 * document, i.e. it was changed outside this editor since it was loaded.
 * Carries the current stored content so the caller can show or merge it.
 */
export class ConflictError extends Error {
  constructor(readonly current: DocumentContent) {
    super("Document changed since it was loaded");
    this.name = "ConflictError";
  }
}

/**
 * Everything Cavafy needs from the place a project's files live.
 * Implementations are server-side only.
 *
 * Document content is exchanged as HTML (TipTap's format); a backend that
 * stores another format (e.g. Markdown) converts at this boundary.
 */
export interface StorageBackend {
  // ── Projects ──────────────────────────────────────────────────────────
  listProjects(): Promise<ProjectData[]>;
  loadProject(projectId: string): Promise<ProjectData | null>;
  /**
   * Creates the project and its binder items (the defaults unless `binder` is
   * given), then saves its metadata.
   */
  createProject(name: string, binder?: BinderNode[]): Promise<ProjectData>;
  /** Persists project metadata into the project's root (`project.driveRootId`). */
  saveProject(project: ProjectData): Promise<void>;

  // ── Binder items ──────────────────────────────────────────────────────
  createDocument(parent: StorageRef, title: string): Promise<StorageRef>;
  createFolder(parent: StorageRef, name: string): Promise<StorageRef>;
  /** Returns the item's ref after renaming, which may differ (e.g. a file path). */
  rename(ref: StorageRef, newName: string): Promise<StorageRef>;
  trash(ref: StorageRef): Promise<void>;

  // ── Document content ──────────────────────────────────────────────────
  readDocument(ref: StorageRef): Promise<DocumentContent>;
  /**
   * Replaces the document's content. With `baseVersion`, throws ConflictError
   * instead of writing if the stored version differs. Returns the new version.
   */
  writeDocument(
    ref: StorageRef,
    html: string,
    opts?: { baseVersion?: string }
  ): Promise<{ version?: string }>;
  /**
   * Saves `html` as a new "conflicted copy" next to the document, leaving the
   * document itself untouched. Returns the copy's display name.
   */
  writeConflictCopy(ref: StorageRef, html: string): Promise<string>;

  // ── Snapshots ─────────────────────────────────────────────────────────
  /** Stores a point-in-time copy under the project root; returns its ref. */
  createSnapshot(projectRoot: StorageRef, name: string, html: string): Promise<StorageRef>;
  readSnapshot(ref: StorageRef): Promise<string>;
}
