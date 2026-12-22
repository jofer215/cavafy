// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
//
// Which storage mode this server runs in. Kept free of Node-only imports so
// middleware can use it.
//
//   CAVAFY_MODE=local  CAVAFY_VAULT=/path/to/folder
//     → projects are folders of Markdown files on this machine, no sign-in.
//   (unset)
//     → hosted mode: Google sign-in, projects in the user's Google Drive.

export function isLocalMode(): boolean {
  return process.env.CAVAFY_MODE === "local";
}

/** Raw CAVAFY_VAULT value; VaultBackend resolves and validates it. */
export function vaultSetting(): string {
  const v = process.env.CAVAFY_VAULT?.trim();
  if (!v) {
    throw new Error(
      "CAVAFY_MODE=local needs CAVAFY_VAULT set to the folder that holds your projects " +
      "(for example a folder inside your Obsidian vault)."
    );
  }
  return v;
}
