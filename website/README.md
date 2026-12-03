# Kubernetes: Basic to Advanced — docs site

Next.js 16 site that renders the notes in the repo root (`1-…` to `8-…` folders) at build time. Every page is prerendered.

## Run

```bash
npm install
npm run dev          # http://localhost:3000
npm run build && npm start
npx vitest run       # content tests against the real notes
```

## How content works

- **Sections** = top-level folders named `N-Name`; the number sets the order and is stripped from titles/URLs.
- **Pages** = every `.md` inside. `README.md` is the section page; other files are sub-pages.
- **Languages**: `X.hinglish.md` and `X.hi.md` next to `X.md` are the Hinglish/Hindi versions of the same page (switch in the top bar).
- **Images** linked from markdown render in place; unlinked images are placed on the nearest page. `*.html` next to a README is embedded as an interactive visualization.
- Override the notes location with `CONTENT_DIR`.

## Deploy

- **Vercel**: Root Directory = `website`. Set `NEXT_PUBLIC_APP_URL`.
- **Docker** (build context = repo root): `cd website && docker compose up --build` → http://localhost:3000
