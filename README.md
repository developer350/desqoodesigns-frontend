# Desqoo CAD Studio Lite — Frontend

Browser-based 3D CAD workspace built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, **Zustand**, **Three.js**, and **Replicad / OpenCascade WASM** in a dedicated Web Worker.

---

## Features

- **Local-First Workflow (No Login Required)**: Import `.step` / `.stp` files directly in the browser without signing in.
- **Z-Up 3D Viewport**: Interactive Three.js viewer (`X = Length` Red, `Y = Depth` Green, `Z = Height` Blue) with orbit/zoom/pan, Fit Model, Reset Camera, Grid/Axes toggle, and Dimension Indicators.
- **Canonical Millimetre Units**: Automatically detects B-Rep bounding box dimensions in `mm` (with `mm` / `cm` / `m` / `in` display toggle).
- **Live 3D Preview vs. Verified B-Rep**: Instant 60 fps visual mesh preview while editing dimensions, clearly separated from OpenCascade B-Rep verification (`BRepCheck_Analyzer`).
- **Uniform & Non-Uniform B-Rep Scaling**:
  - Uniform scaling via `replicad_single.wasm` (`gp_Trsf` / `BRepBuilderAPI_Transform_2`).
  - Non-uniform scaling via lazy-loaded `opencascade.full.wasm` (`gp_GTrsf` / `BRepBuilderAPI_GTransform_2`).
- **STEP & STL Export**: Export verified modified B-Rep geometry as `.step` or export the tessellated 3D mesh as binary `.stl`.
- **Optional Cloud Projects**: Sign in or create an account via the Fastify backend REST API (`/api/v1/auth/*`, `/api/v1/profile`, `/api/v1/projects/*`) to save projects, version history, and `.step` files.

---

## Directory Structure

```text
frontend/
├── src/
│   ├── components/         # UI primitives, AppHeader, StudioShell, CadViewport
│   ├── features/           # auth, importer, inspector, projects
│   ├── store/              # Zustand stores (useAuthStore, useCadStore, useProjectsStore)
│   ├── services/           # apiClient, authApi, projectsApi, cadWorkerClient, stepFileCache
│   ├── workers/            # cad.worker.ts, cadGeometry.ts, fullOcctGTransform.ts
│   ├── types/              # CAD, worker protocol, API, and project types
│   └── utils/              # units, validation, filename, hash, stlExport
├── tests/                  # Vitest + React Testing Library suites
├── dist/                   # Pre-built production output (index.html + assets + WASM)
└── .env.example            # Environment variable template
```

---

## Environment Variables

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

```env
VITE_API_BASE_URL=
```

- `VITE_API_BASE_URL`: Backend API base URL. Leave empty in dev to use the Vite `/api` proxy to `http://localhost:3001`; in production, set it to your deployed backend URL (e.g. `https://api.yourdomain.com`, with no trailing slash).

---

## Scripts

```bash
npm install          # Install dependencies
npm run dev          # Start Vite dev server (http://localhost:5173)
npm run typecheck    # Run tsc --noEmit
npm test             # Run Vitest suite
npm run build        # Typecheck and build production bundle to dist/
npm run preview      # Preview production dist/ locally
```

---

## Production Deployment Notes (Vercel)

- **Vercel Config (`vercel.json`)**: Includes SPA fallback rewrite (`/(.*) -> /index.html`) and sets `Content-Type: application/wasm` for `/assets/(.*).wasm`.
- **Vercel Environment Variables**: Set `VITE_API_BASE_URL` in your Vercel project settings (Build Command: `npm run build`, Output Directory: `dist`).
- **Pre-built output**: `dist/` contains `index.html`, JS/CSS bundles, `replicad_single-*.wasm` (~10.8 MB), and `opencascade.full-*.wasm` (~50.3 MB).
- **Static hosting**: Serve `dist/` with SPA fallback (`index.html`) on Vercel, Netlify, Render Static Site, or Nginx. Ensure `.wasm` files are served with `Content-Type: application/wasm`.
- **File size limit**: Because `opencascade.full-*.wasm` is ~50.3 MB, avoid static hosts with a 25 MiB per-file limit (such as Cloudflare Pages) unless assets are hosted externally.

---

## Known CAD Limitations

- Non-uniform scaling (`gp_GTrsf` / `BRepBuilderAPI_GTransform_2`) converts analytic surfaces (cylinders, spheres, cones) into B-splines; extreme aspect ratios may fail `BRepCheck_Analyzer` (keeping **Export STEP** disabled while **Export STL** remains available).
- Very large STEP assemblies (up to 50 MiB) are subject to browser Web Worker WASM memory limits.
