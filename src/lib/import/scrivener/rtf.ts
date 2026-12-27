// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Portions adapted from StoryLine's services/ScrivenerImporter.ts
// (https://github.com/PixeroJan/obsidian-storyline), Copyright (c) 2026 PixeroJan,
// MIT License. See THIRD_PARTY_NOTICES.md.
//
// Changes from the original: formatting follows RTF groups, output is HTML,
// underline and strikethrough are kept, and the visible text of fields (links,
// comment anchors) is kept rather than skipped.

/** Windows-1252 bytes 0x80–0x9F, which differ from Latin-1. */
const CP1252: Record<number, number> = {
  0x80: 0x20ac, 0x82: 0x201a, 0x83: 0x0192, 0x84: 0x201e, 0x85: 0x2026, 0x86: 0x2020,
  0x87: 0x2021, 0x88: 0x02c6, 0x89: 0x2030, 0x8a: 0x0160, 0x8b: 0x2039, 0x8c: 0x0152,
  0x8e: 0x017d, 0x91: 0x2018, 0x92: 0x2019, 0x93: 0x201c, 0x94: 0x201d, 0x95: 0x2022,
  0x96: 0x2013, 0x97: 0x2014, 0x98: 0x02dc, 0x99: 0x2122, 0x9a: 0x0161, 0x9b: 0x203a,
  0x9c: 0x0153, 0x9e: 0x017e, 0x9f: 0x0178,
};

/** Groups whose contents are not document text. */
const SKIPPED = new Set([
  "fonttbl", "colortbl", "stylesheet", "info", "pict", "object", "header", "footer",
  "fldinst", "datafield", "themedata", "colorschememapping", "latentstyles", "datastore",
  "xmlnstbl", "listtable", "listoverridetable", "pgdsctbl", "rsidtbl",
]);

const SYMBOLS: Record<string, string> = {
  lquote: "\u2018", rquote: "\u2019", ldblquote: "\u201c", rdblquote: "\u201d",
  emdash: "\u2014", endash: "\u2013", bullet: "\u2022", tab: "\t", cell: "\t",
};

interface State {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  skip: boolean;
  /** Number of fallback characters that follow each \uN. */
  uc: number;
}

interface Run extends Pick<State, "bold" | "italic" | "underline" | "strike"> {
  text: string;
}

export interface RtfResult {
  html: string;
  text: string;
  /** Scrivener inline comments and footnotes, removed from the prose. */
  annotations: string[];
}

