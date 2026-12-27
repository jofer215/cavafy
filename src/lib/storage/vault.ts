// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { promises as fs, existsSync, statSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { createDefaultProject, BinderNode, ProjectData } from "@/lib/project/schema";
import { htmlToMarkdown, markdownToHtml, splitFrontmatter } from "./markdown";
import { materializeBinder } from "./shared";
import { ConflictError, type DocumentContent, type StorageBackend, type StorageRef } from "./types";

/** Cavafy's own files inside each project folder. Obsidian hides dot-folders. */
const META_DIR = ".cavafy";
const PROJECT_FILE = "project.json";
const SNAPSHOT_DIR = "snapshots";
const TRASH_DIR = "trash";

/**
 * Stores projects as plain folders and Markdown files on this machine, laid out
 * so the same folder works as (part of) an Obsidian vault:
 *
 *   <vault>/
 *     My Novel/                    ← a project (any folder with .cavafy/project.json)
 *       .cavafy/project.json       ← binder order, metadata, settings
 *       .cavafy/snapshots/*.html
 *       .cavafy/trash/
 *       Manuscript/Chapter 1/Scene 1.md
 *
 * Refs are vault-relative POSIX paths, base64url-encoded so they can sit in a
 * URL path segment (`/api/projects/:id/documents/:ref`). Every ref is checked
 * to resolve inside the vault before it is touched.
 */
export class VaultBackend implements StorageBackend {
  private readonly root: string;

  constructor(vaultDir: string) {
    const expanded = vaultDir.startsWith("~")
      ? path.join(os.homedir(), vaultDir.slice(1))
      : vaultDir;
    const resolved = path.resolve(expanded);
    if (!existsSync(resolved) || !statSync(resolved).isDirectory()) {
      throw new Error(`CAVAFY_VAULT is not a folder: ${resolved}`);
    }
    this.root = realpathSync(resolved);
  }

  // ── Projects ──────────────────────────────────────────────────────────

