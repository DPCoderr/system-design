# SysDesign.io — Implementation Roadmap & Tasks

> **Execution Rule for Coding Agents:** Work sequentially through milestones (`M1` to `M8`), running **one milestone per fresh chat** on its own feature branch (`feat/mX-...`). Do not start the next milestone until every task's **Definition of Done (DoD)** passes, all checks pass (`npm run typecheck && npm run lint && npm run test`), and a GitHub PR linking the milestone issue (`Closes #<nr>`) has been opened and merged by the user. Write PR descriptions following `.agents/skills/unslop/SKILL.md`.

---

## Resolved Implementation Decisions

- **Hosting & Base Path:** Root path `/` for Vite `base`, PWA manifest scope, and Share URLs.
- **Two-Way Sync Conflict (YAML syntax error + canvas edit):** Show a non-blocking confirmation banner (`Revert Code` vs. `Overwrite with Canvas Edit`) so unparsed user typing is never silently lost.
- **Deleting a Non-Empty Group:** Ungroup child nodes by converting their relative `(x, y)` coordinates back to absolute 20px-grid-snapped canvas positions (no accidental child deletion).
- **60fps `<PacketOverlay />`:** Implement as an **HTML5 2D Canvas overlay** (zero DOM mutations per frame, HiDPI-scaled) reading cached edge geometry from React Flow's rendered SVG paths.
- **PNG / SVG Export:** Auto-fit the full diagram bounds with `40px` padding on a solid `#0b101b` dark background.
- **Bundle Optimization:** Lazy-load `elkjs` via dynamic `import('elkjs')` on Auto-Layout or layout-less YAML import.

---

## Subagent Parallelism Map (Max 1–2 in Parallel, `Model: "inherit"`)

Only spawn subagents for strictly disjoint file boundaries *after* shared contracts/types are finalized:

| Milestone | GitHub Issue | Main Agent | Parallel Subagent(s) (`inherit`) |
| --- | --- | --- | --- |
| **M1** | *(merged on `main`)* | `T1.1`, `T1.2` (+ `git init`) | None |
| **M2** | `#1` | `T2.1` first → then `T2.2` (`yamlSync.ts`, `jsonSync.ts`) | After `T2.1`: Subagent 1 → `T2.3` (`src/layout/autoLayout.ts`); Subagent 2 → `T2.4` (`src/templates/index.ts`) |
| **M3** | `#2` | `T3.1`, `T3.2` (`topology.ts`, `evaluators.ts`, `simulator.ts`) | After `T3.2`: Subagent 1 → `T3.3` (`src/engine/insights.ts`) |
| **M4** | `#3` | `T4.1` first → then `T4.2` (`src/components/canvas/`) | After `T4.1`: Subagent 1 → `T4.3` (`src/components/sidebar/`, `src/components/inspector/`) |
| **M5** | `#4` | `T5.1` (`CodeTab.tsx` + sync conflict banner) | None |
| **M6** | `#5` | `T6.1` (`toolbar/`, `metrics/`, chaos toggles) | Subagent 1 → `T6.2` (`src/components/canvas/PacketOverlay.tsx`) |
| **M7** | `#6` | `T7.1` (`src/io/`, `src/components/modals/`) | Subagent 1 → `T7.2` (`src/hooks/useShortcuts.ts`, viewport guard) |
| **M8** | `#7` | `T8.1` (Playwright E2E + Zero-Network privacy audit) | None |

---

## Milestone 1: Project Bootstrap & Privacy Foundation

### T1.1 — Scaffold Vite + React 19 + TypeScript + Tailwind v4
- Initialize project with `npm`, strict `tsconfig.json`, ESLint, Vitest, and Playwright config.
- Install core dependencies: `@xyflow/react`, `zustand`, `zod`, `yaml`, `elkjs`, `lucide-react`, `lz-string`, `html-to-image`, `vite-plugin-pwa`, `@fontsource-variable/inter`, `@fontsource-variable/jetbrains-mono`, `@codemirror/*`.
- Configure dark-first Tailwind tokens matching `docs/UI_UX_SPEC.md` §1.
- **DoD:** `npm run dev`, `npm run build`, `npm run lint`, and `npm run typecheck` all succeed with 0 errors.

### T1.2 — Enforce Zero-Network CSP & Offline PWA Setup
- Configure Vite production build to inject the strict CSP (`connect-src 'none'`, self-hosted fonts/assets) from `docs/ARCHITECTURE.md` §4.
- Configure `vite-plugin-pwa` with precaching for offline support and static app icons in `public/`.
- **DoD:** `npm run build` outputs `dist/index.html` containing `connect-src 'none'`; preview loads cleanly with 0 external network requests.

---

## Milestone 2: Canonical Schema, YAML Two-Way Sync & Auto-Layout

