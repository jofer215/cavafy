// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Folder classification and the handling of iOS stubs and Scrivener 1 projects
// are adapted from StoryLine's services/ScrivenerImporter.ts
// (https://github.com/PixeroJan/obsidian-storyline), Copyright (c) 2026 PixeroJan,
// MIT License. See THIRD_PARTY_NOTICES.md.
import type { ImportPlan, PlanNode, PlanPiece } from "../types";
import { convertRtf } from "./rtf";
import { child, children, parseXml, textOf, type XmlElement } from "./xml";

/** The text files of a .scriv folder, keyed by path ("/"-separated). */
export type ScrivenerFiles = Map<string, string>;

/** Which paths parseScrivener needs; anything else need not be read. */
export const isNeededFile = (path: string) => /\.(scrivx|mob|rtf|txt)$/i.test(path);

const CHARACTER_FOLDERS = new Set(["characters", "character sketches"]);
const PLACE_FOLDERS = new Set(["places", "locations", "settings"]);

export function parseScrivener(files: ScrivenerFiles): ImportPlan {
  // The project folder is wherever the .scrivx is (a zip may wrap it).
  const scrivxPath = [...files.keys()]
    .filter((p) => /\.scrivx$/i.test(p) && !/(^|\/)(__MACOSX\/|\._)/.test(p))
    .sort((a, b) => a.length - b.length)[0];
  if (!scrivxPath) {
    if ([...files.keys()].some((p) => p.endsWith("binder.scrivproj"))) {
      throw new Error("This is a Scrivener 1 project. Open it in Scrivener 3, let it convert, then import it.");
    }
    throw new Error("No .scrivx file found. Choose the .scriv folder itself, or a zip of it.");
  }
  const base = scrivxPath.slice(0, scrivxPath.lastIndexOf("/") + 1);
  const read = (path: string) => files.get(base + path);

  let xml = files.get(scrivxPath)!;
  if (xml.includes('MobileStub="Yes"') || !/<Binder[\s>]/.test(xml)) {
    const mobile = read("Mobile/binder.mob");
    if (!mobile) throw new Error("This project has no binder data. Open it in desktop Scrivener to sync it, then try again.");
    xml = mobile;
  }
  const project = child(parseXml(xml), "ScrivenerProject");
  const binderEl = child(project, "Binder");
  if (!binderEl) throw new Error("Could not read the binder in this project.");

  const names = (settings: string, list: string, item: string) =>
    new Map(children(child(child(project, settings), list), item)
      .filter((e) => e.attrs.ID !== "-1")
      .map((e) => [e.attrs.ID, e.text.trim()]));
  const labels = names("LabelSettings", "Labels", "Label");
  const statuses = names("StatusSettings", "StatusItems", "Status");

  const keywordNames = new Map<string, string>();
  const walkKeywords = (el: XmlElement | undefined) => {
    for (const k of children(el, "Keyword")) {
      keywordNames.set(k.attrs.ID, textOf(k, "Title"));
      walkKeywords(child(k, "Children"));
    }
  };
  walkKeywords(child(project, "Keywords"));

  const fieldNames = new Map(
    children(child(project, "CustomMetaDataSettings"), "MetaDataField")
      .map((f) => [f.attrs.ID ?? textOf(f, "ID"), textOf(f, "Title") || textOf(f, "Name")]));

  const plan: ImportPlan = {
    name: base.replace(/\/$/, "").split("/").pop()?.replace(/\.scriv$/i, "")
      || scrivxPath.split("/").pop()!.replace(/\.scrivx$/i, ""),
    binder: [],
    pieces: [],
    warnings: [],
  };
  const templateFolder = textOf(project, "TemplateFolderUUID");

  /** Everything Cavafy keeps about one binder item. */
  const readItem = (el: XmlElement) => {
    const id = el.attrs.UUID ?? el.attrs.ID ?? "";
    const meta = child(el, "MetaData");
    const title = textOf(el, "Title") || "Untitled";
    // Scrivener 3 keeps Files/Data/<id>/content.rtf; Scrivener 2 Files/Docs/<id>.rtf.
    const file = (v3: string, v2: string) =>
      /[\\/]|\.\./.test(id) ? undefined : read(`Files/Data/${id}/${v3}`) ?? read(`Files/Docs/${id}${v2}`);

    const content = file("content.rtf", ".rtf");
    const body = content ? convertRtf(content) : undefined;
    const notesRtf = file("notes.rtf", "_notes.rtf");
    const custom = children(child(meta, "CustomMetaData"), "MetaDataItem")
      .map((m) => ({ label: fieldNames.get(textOf(m, "FieldID")) ?? textOf(m, "FieldID"), value: textOf(m, "Value") }))
      .filter((m) => m.value)
      .map((m) => `${m.label}: ${m.value}`);
    const notes = [
      notesRtf ? convertRtf(notesRtf).text : "",
      custom.join("\n"),
      ...(body?.annotations ?? []).map((a) => `Comment: ${a}`),
    ].filter(Boolean).join("\n\n");

    return {
      title,
      body,
      notes: notes || undefined,
      synopsis: file("synopsis.txt", "_synopsis.txt")?.replace(/^\uFEFF/, "").trim() || undefined,
      label: labels.get(textOf(meta, "LabelID")),
      status: statuses.get(textOf(meta, "StatusID")),
      keywords: children(child(el, "Keywords"), "KeywordID")
        .map((k) => keywordNames.get(k.text.trim()))
        .filter((k): k is string => !!k),
      active: textOf(meta, "IncludeInCompile") !== "No",
    };
  };

  const kids = (el: XmlElement) => children(child(el, "Children"), "BinderItem");
  const isFolder = (el: XmlElement) => /Folder$/.test(el.attrs.Type ?? "") || kids(el).length > 0;
  const isUnsupported = (el: XmlElement) => /^(PDF|Image|WebArchive|Other)$/.test(el.attrs.Type ?? "");
  const skipped: string[] = [];

  const toPieces = (el: XmlElement, pieceType: PlanPiece["pieceType"]) => {
    if (isUnsupported(el)) { skipped.push(textOf(el, "Title") || "Untitled"); return; }
    const item = readItem(el);
    const description = [item.synopsis, item.body?.text, item.notes].filter(Boolean).join("\n\n");
    if (!isFolder(el) || description) {
      plan.pieces.push({ name: item.title, pieceType, description, tags: item.keywords });
    }
    for (const c of kids(el)) toPieces(c, pieceType);
  };

  const toNode = (el: XmlElement): PlanNode | null => {
    if (el.attrs.Type === "TrashFolder") return null;
    if (templateFolder && el.attrs.UUID === templateFolder) return null;
    if (isUnsupported(el)) { skipped.push(textOf(el, "Title") || "Untitled"); return null; }

    const title = (textOf(el, "Title") || "Untitled").toLowerCase();
    const pieceType = CHARACTER_FOLDERS.has(title) ? "character" : PLACE_FOLDERS.has(title) ? "place" : null;
    if (pieceType && isFolder(el)) {
      for (const c of kids(el)) toPieces(c, pieceType);
      return null;
    }

    const item = readItem(el);
    const document: PlanNode = {
      title: item.title,
      type: "document",
      active: item.active,
      html: item.body?.html,
      synopsis: item.synopsis,
      notes: item.notes,
      label: item.label,
      status: item.status,
      keywords: item.keywords,
    };
    if (!isFolder(el)) return document;

    const nodes = kids(el).map(toNode).filter((n): n is PlanNode => !!n);
    // A Scrivener folder can have its own text; keep it as the first document.
    if (document.html || document.synopsis || document.notes) nodes.unshift(document);
    return { title: item.title, type: "folder", active: item.active, children: nodes };
  };

  plan.binder = children(binderEl, "BinderItem").map(toNode).filter((n): n is PlanNode => !!n);

  if (skipped.length) {
    plan.warnings.push(`Not imported (only text is supported): ${skipped.join(", ")}`);
  }
  return plan;
}
