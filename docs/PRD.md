# SysDesign.io — Product Requirements Document (PRD)

> **Version:** 1.0 (MVP Blueprint)  
> **UI Language:** English  
> **Runtime:** 100% Client-Side SPA (Zero Backend, Zero Server Storage)

---

## 1. Product Vision & Goals

**SysDesign.io** is an interactive, local-first web application for designing, documenting, and simulating distributed system architectures.

### Core Pillars
1. **100% Local & Privacy-First:** Runs entirely in the browser with zero network requests after initial load (`connect-src 'none'`). Safe for proprietary enterprise architectures.
2. **1-File Git-Friendly Workflow:** Every architecture lives in a single human-readable `.sysdesign.yaml` file (with secondary JSON import/export) that diffs cleanly next to source code in Git.
3. **Real-Time Two-Way Sync (Canvas ↔ Code):** Visual drag-and-drop editing stays synchronized with the YAML code editor, preserving `# comments` and supporting compound `Auto-Layout`.
4. **Dual Mode (Design vs. Simulate):**
   - **Design / Edit Mode:** Clean architecture diagramming with rich component data cards, grouping containers, and a contextual Inspector.
   - **Simulate (Live) Mode:** Deterministic traffic, queue, latency, cache, shard, and failure simulation with animated flow packets, live metrics, and an optional Beginner Guide.

---

## 2. Target Audience

| Persona | Primary Needs | Pain Points Solved |
| --- | --- | --- |
| **System Design Learners / Junior Devs** | Understand how caches, load balancers, message queues, and sharding behave under load and failure. | Static whiteboard diagrams never show queue buildup, cache hit impact, hot shards, or failovers. |
| **Senior Engineers / Architects** | Draft crisp, version-controlled architecture diagrams quickly for RFCs, PRs, and presentations without uploading sensitive designs to SaaS clouds. | SaaS tools leak IP or lock diagrams in proprietary formats; plain Mermaid lacks interactive simulation and rich live cards. |

---

## 3. MVP Scope (v1)

### Included in v1
- **10 Built-in Component Types:**
  `client`, `load_balancer`, `api_gateway`, `cache`, `message_queue`, `microservice`, `database`, `database_shard`, `cdn`, `blob_storage`.
- **Generic Grouping:** Visual `Group / Cluster` containers (e.g., *Sharded DB Cluster*, *Payment Domain*, *Public Subnet*) containing child nodes.
- **Two-Way Canvas ↔ YAML Sync:**
  - Left sidebar with **Components** palette tab and **Code** (YAML) editor tab.
  - Debounced code-to-canvas sync (~300ms) with *Last Known Good State* fallback on syntax/schema errors.
  - Separate optional `layout:` block at bottom of YAML (20px grid-snapped) + `Auto-Layout` button (`elkjs`).
- **Property Editing:** Contextual right **Inspector** panel when a node, edge, or group is selected + double-click inline label rename on canvas cards.
- **Interactive Simulation Mode:**
  - Controls: `Play/Pause`, `Speed` (0.25x–4x), `Traffic` (0–20,000 req/s), `Failure Rate` (0–50%), `Traffic Spike` (3x burst for 5s).
  - Per-node runtime Chaos controls (`Healthy` / `Degraded` / `Down`) in Simulate mode.
  - Component-specific simulation rules (cache hit/miss, LB failover, queue buffering/backpressure, shard distribution & hot-shard skew, cycle-guard).
  - Live floating metrics bar (rolling sparklines, Throughput, Avg Latency, Queue Depth, Error Rate %).
