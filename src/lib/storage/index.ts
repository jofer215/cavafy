// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { GoogleDriveBackend } from "./google-drive";
import { isLocalMode, vaultSetting } from "./mode";
import { VaultBackend } from "./vault";
import type { StorageBackend } from "./types";

export type { DocumentContent, StorageBackend, StorageRef } from "./types";
export { ConflictError } from "./types";
export { GoogleDriveBackend } from "./google-drive";
export { isLocalMode } from "./mode";

let vault: VaultBackend | undefined;

/**
 * The storage backend for the current request, or null if the user is not
 * signed in. This is the single place that decides where projects live.
 *
 * Local mode has no sign-in: whoever can reach this server can read and write
 * the vault, so it must only listen on 127.0.0.1 (see `npm run dev:local`).
 */
export async function getBackend(): Promise<StorageBackend | null> {
  if (isLocalMode()) {
    vault ??= new VaultBackend(vaultSetting());
    return vault;
  }
  const session = await auth();
  if (!session?.accessToken) return null;
  return new GoogleDriveBackend(session.accessToken);
}

/** Response for API routes when getBackend() returns null. */
export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}
