# SysDesign.io — Technical Architecture

> **Goal:** Fast, 60fps, 100% client-side SPA with clean separation between UI rendering, schema/YAML sync, and the pure TypeScript simulation engine.

---

## 1. Tech Stack

| Layer | Technology | Rationale |
| --- | --- | --- |
| **Framework & Build** | React 19 + TypeScript (strict) + Vite | Fast HMR, static bundle output, broad ecosystem for coding agents. |
| **Package Manager** | `npm` | Zero extra toolchain setup across dev/CI environments. |
| **Diagram Canvas** | React Flow (`@xyflow/react`) | Built-in pan/zoom, compound grouping (`parentId`), handles, multi-select, snap-to-grid, minimap, and full React/Tailwind card rendering. |
| **State Management** | Zustand | Fine-grained selectors prevent unnecessary React re-renders during 10Hz simulation ticks. |
| **Styling & Icons** | Tailwind CSS v4 + `lucide-react` | Consistent dark IDE palette; icons bundled locally as inline SVG. |
| **Fonts** | `@fontsource-variable/inter` + `@fontsource-variable/jetbrains-mono` | Self-hosted in build output — zero Google Fonts requests. |
| **Code Editor** | CodeMirror 6 (`@codemirror/lang-yaml`, `@codemirror/lint`) | Lightweight (~150KB), dark theme, inline schema/syntax diagnostics. |
| **Schema & YAML** | `zod` + `yaml` (v2 AST/CST) | Strict typed validation + comment-preserving YAML updates via `parseDocument()`. |
| **Auto-Layout** | `elkjs` | First-class support for nested compound groups (e.g., *Sharded DB Cluster*) without overlap. |
| **Export & Share** | `html-to-image` (PNG/SVG) + `lz-string` (URL `#hash`) | 100% client-side image rendering and compact URL fragment compression. |
| **Offline PWA** | `vite-plugin-pwa` (Workbox precache) | Enables full offline usage after first visit without any backend APIs. |
| **Testing** | Vitest + Testing Library + Playwright | Fast unit tests for pure engine/schema + real browser E2E for drag/sync/simulate/IO. |

---

## 2. Directory Structure

```text
system-design/
├── AGENTS.md                  # Concise AI coding agent instructions
├── index.html                 # Strict CSP meta tag + root mount
├── docs/                      # Architecture & product blueprints
├── public/                    # PWA manifest & static app icons
├── src/
│   ├── main.tsx
│   ├── App.tsx                # Top-level layout & viewport guard (<1024px)
│   ├── schema/                # Canonical data model & two-way YAML/JSON sync
│   │   ├── types.ts           # Inferred TS types from Zod schemas
│   │   ├── validators.ts      # Zod schemas for all 10 component types + groups
│   │   ├── defaults.ts        # Default configs per component type
│   │   ├── yamlSync.ts        # Comment-preserving parse/patch/serialize (`yaml` v2)
│   │   └── jsonSync.ts        # Secondary JSON import/export helpers
│   ├── engine/                # PURE TypeScript simulation engine (NO React imports)
│   │   ├── types.ts           # Tick snapshot, node metrics, edge flows, insights
│   │   ├── topology.ts        # Graph indexing, topological traversal, cycle-guard
│   │   ├── evaluators.ts      # Per-component simulation math (cache, queue, shard, etc.)
│   │   ├── simulator.ts       # Fixed-step 10Hz tick runner & rolling 60s buffer
│   │   └── insights.ts        # Rule-based Beginner Guide insight detector
│   ├── layout/
│   │   └── autoLayout.ts      # elkjs compound graph layout + 20px grid snapping
│   ├── store/
│   │   ├── useDesignStore.ts  # Canonical model, YAML text, undo/redo, selection, dirty state
│   │   ├── useSimulationStore.ts # Controls, chaos overrides, tick snapshots, history
│   │   └── useUiStore.ts      # Mode (design|simulate), sidebar tab, Beginner Guide toggle
│   ├── io/
│   │   ├── fileAccess.ts      # File System Access API + upload/download fallback
│   │   ├── autosave.ts        # localStorage draft persistence
│   │   ├── urlShare.ts        # #design=<lz-string> encode/decode
│   │   └── imageExport.ts     # PNG & SVG export via html-to-image
│   ├── templates/             # 5 built-in validated YAML templates
│   │   └── index.ts
│   └── components/
│       ├── toolbar/           # Top header, mode switch, sim controls, file/export actions
│       ├── sidebar/           # Components palette tab + CodeMirror 6 YAML tab
│       ├── canvas/            # React Flow canvas, custom nodes, edges, packet overlay
│       ├── inspector/         # Contextual right property editor (node/edge/group)
│       ├── metrics/           # Bottom Live Simulation Metrics bar + Beginner Guide
│       └── modals/            # Template Gallery, Share URL modal (with privacy notice)
└── tests/
    ├── unit/                  # Vitest: engine, schema, yamlSync, autoLayout, urlShare
    └── e2e/                   # Playwright: core UI & file workflows
```

