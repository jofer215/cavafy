// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Converts between the editor's HTML (TipTap StarterKit + Highlight) and
// Obsidian-flavoured Markdown, and keeps a file's YAML frontmatter intact.
//
//   <strong> **x**     <em> *x*     <s> ~~x~~     <mark> ==x==
//   <u> stays as inline HTML (Markdown has no underline; Obsidian renders it)
//   <hr> is written as *** so a leading rule is never mistaken for frontmatter
import TurndownService from "turndown";
import { Marked, type TokenizerAndRendererExtension } from "marked";

const turndown = new TurndownService({
  headingStyle: "atx",
  codeBlockStyle: "fenced",
  bulletListMarker: "-",
  emDelimiter: "*",
  strongDelimiter: "**",
  hr: "***",
});
turndown.keep(["u"]);
turndown.addRule("strikethrough", {
  filter: (node) => ["S", "DEL", "STRIKE"].includes(node.nodeName),
  replacement: (content) => `~~${content}~~`,
});
// TipTap wraps every list item in <p>, which turndown renders as a loose list
// ("-   one", blank lines between items). Write tight lists instead.
turndown.addRule("tightListItem", {
  filter: "li",
  replacement: (content, node, options) => {
    const parent = node.parentNode as HTMLElement | null;
    let prefix = `${options.bulletListMarker} `;
    if (parent?.nodeName === "OL") {
      const start = Number(parent.getAttribute("start") ?? 1);
      prefix = `${start + Array.prototype.indexOf.call(parent.children, node)}. `;
    }
    const indent = " ".repeat(prefix.length);
    const body = content
      .replace(/^\n+/, "")
      .replace(/\n+$/, "")
      .replace(/\n{2,}/g, "\n")
      .replace(/\n/g, `\n${indent}`);
    return `${prefix}${body}${node.nextSibling ? "\n" : ""}`;
  },
});
turndown.addRule("highlight", {
  filter: ["mark"],
  replacement: (content) => `==${content}==`,
});

const highlight: TokenizerAndRendererExtension = {
  name: "highlight",
  level: "inline",
  start(src) {
    const i = src.indexOf("==");
    return i < 0 ? undefined : i;
  },
  tokenizer(src) {
    const m = /^==(?=\S)([\s\S]*?\S)==/.exec(src);
    if (!m) return undefined;
    return { type: "highlight", raw: m[0], text: m[1], tokens: this.lexer.inlineTokens(m[1]) };
  },
  renderer(token) {
    return `<mark>${this.parser.parseInline(token.tokens ?? [])}</mark>`;
  },
};

const marked = new Marked({ gfm: true, breaks: false, async: false });
marked.use({ extensions: [highlight] });

export function htmlToMarkdown(html: string): string {
  const md = turndown.turndown(html).trim();
  return md ? md + "\n" : "";
}

export function markdownToHtml(md: string): string {
  return marked.parse(md) as string;
}

const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/;

/** Splits a file into its frontmatter block (verbatim, possibly "") and body. */
export function splitFrontmatter(text: string): { frontmatter: string; body: string } {
  const m = FRONTMATTER.exec(text);
  if (!m) return { frontmatter: "", body: text };
  const frontmatter = m[0].endsWith("\n") ? m[0] : m[0] + "\n";
  return { frontmatter, body: text.slice(m[0].length) };
}
