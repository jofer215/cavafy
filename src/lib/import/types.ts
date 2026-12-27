// Cavafy — free novel writing software
// Copyright (C) 2024  Joshua Ferris
// SPDX-License-Identifier: GPL-3.0-or-later

/** A project read from another app, before anything is created in storage. */
export interface ImportPlan {
  name: string;
  binder: PlanNode[];
  pieces: PlanPiece[];
  /** Things that could not be imported, in words the writer can act on. */
  warnings: string[];
}

export interface PlanNode {
  title: string;
  type: "folder" | "document";
  /** false = excluded from manuscript builds. */
  active?: boolean;
  html?: string;
  synopsis?: string;
  notes?: string;
  label?: string;
  status?: string;
  keywords?: string[];
  children?: PlanNode[];
}

export interface PlanPiece {
  name: string;
  pieceType: "character" | "place";
  description: string;
  tags: string[];
}