- **Beginner Guide:** Dismissible, rule-based Live Insights callout in Simulate mode + component hover tooltips in Design mode; one-click permanent disable stored in `localStorage`.
- **5 Built-in Templates:** App opens on *E-Commerce Event-Driven* (default) + switcher for *URL Shortener (Read-Heavy)*, *API + Rate Limiting*, *Async Job Queue*, and *Blank Canvas*.
- **File I/O, Export & Sharing:**
  - Direct local file Save/Open via File System Access API (Chromium) with automatic download/upload fallback (Firefox/Safari).
  - Primary `.sysdesign.yaml`, secondary `.json` import/export.
  - Automatic crash-recovery draft in `localStorage`.
  - Client-side **PNG / SVG** image export.
  - **Shareable URL** (`#design=<compressed>`) with explicit privacy notice that all data is embedded in the link fragment.
- **Canvas Ergonomics:** Undo/Redo, Copy/Paste/Duplicate, Multi-select, 20px Snap-to-grid, Zoom-to-fit, collapsible Minimap, keyboard shortcuts.
- **Offline PWA:** Installable/offline-capable static app via Service Worker.

### Explicit Non-Goals (Out of Scope for v1)
- No backend server, user accounts, cloud storage, or telemetry/analytics.
- No real-time multiplayer / collaborative editing.
- No custom user-defined component types or plugin SDK.
- No multi-file workspace tabs (single active diagram per browser tab).
- No light theme (dark-first IDE theme only in v1).
- No Infrastructure-as-Code export (Terraform, Kubernetes, CloudFormation).
- No mobile/tablet touch-editing support (desktop-first `>= 1024px`; smaller viewports show a clean desktop-recommended notice / read-only canvas).
- No scripted multi-step tutorial lessons or graded quizzes.

---

## 4. Core User Stories & Acceptance Criteria

| ID | User Story | Acceptance Criteria |
| --- | --- | --- |
| **US-01** | As a first-time user, I want to immediately see a working architecture so I can explore without setup. | Opening the app with no autosave or URL hash loads the *E-Commerce Event-Driven* template. Clicking **Simulate (Live)** animates traffic within 200ms. |
| **US-02** | As an architect, I want to drag components, group shards, connect them, and edit properties visually. | Dragging any of the 10 types from the sidebar creates a snapped node with defaults; connecting handles creates a typed edge; clicking opens the Inspector; double-clicking renames the label. |
| **US-03** | As a developer, I want to edit the diagram as YAML and commit it to Git alongside code. | Switching to **Code** shows valid YAML with semantic blocks on top and `layout:` at the bottom. Typing valid YAML updates the canvas within ~300ms; syntax errors highlight the exact line without wiping the canvas. Existing `# comments` survive canvas edits. |
| **US-04** | As a developer, I want to save and reopen my local file cleanly without duplicate downloads. | In Chromium, `Ctrl+S` overwrites the opened `.sysdesign.yaml` handle and updates status to `(Saved)`. In Firefox/Safari, Save triggers a clean file download and Open uses standard file input. |
| **US-05** | As a learner, I want to increase traffic, inject failures, or kill a node to watch bottlenecks and buffering. | Raising Traffic above consumer capacity builds up Queue Depth and raises latency; killing a microservice triggers LB failover; Beginner Guide surfaces a matching plain-English explanation. |
| **US-06** | As an enterprise engineer, I want verifiable proof that no architecture data leaves my machine. | DevTools Network tab records **0** outbound requests during editing, simulating, exporting, and URL-hash sharing. CSP enforces `connect-src 'none'`. |
| **US-07** | As a presenter, I want to tidy my diagram and export a crisp image for slides or an RFC. | Clicking **Auto-Layout** arranges nodes and groups cleanly without overlap. **Export PNG/SVG** produces a sharp, self-contained image of the full diagram. |

---

## 5. Success Metrics (v1 Technical Acceptance)
- **Performance:** Sustained 60fps pan/zoom and packet animation with up to **80 nodes and 150 edges**.
- **Privacy:** 0 external network requests post-load; all fonts and icons bundled locally.
- **Reliability:** 100% pass rate on Vitest unit suites (simulation engine, Zod validation, YAML comment-preserving round-trip) and Playwright E2E core journeys.