  async listProjects(): Promise<ProjectData[]> {
    const entries = await fs.readdir(this.root, { withFileTypes: true });
    const found: { project: ProjectData; mtime: number }[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory() || entry.name.startsWith(".")) continue;
      const metaPath = path.join(this.root, entry.name, META_DIR, PROJECT_FILE);
      try {
        const [text, stat] = await Promise.all([fs.readFile(metaPath, "utf8"), fs.stat(metaPath)]);
        found.push({ project: JSON.parse(text) as ProjectData, mtime: stat.mtimeMs });
      } catch {
        // not a Cavafy project, or corrupted meta: skip
      }
    }
    found.sort((a, b) => b.mtime - a.mtime);
    return found.map((f) => f.project);
  }

  async loadProject(projectId: string): Promise<ProjectData | null> {
    const projects = await this.listProjects();
    return projects.find((p) => p.id === projectId) ?? null;
  }

  async createProject(name: string, binder?: BinderNode[]): Promise<ProjectData> {
    const dir = await this.uniquePath(this.root, safeName(name), "");
    await fs.mkdir(dir);
    await fs.mkdir(path.join(dir, META_DIR));
    const rootRef = this.toRef(dir);

    const project = createDefaultProject(randomUUID(), name, rootRef);
    project.binder = await materializeBinder(this, binder ?? project.binder, rootRef);
    await this.saveProject(project);
    return project;
  }

  async saveProject(project: ProjectData): Promise<void> {
    const dir = path.join(this.fromRef(project.driveRootId), META_DIR);
    await fs.mkdir(dir, { recursive: true });
    await writeAtomic(path.join(dir, PROJECT_FILE), JSON.stringify(project, null, 2));
  }

  // ── Binder items ──────────────────────────────────────────────────────

  async createDocument(parent: StorageRef, title: string): Promise<StorageRef> {
    const file = await this.uniquePath(this.fromRef(parent), safeName(title), ".md");
    await fs.writeFile(file, "", { flag: "wx" });
    return this.toRef(file);
  }

  async createFolder(parent: StorageRef, name: string): Promise<StorageRef> {
    const dir = await this.uniquePath(this.fromRef(parent), safeName(name), "");
    await fs.mkdir(dir);
    return this.toRef(dir);
  }

  async rename(ref: StorageRef, newName: string): Promise<StorageRef> {
    const from = this.fromRef(ref);
    const ext = path.extname(from) === ".md" ? ".md" : "";
    const to = await this.uniquePath(path.dirname(from), safeName(newName), ext);
    await fs.rename(from, to);
    return this.toRef(to);
  }

  /** Moves the item into its project's .cavafy/trash rather than deleting it. */
  async trash(ref: StorageRef): Promise<void> {
    const from = this.fromRef(ref);
    const projectDir = path.join(this.root, path.relative(this.root, from).split(path.sep)[0]);
    if (projectDir === from) throw new Error("Refusing to trash a whole project folder");
    const trashDir = path.join(projectDir, META_DIR, TRASH_DIR);
    await fs.mkdir(trashDir, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    await fs.rename(from, path.join(trashDir, `${stamp} ${path.basename(from)}`));
  }

  // ── Document content ──────────────────────────────────────────────────

  async readDocument(ref: StorageRef): Promise<DocumentContent> {
    const text = await fs.readFile(this.fromRef(ref), "utf8");
    return toContent(text);
  }

  /**
   * Writes the body as Markdown, keeping any frontmatter already in the file.
   * With `baseVersion`, refuses (ConflictError) if the file changed on disk,
   * e.g. it was edited in Obsidian since Cavafy loaded it.
   */
  async writeDocument(
    ref: StorageRef,
    html: string,
    opts: { baseVersion?: string } = {}
  ): Promise<{ version: string }> {
    const file = this.fromRef(ref);
    const current = await readIfExists(file);
    if (opts.baseVersion !== undefined && current !== null && versionOf(current) !== opts.baseVersion) {
      throw new ConflictError(toContent(current));
    }
    const frontmatter = current === null ? "" : splitFrontmatter(current).frontmatter;
    const next = frontmatter + htmlToMarkdown(html);
    await writeAtomic(file, next);
    return { version: versionOf(next) };
  }

  /** "Scene 1.md" → "Scene 1 (conflicted copy 2026-12-22 1015).md", same folder. */
  async writeConflictCopy(ref: StorageRef, html: string): Promise<string> {
    const file = this.fromRef(ref);
    const current = await readIfExists(file);
    const frontmatter = current === null ? "" : splitFrontmatter(current).frontmatter;
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}${pad(now.getMinutes())}`;
    const base = `${path.basename(file, ".md")} (conflicted copy ${stamp})`;
    const copy = await this.uniquePath(path.dirname(file), base, ".md");
    await fs.writeFile(copy, frontmatter + htmlToMarkdown(html), { flag: "wx" });
    return path.basename(copy);
  }

  // ── Snapshots ─────────────────────────────────────────────────────────

  // Stored as the editor's HTML, verbatim, so restoring is lossless. The file
  // name is short and fixed-length (the display name lives in project.json),
  // so deeply nested documents can't push it past file-name length limits.
  async createSnapshot(projectRoot: StorageRef, name: string, html: string): Promise<StorageRef> {
    const dir = path.join(this.fromRef(projectRoot), META_DIR, SNAPSHOT_DIR);
    await fs.mkdir(dir, { recursive: true });
    const hash = createHash("sha256").update(name).digest("hex").slice(0, 12);
    const file = await this.uniquePath(dir, `snapshot_${Date.now()}_${hash}`, ".html");
    await fs.writeFile(file, html, { flag: "wx" });
    return this.toRef(file);
  }

  async readSnapshot(ref: StorageRef): Promise<string> {
    return fs.readFile(this.fromRef(ref), "utf8");
  }

  // ── Refs and paths ────────────────────────────────────────────────────

  private toRef(absPath: string): StorageRef {
    const rel = path.relative(this.root, absPath).split(path.sep).join("/");
    return Buffer.from(rel, "utf8").toString("base64url");
  }

  /** Decodes a ref to an absolute path, refusing anything outside the vault. */
  private fromRef(ref: StorageRef): string {
    const rel = Buffer.from(ref, "base64url").toString("utf8");
    if (!rel || Buffer.from(rel, "utf8").toString("base64url") !== ref || rel.includes("\0")) {
      throw new Error("Invalid storage ref");
    }
    const abs = path.resolve(this.root, ...rel.split("/"));
    if (abs !== this.root && !abs.startsWith(this.root + path.sep)) {
      throw new Error("Storage ref points outside the vault");
    }
    return abs;
  }

  /** `dir/base.ext`, or `dir/base 2.ext`, `dir/base 3.ext`… if taken. */
  private async uniquePath(dir: string, base: string, ext: string): Promise<string> {
    for (let n = 1; ; n++) {
      const candidate = path.join(dir, `${n === 1 ? base : `${base} ${n}`}${ext}`);
      if (!existsSync(candidate)) return candidate;
    }
  }
}

/** A title made safe as a file name on macOS, Windows and Linux, and in Obsidian links. */
function safeName(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+/, "") // no hidden files, no leading spaces
    .replace(/[. ]+$/, "") // Windows disallows trailing dots/spaces
    .slice(0, 120);
  return cleaned || "Untitled";
}

/** A version token for a file's exact contents. */
function versionOf(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex").slice(0, 16);
}

function toContent(text: string): DocumentContent {
  return { html: markdownToHtml(splitFrontmatter(text).body), version: versionOf(text) };
}

async function readIfExists(file: string): Promise<string | null> {
  try {
    return await fs.readFile(file, "utf8");
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw e;
  }
}

/** Writes via a hidden temp file + rename, so a crash never leaves half a file. */
async function writeAtomic(file: string, content: string): Promise<void> {
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${randomUUID()}.tmp`);
  await fs.writeFile(tmp, content, "utf8");
  try {
    await fs.rename(tmp, file);
  } catch (e) {
    await fs.rm(tmp, { force: true });
    throw e;
  }
}