export function convertRtf(rtf: string): RtfResult {
  const paragraphs: Run[][] = [[]];
  const stack: State[] = [];
  let state: State = { bold: false, italic: false, underline: false, strike: false, skip: false, uc: 1 };
  let fallback = 0; // characters still to drop after a \uN
  let i = 0;

  const emit = (text: string) => {
    if (fallback > 0) { fallback--; return; }
    if (state.skip) return;
    const runs = paragraphs[paragraphs.length - 1];
    const last = runs[runs.length - 1];
    const { bold, italic, underline, strike } = state;
    if (last && last.bold === bold && last.italic === italic && last.underline === underline && last.strike === strike) {
      last.text += text;
    } else {
      runs.push({ text, bold, italic, underline, strike });
    }
  };
  const breakParagraph = () => { if (!state.skip) paragraphs.push([]); };

  while (i < rtf.length) {
    const ch = rtf[i];
    if (ch === "{") { stack.push({ ...state }); fallback = 0; i++; continue; }
    if (ch === "}") { state = stack.pop() ?? state; fallback = 0; i++; continue; }
    if (ch === "\r" || ch === "\n") { i++; continue; }
    if (ch !== "\\") { emit(ch); i++; continue; }

    const next = rtf[i + 1] ?? "";
    if (next === "\\" || next === "{" || next === "}") { emit(next); i += 2; continue; }
    if (next === "~") { emit("\u00a0"); i += 2; continue; }
    if (next === "_") { emit("\u2011"); i += 2; continue; }
    if (next === "-") { i += 2; continue; }
    if (next === "*") { state.skip = true; i += 2; continue; }
    if (next === "\r" || next === "\n") { breakParagraph(); i += 2; continue; }
    if (next === "'") {
      const code = parseInt(rtf.slice(i + 2, i + 4), 16);
      if (!Number.isNaN(code)) emit(String.fromCharCode(CP1252[code] ?? code));
      i += 4;
      continue;
    }

    const m = /^\\([a-zA-Z]+)(-?\d+)? ?/.exec(rtf.slice(i, i + 64));
    if (!m) { i += 2; continue; }
    i += m[0].length;
    const [, word, param] = m;
    const on = param !== "0";

    if (SKIPPED.has(word)) state.skip = true;
    else if (word === "par" || word === "row") breakParagraph();
    else if (word === "line") emit("\n");
    else if (word === "b") state.bold = on;
    else if (word === "i") state.italic = on;
    else if (word === "ul") state.underline = on;
    else if (word === "ulnone") state.underline = false;
    else if (word === "strike") state.strike = on;
    else if (word === "plain") state.bold = state.italic = state.underline = state.strike = false;
    else if (word === "uc") state.uc = Number(param ?? 1);
    else if (word === "u" && param !== undefined) {
      const code = Number(param);
      fallback = 0;
      emit(String.fromCharCode(code < 0 ? code + 65536 : code));
      fallback = state.uc;
    } else if (word in SYMBOLS) emit(SYMBOLS[word]);
  }

  return render(paragraphs);
}

/** Scrivener's own markers, which it writes into the text of the RTF. */
const STYLE_MARKER = /<!?\$Scr_[A-Za-z]+::\d+>/g;
const ANNOTATION = /\{\\Scrv_(annot|fn)=[\s\S]*?\\text=([\s\S]*?)\\end_Scrv_\1\}/g;

function render(paragraphs: Run[][]): RtfResult {
  const annotations: string[] = [];
  const html: string[] = [];
  const text: string[] = [];

  for (const runs of paragraphs) {
    // Markers can span formatting runs, so find them in the joined text and
    // cut the same character ranges out of each run.
    const joined = runs.map((r) => r.text).join("");
    const cuts: [number, number][] = [];
    for (const m of joined.matchAll(ANNOTATION)) {
      cuts.push([m.index, m.index + m[0].length]);
      annotations.push(m[2].trim());
    }
    for (const m of joined.matchAll(STYLE_MARKER)) cuts.push([m.index, m.index + m[0].length]);

    let offset = 0;
    const kept = runs.map((r) => {
      const start = offset;
      offset += r.text.length;
      let out = "";
      for (let k = 0; k < r.text.length; k++) {
        const at = start + k;
        if (!cuts.some(([a, b]) => at >= a && at < b)) out += r.text[k];
      }
      return { ...r, text: out };
    }).filter((r) => r.text);

    const plain = kept.map((r) => r.text).join("").trim();
    if (!plain) continue;
    // Leading tabs are manual indents; in Markdown they would become code blocks.
    kept[0].text = kept[0].text.trimStart();
    kept[kept.length - 1].text = kept[kept.length - 1].text.trimEnd();
    text.push(plain);
    html.push(`<p>${kept.map(renderRun).join("")}</p>`);
  }

  return { html: html.join(""), text: text.join("\n\n"), annotations };
}

function renderRun(run: Run): string {
  // Spaces stay outside the tags, or Markdown would not see the emphasis.
  const [, lead, body, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(run.text)!;
  if (!body) return escapeHtml(run.text);
  let out = escapeHtml(body).replace(/\n/g, "<br>");
  if (run.strike) out = `<s>${out}</s>`;
  if (run.underline) out = `<u>${out}</u>`;
  if (run.italic) out = `<em>${out}</em>`;
  if (run.bold) out = `<strong>${out}</strong>`;
  return lead + out + trail;
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
