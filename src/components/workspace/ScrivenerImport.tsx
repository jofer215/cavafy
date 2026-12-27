// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Upload } from "lucide-react";
import type { ImportPlan, PlanNode } from "@/lib/import/types";
import { parseScrivener } from "@/lib/import/scrivener/parse";
import { readScrivenerSelection } from "@/lib/import/scrivener/read";

/** Next.js truncates request bodies over 10 MB that pass through middleware. */
const MAX_BYTES = 9_000_000;

const countDocuments = (nodes: PlanNode[]): number =>
  nodes.reduce((n, node) => n + (node.type === "document" ? 1 : countDocuments(node.children ?? [])), 0);

export function ScrivenerImport() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const folderInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);

  const choose = async (input: HTMLInputElement) => {
    const selected = Array.from(input.files ?? []);
    input.value = "";
    if (!selected.length) return;
    setError("");
    setPlan(null);
    try {
      setPlan(parseScrivener(await readScrivenerSelection(selected)));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that project.");
    }
  };

  const run = async () => {
    if (!plan || busy) return;
    const body = JSON.stringify(plan);
    if (new Blob([body]).size > MAX_BYTES) {
      setError("This project is too large to import in one go.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/projects/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Import failed.");
      router.push(`/${data.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed.");
      setBusy(false);
    }
  };

  const button = "px-3 py-1.5 rounded-lg text-sm border hover:bg-[var(--bg-panel)] disabled:opacity-50";
  const buttonStyle = { borderColor: "var(--border)", color: "var(--text)" };

  return (
    <div className="mb-6">
      <button onClick={() => setOpen((v) => !v)} className={`${button} flex items-center gap-2`} style={buttonStyle}>
        <Upload size={14} /> Import from Scrivener
      </button>

      {open && (
        <div className="mt-3 p-5 rounded-xl border flex flex-col gap-3 text-sm"
          style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border)", color: "var(--text-muted)" }}>
          <p>Close the project in Scrivener, then choose its .scriv folder or a zip of it. On a Mac, right-click the project and choose Compress to make the zip. Your original is not changed.</p>
          <div className="flex gap-2">
            <button className={button} style={buttonStyle} disabled={busy} onClick={() => folderInput.current?.click()}>Choose folder</button>
            <button className={button} style={buttonStyle} disabled={busy} onClick={() => zipInput.current?.click()}>Choose zip</button>
          </div>
          <input ref={folderInput} type="file" hidden onChange={(e) => choose(e.target)}
            {...({ webkitdirectory: "" } as object)} />
          <input ref={zipInput} type="file" accept=".zip" hidden data-testid="scriv-zip" onChange={(e) => choose(e.target)} />

          {error && <p role="alert" style={{ color: "#dc2626" }}>{error}</p>}

          {plan && (
            <>
              <p style={{ color: "var(--text)" }}>
                <strong>{plan.name}</strong>: {countDocuments(plan.binder)} documents, {plan.pieces.length} pieces
              </p>
              {plan.warnings.map((w) => <p key={w}>{w}</p>)}
              <button onClick={run} disabled={busy}
                className="self-start flex items-center gap-2 px-4 py-2 rounded-lg font-medium disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}>
                {busy && <Loader2 size={14} className="animate-spin" />}
                {busy ? "Importing…" : "Import as new project"}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