### T2.1 — Zod Schema, TypeScript Types & Defaults (`src/schema/`)
- Implement `validators.ts`, `types.ts`, and `defaults.ts` for all 10 component types, `groups`, `connections`, `simulation`, and `layout` per `docs/SCHEMA.md` §2–3.
- Add referential integrity checks (`superRefine`): unique IDs, valid `group` / `from` / `to` references, cycle warnings.
- **DoD:** Unit tests in `tests/unit/schema.test.ts` verify valid configs, default hydration, missing-reference errors, and cycle warnings.

### T2.2 — Comment-Preserving YAML & JSON Sync (`src/schema/yamlSync.ts`, `jsonSync.ts`)
- Implement `parseYamlDocument(text)` returning `{ document, diagnostics }` with exact line/column numbers.
- Implement `patchYamlSource(prevYaml, nextDoc)` using `yaml` v2 `parseDocument()` so existing `# comments` survive visual node moves/edits, and all `layout` numbers snap to multiples of `20`.
- Implement JSON import/export helpers.
- **DoD:** Unit tests in `tests/unit/yamlSync.test.ts` prove round-trip fidelity, `# comment` preservation after node moves, 20px grid snapping, and accurate line numbers on broken YAML.

### T2.3 — Compound Auto-Layout (`src/layout/autoLayout.ts`)
- Implement `computeAutoLayout(doc)` using `elkjs` (`layered` algorithm with `INCLUDE_CHILDREN` for `groups`, supporting `LR` and `TB` directions).
- Snap all output node and group bounds to the 20px grid; compute child coordinates relative to parent group.
- **DoD:** Unit tests in `tests/unit/autoLayout.test.ts` confirm zero overlapping nodes/groups for the E-Commerce template and valid relative child coordinates.

### T2.4 — Built-in Templates (`src/templates/index.ts`)
- Author all 5 built-in YAML templates from `docs/UI_UX_SPEC.md` §6 (including the exact E-Commerce default from `docs/SCHEMA.md` §4).
- **DoD:** Unit test validates every template passes `parseYamlDocument` with 0 errors and 0 warnings.

---

## Milestone 3: Pure Simulation Engine & Live Insights

### T3.1 — Topology Solver & Cycle Guard (`src/engine/topology.ts`)
- Implement graph indexing, Kahn's topological sort, and back-edge cycle guard.
- **DoD:** Unit tests verify DAG ordering, disconnected subgraphs, and safe termination on 2-node and 3-node cycles.

### T3.2 — Component Evaluators & 10Hz Simulator (`src/engine/evaluators.ts`, `simulator.ts`)
- Implement exact load-latency curve, global failure rate, spike multiplier, per-node chaos (`healthy`/`degraded`/`down`), and all 10 component evaluators per `docs/SIMULATION_SPEC.md` §3–4.
- Implement `SimulationRunner` with persistent queue depth across ticks, cumulative path latency, and 60s rolling history buffer.
- **DoD:** Unit tests in `tests/unit/engine.test.ts` cover: cache hit/miss forwarding, cache-down stampede, LB failover when 1 microservice is down, Kafka queue buildup & overflow backpressure, hot-shard skew detection, and 0 `NaN`/`Infinity` across extreme inputs (`0` and `20,000` rps).

### T3.3 — Rule-Based Beginner Guide Insights (`src/engine/insights.ts`)
- Implement all 9 prioritized insight rules with `3s` hysteresis cooldown per `docs/SIMULATION_SPEC.md` §6.
- **DoD:** Unit tests confirm correct rule priority ordering (e.g., `spof_down` overrides `cache_effective`) and cooldown behavior.

---

## Milestone 4: Core State Stores & Design Canvas

### T4.1 — Zustand Stores & Undo/Redo (`src/store/`)
- Implement `useDesignStore` (canonical doc, `yamlSource`, 50-step Undo/Redo stack, selection, dirty state, file handle), `useSimulationStore`, and `useUiStore`.
- Wire autosave draft (`localStorage`) + boot priority: URL `#design=` hash → `localStorage` draft → default E-Commerce template.
- **DoD:** Unit tests verify Undo/Redo coalescing, Code→Canvas *Last Known Good State* preservation, and boot precedence.

### T4.2 — React Flow Canvas, Custom Component Cards & Group Containers (`src/components/canvas/`)
- Implement React Flow dark dotted canvas with 20px snap-to-grid, box multi-select, collapsible Minimap, and custom edges (color-coded by protocol).
- Build all 10 rich component cards + `Group / Cluster` container per `docs/UI_UX_SPEC.md` §3 (including API Gateway routing table, Shard Read/Write table, Kafka topics/buffer bar, double-click label rename).
- **DoD:** All 5 templates render cleanly without visual overlap; dragging, connecting, grouping, and deleting update `useDesignStore` and `yamlSource` accurately.

