# Pac-Man Arcade

A menu that launches several Pac-Man implementations, one per contest branch. Press **Esc** in any game to return to the menu.

Requires Node 18+ (no dependencies, no `npm install`).

## Start

```
npm start
```

Builds `dist/` and serves it at http://localhost:8081. Use `PORT=9000 npm start` for another port.

Menu controls: `↑`/`↓` select, `Enter` play, `Esc` inside a game returns to the menu.

Open a version directly with `?model=<name>`, e.g. http://localhost:8081/?model=gpt-4o. The name is an exact folder name or a substring matching exactly one folder; otherwise the menu shows an error.

## Build only

```
npm run build
```

Writes the static site to `dist/` (git-ignored). Each folder in `versions/` that has `public/index.html` becomes `dist/versions/<folder>/`. The menu list is generated automatically.

## Add a new version

Each version is a git branch with `public/index.html` and `public/game.js` (plus any other files). Import it:

```
npm run add-version -- <branch> [folder]
```

- `folder` defaults to the branch name (letters, digits, `.`, `_`, `-` only).
- Copies the branch's files (except `.gitignore`) into `versions/<folder>/`, including `PACMAN.md`, the prompt that bootstraps the version.
- Adds one line to `public/index.html`, just above `<script src="game.js"></script>`, that makes Esc go back to the menu. Nothing else is changed.
- Fails if `versions/<folder>` already exists, the branch is unknown, or `index.html` lacks `<script src="game.js"></script>`.

Then rebuild (`npm start` does it) and commit `versions/<folder>`. Don't hand-edit imported files; fix the branch and re-import under a new folder instead.

## GitHub Pages

`.github/workflows/pages.yml` is manual-only (Actions → *Deploy Pac-Man arcade to GitHub Pages* → Run workflow). It runs `npm run build` and publishes `dist/`. Enable Pages with source "GitHub Actions" in the repo settings first. All links are relative, so it works under the `/<repo>/` prefix.

## Layout

```
site/index.html       menu page
scripts/add-version.js  import a branch as a version
scripts/build.js        build dist/
scripts/serve.js        build + local static server
versions/<folder>/      imported versions (public/ is what ships)
```
