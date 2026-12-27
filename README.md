# Cavafy

An open-source novel writing application for serious writers.

Your work stays yours, in one of two places:

- **On your own computer** as plain Markdown files, in a folder you can also open in [Obsidian](https://obsidian.md) or any text editor. No account needed.
- **In your Google Drive** as native Google Docs. Write from anywhere: Mac, iPad, Linux, or any browser.

---

## Features

- **Two ways to store your work** — local Markdown files (Obsidian-compatible, no account) or your own Google Drive (sign in with Google)
- **Obsidian-friendly** — scenes are `.md` files with frontmatter kept intact; edit the same scene in Obsidian and Cavafy without losing either side's changes
- **Scrivener import** — create a new project from a `.scriv` folder or zip (see [Importing from Scrivener](#importing-from-scrivener))
- **Binder** — collapsible tree (folders, chapters, scenes) with rename, delete, active/inactive toggle, archive folder, and label color-coding
- **TipTap editor** — prose editor with auto-save every 1.5s; in Google Drive mode documents are native Google Docs editable from any browser
- **Focus mode** — press Esc in the editor; the surrounding controls fade while you're idle and return when you move the mouse
- **Union view** — select a folder to read all its scenes as one continuous scroll
- **Inspector** — per-document status, label, synopsis, notes, tags, references, and snapshots
- **Tags & References** — `@pov`, `@char`, `@location`, `@plot` etc. per scene; References panel shows every scene a tag value appears in
- **Pieces** — world-building records for characters, places, and objects; board view, detailed list, relations, and "Appears In" linking to scenes that tag the name or mention it in their synopsis
- **Plot Grid** — matrix of plot lines × scenes with per-cell notes
- **Corkboard** — index card view per folder; drag to reorder scenes
- **Outliner** — spreadsheet table: Title, Status, Label, Words, Synopsis, POV, Characters, Location
- **Collections** — named saved groups of scenes, open together in Union view
- **Snapshots** — named point-in-time copies of any document, restorable from Inspector
- **Word count goals** — daily target with an 18-week streak calendar
- **Offline support** — app shell cached by service worker; recently opened documents readable and writable offline with auto-sync on reconnect
- **PWA** — installable on macOS, iPadOS, Linux; works in any browser without install
- **Google Workspace Marketplace** — installable from the Workspace app launcher

**Note on `Characters` and `Places` folders:** the first time Cavafy opens a project, documents directly inside folders with these names are turned into Pieces and removed from the binder. Their titles, text, synopses and notes are carried over as plain text, and the original files stay where they were. If any of those documents can't be read, nothing is moved until a later visit.

## Roadmap

### Phase 2 — Organization & Views ✅ Complete
- Corkboard, Outliner, Plot Grid
- Label color-coding in binder
- Union view (continuous multi-document scroll)
- Snapshots, Collections, Daily word count goals
- Pieces — world-building records (characters, places, objects, and custom types)
- Offline support — service worker + IndexedDB read cache + write queue
- Google Workspace Marketplace listing

### Phase 3 — Writing Experience ← Current
- [x] Focus mode — controls fade while idle, return on mouse move
- [ ] Document merge — right-click folder → merge children into one doc
- [ ] Split screen — two editor panels side by side
- [ ] Dialogue Focus — fade non-speech text to gray
- [ ] Bookmarks and annotations

### Phase 4 — Power Features
- [ ] Compile & Export → PDF, DOCX, ePub
- [ ] Templates root folder
- [ ] Writing statistics — session tracking and history beyond the current streak calendar
- [ ] To-Do List — tasks scoped to chapter, manuscript, or project
- [ ] Research Board — collect reference material, links, and images per project
- [ ] Planning Board — outlining and story structure tools
- [ ] Manuscript Board — kanban-style scene and chapter status tracker
- [x] Local storage — projects as Markdown files on your computer, Obsidian-compatible (experimental)
- [ ] Local mode: live updates when files change in Obsidian
- [ ] Local mode: survive renaming/moving scenes outside Cavafy; pick up new files
- [ ] Local mode: one-command launcher (`npx cavafy ~/Vault`) and a desktop app
- [ ] Self-hosted storage options

---

## Getting Started

Cavafy runs in one of two modes. Pick one:

| | **Option A: Local (Obsidian)** | **Option B: Google Drive** |
|---|---|---|
| Where your work lives | Markdown files in a folder on this computer | Google Docs in your Google Drive |
| Account needed | None | Google account + a free Google Cloud project |
| Setup | About 2 minutes | About 15 minutes |
| Use from | This computer's browser | Any device, or deploy for others |
| Status | Experimental | Stable |

Both need **Node.js 20.9+** (required by Next.js 16) and npm, and start the same way:

```bash
git clone https://github.com/jofer215/cavafy.git
cd cavafy
npm install
```

---

### Option A: Local mode with Obsidian

#### 1. Choose a folder for your projects

Any folder works. To use Obsidian, pick one inside your vault, for example `~/Documents/MyVault/Novels`. Create it if it doesn't exist yet.

#### 2. Start Cavafy

```bash
CAVAFY_VAULT=~/Documents/MyVault/Novels npm run dev:local
```

Open [http://localhost:3000](http://localhost:3000) and create a project. No sign-in, no `.env.local` and no Google setup are needed.

To skip typing the path each time, add `CAVAFY_VAULT=/full/path/to/folder` to `.env.local` and just run `npm run dev:local`. Use `dev:local`, not `dev`, so the server only listens on this computer.

If startup fails with a certificate error, see [macOS TLS fix](#macos-tls-fix-if-needed): Cavafy still downloads its fonts from Google Fonts when it starts.

#### 3. Open it in Obsidian (optional)

Open your vault in Obsidian as usual. Each Cavafy project is a folder, and each scene is a `.md` file:

```
Novels/
  My Novel/
    Manuscript/
      Chapter 1/
        Scene 1.md
    Characters/
    Research/
```

- **Safe to do in Obsidian:** edit scene text, add properties (frontmatter), and add your own notes anywhere. Cavafy keeps the frontmatter when it saves.
- **Editing the same scene in both apps:** Cavafy picks up Obsidian's edits when you switch back to its window. If you'd typed in Cavafy meanwhile, it pauses autosave and asks whether to use the file's version or keep yours. Whichever you choose, the other text is never thrown away: it is saved as `Scene 1 (conflicted copy …).md` next to the scene.
- **Don't rename or move scenes in Obsidian yet.** Cavafy's binder loses track of a moved file. Reorder and rename in Cavafy instead (renaming there changes the title shown, not the file name).
- **Deleting in Cavafy's binder keeps the file.** It only removes the item from the binder; delete the file yourself if you want it gone.
- **Leave the hidden `.cavafy/` folder alone.** It holds the binder order, metadata and snapshots. Obsidian hides it by default.

Formatting maps to Obsidian Markdown: `**bold**`, `*italic*`, `~~strike~~` and `==highlight==`. Underline is kept as `<u>…</u>`.

> **Security:** local mode has no sign-in. `npm run dev:local` listens on `127.0.0.1` only, and the server rejects requests not addressed to `localhost`. Don't expose it to a network.

---

### Option B: Google Drive mode

#### 1. Google Cloud setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create a new project (e.g. `cavafy-dev`)
2. Navigate to **APIs & Services → Library** and enable **Google Drive API**
3. Navigate to **APIs & Services → OAuth consent screen**
   - Choose **External**
   - Fill in app name, support email, developer email
   - Add scope: `https://www.googleapis.com/auth/drive.file`
   - Under **Test users**, add your own Google email (required while the app is in Testing mode; not needed once the OAuth app is published to Production)
4. Navigate to **APIs & Services → Credentials → Create Credentials → OAuth 2.0 Client ID**
   - Application type: **Web application**
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URIs: `http://localhost:3000/api/auth/callback/google`
5. Copy the **Client ID** and **Client Secret**

#### 2. Environment variables

Create `.env.local` in the project root:

```bash
cp .env.example .env.local
```

Fill in the values:

```env
# From Google Cloud Console → Credentials
GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-your-secret

# Generate with: openssl rand -base64 32
AUTH_SECRET=your-random-secret

# Local dev URL
NEXTAUTH_URL=http://localhost:3000
```

#### 3. Run

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), sign in with Google, and create your first project.

#### 4. Deploy to Vercel (optional)

```bash
npx vercel
```

In the Vercel dashboard, add the same environment variables from `.env.local`, then:

1. In Google Cloud Console → Credentials → your OAuth client, add your Vercel URL to:
   - **Authorized JavaScript origins**: `https://your-app.vercel.app`
   - **Authorized redirect URIs**: `https://your-app.vercel.app/api/auth/callback/google`
2. Set `NEXTAUTH_URL=https://your-app.vercel.app` in the Vercel environment variables

---

### macOS TLS fix (if needed)

On macOS, Node.js may fail to verify SSL certificates if you have a VPN, iCloud Private Relay, or certain network extensions active. The `npm run dev` and `npm run dev:local` scripts already set `NODE_EXTRA_CA_CERTS` automatically, but you need to generate the cert bundle once:

```bash
security export -t certs -f pemseq \
  -k /System/Library/Keychains/SystemRootCertificates.keychain \
  > ~/.cavafy-ca-bundle.pem
```

You only need to do this once (or after a macOS update if the issue recurs). If `npm install` itself fails with a certificate error, run it as `NODE_EXTRA_CA_CERTS=~/.cavafy-ca-bundle.pem npm install`.

**Linux/Windows:** Not needed — Node.js uses the system cert store by default on those platforms. Remove the `NODE_EXTRA_CA_CERTS=...` prefix from the `dev` and `dev:local` scripts in `package.json` if it causes problems.

---

## Importing from Scrivener

On the Projects page, choose **Import from Scrivener**, then pick the `.scriv` folder or a zip of it (on a Mac: right-click the project, **Compress**). Close the project in Scrivener first. Cavafy creates a new project and leaves your original alone.

- **Comes across:** the binder, text (bold, italic, underline, strikethrough), synopses, document notes, custom metadata (added to notes), labels, statuses and keywords. Folders named Characters or Places (also Character Sketches, Locations, Settings) become Pieces.
- **Left out:** images, PDFs and web pages (you are told which), Trash, template sheets, snapshots, collections and other formatting.
- **Not yet verified:** this is new and has only been tested with a small made-up project. Try a copy of yours and check comments and footnotes in particular.
- **Size:** the text to import must be under about 9 MB. Hosted deployments may have lower limits or time out.

Scrivener 1 projects must first be opened and converted in Scrivener 3.

---

## Project structure

```
src/
  app/                        # Next.js App Router pages and API routes
    [projectId]/              # Main workspace (editor, corkboard, outliner, plot-grid, pieces, collections)
    api/projects/             # REST API (projects, import, document read/write, snapshots)
    login/                    # Sign-in page
    privacy/ terms/           # Required for Workspace Marketplace listing
    drive-open/               # Google Drive "Open With" handler
  components/
    binder/                   # Binder tree
    editor/                   # TipTap editor, Union view
    inspector/                # Inspector panel (documents + pieces)
    pieces/                   # Pieces board, detailed/simple views, type management
    collections/              # Collections list + Union view
    corkboard/                # Index card grid
    outliner/                 # Spreadsheet table view
    plot-grid/                # Plot × scene matrix
    workspace/                # Top nav, view routing, word count widget, offline banner
  lib/
    cache/db.ts               # IndexedDB wrapper (documents, projects, pending writes, elements)
    storage/                  # Where projects live: StorageBackend interface + backends
      google-drive.ts         #   Google Drive (hosted mode)
      vault.ts                #   Local folder of Markdown files (local mode)
      markdown.ts             #   Editor HTML <-> Markdown conversion
    import/                   # Importing from other apps (Scrivener)
    pieces/migration.ts       # One-time migration: Characters/Places folders → Pieces
    project/schema.ts         # TypeScript types for all project data
  store/project.ts            # Zustand store
  auth.ts                     # NextAuth v5 config
  middleware.ts               # Auth redirect guard (localhost guard in local mode)
```

## Data model (Google Drive layout)

In Google Drive mode, projects are stored in your own Google Drive. Cavafy has no database of its own.

```
My Drive/
  Cavafy/
    [Your Project Name]/
      .cavafy-project.json    <- binder tree, metadata, labels, statuses, plot grid
      Manuscript/             <- mirrors binder folder structure
        Chapter 1/
          Scene 1             <- native Google Doc (editable in Google Docs)
          Scene 2
      Characters/
      Research/
```

## Data model (local vault layout)

```
$CAVAFY_VAULT/
  [Your Project Name]/
    .cavafy/                  <- hidden from Obsidian
      project.json            <- binder tree, metadata, labels, statuses, plot grid
      snapshots/              <- snapshot copies (HTML)
    Manuscript/
      Chapter 1/
        Scene 1.md            <- Markdown; any YAML frontmatter you add is kept
    Characters/
    Research/
```

---

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS v4 |
| Auth | NextAuth.js v5 (Auth.js) |
| Storage | Google Drive API v3 |
| Editor | TipTap (ProseMirror) |
| State | Zustand |
| PWA | Web App Manifest |

---

## Contributing

PRs welcome. Open an issue first for anything substantial. See [CONTRIBUTING.md](CONTRIBUTING.md) and the roadmap above.

## License

GPL v3. Cavafy is free software: you can run it, study it, modify it, and distribute modified versions under the same license.

**A note on software freedom:** Google Drive mode depends on a proprietary service. Local mode stores your work as files on your own computer and needs no Google account (it is still experimental, and fonts are fetched from Google Fonts when the app starts). Self-hosted storage is a planned goal.

Parts of the Scrivener import are adapted from StoryLine under the MIT License; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

*Named after Constantine P. Cavafy (1863–1933), Greek poet.*