### T4.3 — Contextual Right Inspector & Left Components Palette (`src/components/sidebar/`, `inspector/`)
- Build draggable Components palette with optional beginner hover tooltips.
- Build contextual right Inspector drawer (closed when nothing selected) supporting typed config editing for all 10 component types, edge protocol/weight, and group color/label.
- **DoD:** Editing any property in the Inspector updates the canvas card and patches YAML immediately without losing `# comments`.

---

## Milestone 5: Code Tab & Two-Way Live Sync

### T5.1 — CodeMirror 6 YAML Editor with Live Diagnostics (`src/components/sidebar/CodeTab.tsx`)
- Integrate CodeMirror 6 with dark theme, YAML syntax highlighting, and `@codemirror/lint` wired to `parseYamlDocument` diagnostics.
- Implement 300ms debounced sync to canvas (retaining *Last Known Good State* on error) and safe conflict prompt if canvas is edited while Code has unresolved syntax errors.
- **DoD:** Typing a new node in YAML appears on canvas within ~400ms; introducing a syntax error shows an inline red marker without blanking the canvas; fixing the syntax immediately resumes sync.

---

## Milestone 6: Simulate Mode, Packet Overlay & Beginner Guide

### T6.1 — Simulation Mode Controls, Chaos Toggles & Metrics Bar (`src/components/toolbar/`, `metrics/`)
- Wire `Design | Simulate (Live)` mode toggle (locking structural edits in Simulate mode).
- Implement Play/Pause, Speed, Traffic, Failure Rate, and 3x Traffic Spike controls.
- Add per-node hover `Fault` toggle (`Healthy → Degraded → Down`) and semantic card status glow/live badges.
- Build floating bottom **Live Simulation Metrics** panel (SVG sparklines + 4 KPIs) and dismissible **Beginner Guide** callout (persisting opt-out in `localStorage`).
- **DoD:** Switching to Simulate starts live metrics updates at 10Hz; killing a node or triggering a spike visibly updates card statuses, queue bar, sparklines, and Beginner Guide insight.

### T6.2 — 60fps Packet Animation Overlay (`src/components/canvas/PacketOverlay.tsx`)
- Build viewport-synced SVG/Canvas overlay driven by `requestAnimationFrame` reading edge flow metrics via mutable ref (0 React re-renders per frame).
- Cap total simultaneous packets at 100, color-coded by protocol & error ratio per `docs/SIMULATION_SPEC.md` §7.
- **DoD:** Smooth 60fps pan/zoom and animation tested on an 80-node / 150-edge stress diagram; RAF stops cleanly on Pause or Design mode switch.

---

## Milestone 7: File I/O, Export, URL Sharing & Ergonomics

### T7.1 — Local File Save/Open, PNG/SVG Export & URL-Hash Sharing (`src/io/`, `modals/`)
- Implement File System Access API (`showOpenFilePicker` / `showSaveFilePicker`) with seamless download/upload fallback for Firefox/Safari, supporting `.sysdesign.yaml` and `.json`.
- Implement client-side PNG/SVG export (`html-to-image`) and `#design=<lz-string>` URL sharing modal with explicit privacy notice.
- Build Template Gallery modal with unsaved-changes confirmation.
- **DoD:** Save/open round-trips preserve comments and layout; PNG/SVG downloads render full diagram; opening a shared `#design=` URL restores the exact diagram with 0 network requests.

### T7.2 — Keyboard Shortcuts & Responsive Viewport Guard
- Wire all shortcuts from `docs/UI_UX_SPEC.md` §5 (`Ctrl+S`, `Ctrl+Z/Y`, `Ctrl+C/V/D`, `Space`, `F`, `Ctrl+Shift+L`, `M`, `Del`, `Esc`), safely ignoring events inside inputs/CodeMirror.
- Add `< 1024px` desktop-recommended banner with collapsible sidebar default.
- **DoD:** All shortcuts work cleanly without interfering with CodeMirror typing.

---

## Milestone 8: End-to-End Verification & Hardening

### T8.1 — Playwright E2E Suite & Privacy Audit (`tests/e2e/`)
- Write E2E tests covering:
  1. Default template boot + Simulate mode animation + Traffic Spike queue growth + Beginner Guide insight.
  2. Drag component → connect edge → edit in Inspector → verify YAML update & comment preservation.
  3. Edit YAML in Code tab → syntax error *Last Known Good State* → fix syntax → canvas updates.
  4. Auto-Layout, Template switch, URL-hash share round-trip, and Zero-Network assertion (intercepting Playwright `page.on('request')` to verify 0 external requests).
- **DoD:** `npm run lint && npm run typecheck && npm run test && npm run build && npm run test:e2e` all pass 100%.
