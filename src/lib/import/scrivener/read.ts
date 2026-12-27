// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Browser side: reads a chosen .scriv folder or a zip of one.
import { unzipSync, strFromU8 } from "fflate";
import { isNeededFile, type ScrivenerFiles } from "./parse";

export async function readScrivenerSelection(selected: File[]): Promise<ScrivenerFiles> {
  const files: ScrivenerFiles = new Map();
  if (selected.length === 1 && /\.zip$/i.test(selected[0].name)) {
    const zip = unzipSync(new Uint8Array(await selected[0].arrayBuffer()), {
      filter: (f) => isNeededFile(f.name),
    });
    for (const [path, bytes] of Object.entries(zip)) files.set(path, strFromU8(bytes));
    return files;
  }
  for (const file of selected) {
    const path = file.webkitRelativePath || file.name;
    if (isNeededFile(path)) files.set(path, await file.text());
  }
  return files;
}