---

## 3. State & Data-Flow Architecture

### Single Source of Truth
`useDesignStore` owns the canonical `SystemDesignDocument` (validated via Zod) **plus** the raw `yamlSource` string (so user `# comments` and formatting are retained).

```text
   [Canvas Drag / Inspector Edit] ──► patchDocument() ──► patchYamlAst() ──► yamlSource
                                            │
                                            ▼
                                   Canonical Document ──► React Flow Nodes/Edges
                                            ▲
   [CodeMirror Typing] ──(300ms debounce)──► parseAndValidateYaml()
                                            │ (on error: keep Last Known Good Document,
                                            ▼  emit line diagnostics to CodeMirror only)
```

### Undo / Redo Strategy
- Snapshot stack (max 50 entries) inside `useDesignStore`, storing `{ document, yamlSource }`.
- Continuous drag movements coalesce into a single history entry on `onNodeDragStop`.
- Code editor edits push to history after debounce settlement.

### Strict Separation of Simulation & Rendering (60fps Rule)
To guarantee 60fps at 80 nodes / 150 edges:
1. **Simulation ticks run at 10Hz** (`100ms` interval while playing), computing a compact `SimulationSnapshot`.
2. **Component cards subscribe via granular Zustand selectors** (`useSimulationStore((s) => s.nodeMetrics[id])`) so unchanged nodes never re-render.
3. **Animated traffic packets NEVER live in React state.** A dedicated `<PacketOverlay />` SVG/Canvas layer aligned with React Flow's viewport transform runs a single `requestAnimationFrame` loop reading edge flow rates (`rps`, `errorRatio`, `trafficKind`) from a mutable ref (`simulationFlowRef.current`).
   - Maximum visible packets across the entire canvas is capped at **100** via deterministic rate-sampling.
   - When paused (`isPlaying === false`), the RAF loop stops completely (0% idle CPU).

---

## 4. Client-Side Privacy & Security Rules

These rules are **mandatory invariants** verified in build and E2E tests:

1. **Content Security Policy (`index.html`):**
   ```html
   <meta http-equiv="Content-Security-Policy"
     content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; worker-src 'self'; frame-ancestors 'none';" />
   ```
   *(Note: If Vite dev HMR requires websocket/inline allowances in development, apply the strict CSP in the production build via Vite HTML transform while keeping `connect-src 'none'` in `dist/index.html`.)*
2. **Zero External Dependencies at Runtime:** No Google Fonts, no CDN scripts, no remote icon sets, no Sentry/PostHog/GA analytics, no `fetch()`/`XMLHttpRequest` calls anywhere in `src/`.
3. **URL-Hash Sharing:** Encodes payload strictly in `window.location.hash` (`#design=...`), which browsers never transmit in HTTP requests. Always display a confirmation modal warning users that the full architecture is embedded in the link before copying.
4. **Local Storage Scope:** Only stores the working draft (`sysdesign:draft:v1`) and UI preferences (`sysdesign:prefs:v1`, e.g., Beginner Guide visibility). Never stores sensitive OS file paths beyond browser-managed `FileSystemFileHandle` in memory.

---

## 5. Browser & Viewport Policy

- **Supported Browsers:** Latest evergreen Chrome, Edge, Firefox, Safari.
- **File I/O Progressive Enhancement:**
  - Feature-detect `'showOpenFilePicker' in window`.
  - Supported (Chromium): Direct in-place save (`fileHandle.createWritable()`) and `(Saved)` / `(Unsaved)` indicator.
  - Unsupported (Firefox/Safari): Standard `<input type="file">` + Blob download fallback; indicator reflects local draft state.
- **Desktop-First Responsive Guard:** Optimized for viewports `>= 1024px` wide. Below `1024px`, render a dismissible banner recommending desktop for editing and default the sidebar closed so the canvas remains readable.
