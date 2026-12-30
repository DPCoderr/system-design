# SysDesign.io — Technical & Tooling Decisions

> **Purpose:** Documents the rationale, trade-offs, and evaluated alternatives behind the key libraries and architectural choices in SysDesign.io.

---

## 0. Driving Architectural Constraints

Every non-standard technology choice in SysDesign.io derives directly from four core system constraints:

1. **100% Client-Side & Zero-Network Privacy (`connect-src 'none'`):** No backend server, no cloud storage, and zero outbound network requests after initial load (no CDNs, remote fonts, remote icon sets, or server-side rendering/exports). Everything runs locally in the browser and works offline.
2. **60fps Rendering Under 10Hz Simulation:** Up to 80 nodes and 150 edges must pan, zoom, and animate live traffic packets smoothly at 60fps while the deterministic simulation ticks at 10Hz.
3. **Comment-Preserving Two-Way Sync (Canvas ↔ YAML):** Each architecture lives in a single Git-friendly `.sysdesign.yaml` file. Visual edits on the canvas must patch the YAML without stripping user `# comments` or breaking key ordering.
4. **Rich Data Cards & Nested Compound Groups:** Nodes are rich interactive cards (routing tables, read/write shard metrics, live queue buffer bars) that can be nested inside visual `Group / Cluster` containers (e.g., *Sharded DB Cluster*).

---

## 1. Industry Standards (No Comparison Required)

The following technologies are established industry standards for modern TypeScript single-page applications and do not require comparative evaluation:

| Technology | Role in SysDesign.io | Rationale |
| --- | --- | --- |
| **React 19 + TypeScript (strict)** | UI Framework & Type Safety | Standard foundation for complex interactive SPAs; strict TypeScript enforces type safety across the schema and simulation engine. |
| **Vite** | Build Tool & Dev Server | Fast HMR, optimized static bundles, and straightforward plugin hooks for production CSP injection and PWA precaching. |
| **Tailwind CSS v4** | Styling | Consistent dark IDE design tokens and rapid UI iteration with minimal CSS output. |
| **Zod** | Schema Validation | Single source of truth (`z.infer`) for both runtime `.sysdesign.yaml` validation and compile-time TypeScript types. |
| **`lucide-react`** | Icons | Standard React icon set; tree-shakeable inline SVGs with zero external font or network requests. |
| **`npm`** | Package Manager | Bundled with Node.js; zero extra toolchain setup across local development and CI. |
| **Vitest + Testing Library + Playwright** | Unit, Component & E2E Testing | Standard Vite testing stack; Playwright also enables automated zero-network privacy assertions via `page.on('request')`. |

---

## 2. Diagram Canvas — React Flow (`@xyflow/react`)

### Why It Was Chosen
SysDesign.io nodes are rich interactive UI cards (API Gateway routing tables, Database Shard read/write tables, live Kafka queue depth bars, inline double-click renaming, hover chaos toggles) that also support **compound grouping** (`parentId` for clusters such as *Sharded DB Cluster*). React Flow renders nodes as real React/HTML DOM elements inside a hardware-accelerated pan/zoom viewport, allowing full Tailwind/React component composition alongside built-in canvas ergonomics (connection handles, 20px snap-to-grid, box multi-select, custom edges, and minimap).

### Trade-Offs of React Flow (`@xyflow/react`)
* **Pros:**
  * Nodes are standard React components — full freedom for tables, interactive badges, accessibility, and Tailwind styling.
  * Built-in support for nested subflows/groups (`parentId`), pan/zoom, snap-to-grid, multi-select, custom edges, and minimap.
  * MIT license, mature TypeScript types, and active ecosystem.
* **Cons:**
  * **DOM-based rendering:** Performance degrades at very large graph sizes (e.g., 1,000+ simultaneous nodes). SysDesign.io targets ≤80 nodes / 150 edges and explicitly keeps 60fps packet animations outside React's reconciliation loop.
  * Does not include a built-in auto-layout engine (paired with `elkjs` for compound layout).

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **Cytoscape.js / Sigma.js** *(Canvas/WebGL graph libraries)* | High throughput for thousands to tens of thousands of nodes; built-in graph algorithms. | Nodes are simple Canvas/WebGL shapes; building rich interactive HTML tables, forms, and Tailwind cards inside nodes is impractical. | SysDesign.io optimizes for rich architectural cards (10–80 nodes), not massive network-science graphs. |
| **GoJS / JointJS** *(Commercial diagramming libraries)* | Feature-complete, mature layout engines and enterprise diagramming widgets out of the box. | Commercial licensing costs (GoJS watermarks without a paid license); less idiomatic with modern React/Tailwind workflows. | Unnecessary licensing constraints and vendor lock-in when React Flow covers all requirements under MIT. |
| **Mermaid.js / D3.js** | **Mermaid:** Simple text-to-SVG syntax. **D3:** Full low-level SVG/data visualization control. | **Mermaid:** Static output (no drag-and-drop editing or live simulation). **D3:** Too low-level — pan/zoom, handles, multi-select, snapping, and grouping would all have to be built from scratch. | Either too static (Mermaid) or excessive custom boilerplate (D3). |
| **HTML5 Canvas / Konva.js / tldraw** | Smooth freehand drawing and infinite whiteboard performance. | Lacks a semantic node/handle/edge data model out of the box (Konva) or carries heavy whiteboard abstractions (tldraw); embedding rich HTML UI inside nodes is awkward. | SysDesign.io is a structured node-graph simulator, not a freeform drawing whiteboard. |

> **Summary:** React Flow provides first-class React/Tailwind rendering for complex data cards and native `parentId` compound grouping, while its DOM scaling ceiling (1,000+ nodes) sits well outside our 80-node architecture scope.

---

## 3. State Management — Zustand

### Why It Was Chosen
During Simulate mode, a **10Hz tick loop** computes updated metrics every 100ms across all nodes and edges. Zustand enables **granular selector subscriptions** so each component card only re-renders when its own slice changes:
```ts
const metrics = useSimulationStore((s) => s.nodeMetrics[id]);
```
Zustand stores can also be read and subscribed to **outside React** (`store.getState()` / `store.subscribe()`), which cleanly bridges UI state with imperative subsystems like keyboard shortcuts, autosave, and the 60fps packet animation loop.

### Trade-Offs of Zustand
* **Pros:**
  * Minimal footprint (~1–2KB) with almost zero boilerplate (no `<Provider>` tree, action creators, or reducer switches).
  * Fine-grained selector subscriptions prevent cascading canvas re-renders at 10Hz.
  * Direct non-React access (`getState()`) simplifies integration with the simulation runner and `requestAnimationFrame`.
  * Clean domain separation across independent stores (`useDesignStore`, `useSimulationStore`, `useUiStore`).
* **Cons:**
  * Less opinionated structure than Redux Toolkit; requires discipline to always write granular selectors rather than subscribing to an entire store.
  * Undo/Redo is not built in (implemented explicitly as a bounded 50-entry snapshot stack inside `useDesignStore`).

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **React Context + `useReducer`** | Built into React; zero external dependencies. | **No selector mechanism:** Any context update re-renders every subscribed consumer. | At 10Hz simulation ticks, re-rendering the entire canvas 10 times per second would degrade responsiveness and threaten 60fps animations. |
| **Redux Toolkit (RTK)** | Predictable architecture, mature DevTools (time-travel), strong conventions for large enterprise teams. | Larger bundle, more ceremony (slices, store configuration, Provider), and RTK Query is irrelevant without a backend API. | Unnecessary overhead for a 100% client-side SPA with no server-cache layer. |
| **Jotai** *(Atomic state)* | Fine-grained atomic reactivity (each node can live in its own atom); very small bundle. | Coordinating cross-cutting snapshots — such as a **50-step Undo/Redo stack** capturing both `document` and `yamlSource` atomically — is simpler and less error-prone in a centralized store than synchronizing dozens of independent atoms. | Centralized document + YAML snapshot history fits Zustand more naturally than distributed atoms. |
| **MobX** | Automatic observable dependency tracking; high performance. | Relies on proxies, mutable state conventions, and `observer()` wrappers that diverge from standard immutable React patterns. | Zustand aligns more cleanly with idiomatic React and plain TypeScript data structures. |

> **Summary:** Zustand solves the 10Hz re-render bottleneck via granular selectors and exposes direct non-React store access without the boilerplate of Redux Toolkit or the cross-atom coordination complexity of Jotai.

---

## 4. Code Editor — CodeMirror 6

### Why It Was Chosen
The left sidebar includes a live **Code (YAML)** tab with two-way sync, YAML syntax highlighting, and inline schema/syntax diagnostics (`@codemirror/lint`) powered by our YAML/Zod validator. CodeMirror 6 is modular, lightweight (~150KB), and runs **without Web Workers or external CDN assets**, fitting seamlessly into our strict CSP (`connect-src 'none'`, `script-src 'self'`) and offline PWA precache.

### Trade-Offs of CodeMirror 6 (`@codemirror/lang-yaml`, `@codemirror/lint`)
* **Pros:**
  * **Small, modular bundle (~150KB):** Includes only what is needed (YAML mode, dark theme, linting, line numbers).
  * **First-class lint API (`@codemirror/lint`):** Directly maps our two-stage YAML + Zod diagnostics (`{ line, col, message, severity }`) to inline squiggles and tooltips.
  * **No Web Worker / CSP friction:** Bundles cleanly into Vite's static output without worker-loading edge cases.
  * Fast, accessible, and well-suited to narrow sidebar panes (280px–420px).
* **Cons:**
  * Steeper learning curve due to its functional/immutable state architecture (`EditorState`, `Transaction`, `Compartment`, `StateEffect`).
  * No built-in VS Code IntelliSense / Language Server Protocol support out of the box (acceptable since we provide custom Zod-backed YAML diagnostics).

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **Monaco Editor** *(VS Code's editor)* | Full IDE feature set (minimap, multi-cursor, built-in JSON/TS language services, familiar UX). | **Heavy bundle (~2–5MB+)**, requires Web Worker bundling (adds Vite/CSP/PWA precache complexity), and feels cramped inside a 280–420px sidebar. | Disproportionately heavy for editing a single YAML file in a sidebar while adding unnecessary CSP and PWA worker complexity. |
| **Ace Editor** | Mature and supports many languages. | Legacy architecture with weaker tree-shaking, modularity, and TypeScript ergonomics than CodeMirror 6. | CodeMirror 6 is the modern successor with a smaller footprint and cleaner TS integration. |
| **Custom `<textarea>` + Prism/Shiki overlay** | Minimal bundle size. | Fragile cross-browser alignment between transparent textarea cursor, scrollbars, line wrapping, tab indentation, and inline error markers. | Unreliable to maintain for a production code-editing experience with inline diagnostics. |

> **Summary:** CodeMirror 6 delivers a crisp ~150KB YAML editor with native lint diagnostics and zero Web Worker or CSP overhead, whereas Monaco's multi-megabyte footprint and worker setup are excessive for a sidebar YAML tab.

---

## 5. YAML Parser & Serializer — `yaml` (v2 AST/CST)

### Why It Was Chosen
A core invariant of SysDesign.io is **comment-preserving two-way sync**: if an engineer adds `# Critical payment path — keep rate limit enabled` in `.sysdesign.yaml` and later drags a node on the canvas, that comment and surrounding key order must survive. Eemeli Aro's `yaml` v2 library parses into a full **AST/CST (`parseDocument()`)**, allowing visual edits to patch only the affected AST nodes in place rather than regenerating YAML from scratch.

### Trade-Offs of `yaml` (v2)
* **Pros:**
  * **Comment-preserving AST (`parseDocument()`):** Preserves `# comments`, key order, and formatting across canvas-to-code patches.
  * Full **YAML 1.2** compliance (avoids YAML 1.1 footguns such as unquoted `NO`, `on`, or `off` coercing to booleans).
  * Exposes exact **line and column positions (`linePos`)** on parse errors, directly feeding CodeMirror's inline lint markers.
* **Cons:**
  * AST manipulation (`doc.setIn()`, `YAMLMap`, `YAMLSeq`) requires more careful code than calling a plain object serializer.
  * Slightly larger bundle and marginally slower than basic object parsers (negligible for multi-kilobyte architecture files).

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **`js-yaml`** | Widely known, fast, simple `load()` / `dump()` API. | **Discards all `# comments`:** Parses straight to plain JS objects, so any subsequent `dump()` wipes user comments and formatting. Primarily targets YAML 1.1. | Violates the comment-preserving two-way sync invariant. |
| **JSON as primary format** | Native browser API (`JSON.parse`/`stringify`), 0KB overhead, fast. | **No `# comments` allowed** in standard JSON; noisier syntax (`{}`, `""`, trailing-comma restrictions) makes hand-editing and Git PR reviews less readable. | Supported as a secondary import/export format, but inferior to YAML as a human-authored primary format. |
| **TOML / Custom DSL (e.g., Mermaid/D2)** | **TOML:** Strict typing. **Custom DSL:** Concise graph syntax. | **TOML:** Deeply nested arrays of objects (such as `api_gateway.config.routes` inside `nodes`) become verbose and awkward. **Custom DSL:** Requires building a custom parser/formatter and forces users to learn new syntax. | YAML is already universally familiar to engineers (Kubernetes, Docker Compose, GitHub Actions) and handles nested configs cleanly. |

> **Summary:** `yaml` v2 is chosen over `js-yaml` specifically for its comment-preserving AST (`parseDocument()`), YAML 1.2 compliance, and exact line/column error reporting for CodeMirror.

---

## 6. Auto-Layout Engine — `elkjs` (Eclipse Layout Kernel)

### Why It Was Chosen
SysDesign.io diagrams contain **nested compound groups** (e.g., a *Sharded DB Cluster* containing three database shards, with edges connecting external nodes directly to child shards inside the cluster). `elkjs` provides first-class **hierarchical/compound layered graph layout** (`elk.hierarchyHandling: INCLUDE_CHILDREN`), computing non-overlapping group bounds, relative child coordinates, and clean `LR` / `TB` data-flow alignment.

### Trade-Offs of `elkjs`
* **Pros:**
  * **True compound-graph support (`INCLUDE_CHILDREN`):** Places child nodes inside parent containers, sizes group bounding boxes accurately, and routes cross-boundary edges cleanly.
  * High-quality Sugiyama-style `layered` layout supporting both `LR` (Left-to-Right) and `TB` (Top-to-Bottom) directions.
  * Deterministic spacing controls that snap cleanly onto our 20px grid.
* **Cons:**
  * **Large bundle footprint** (~1.4MB uncompressed / ~400KB+ gzipped, compiled from Java via GWT). This can be mitigated via dynamic `import('elkjs')` lazy-loading so it only loads when Auto-Layout is triggered or a layout-less YAML is opened.
  * Asynchronous API (`await elk.layout(...)`) and verbose ELK configuration keys.

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **Dagre (`@dagrejs/dagre`)** | Much smaller (~30KB), synchronous API, simple setup, common in basic React Flow examples. | **Largely unmaintained** and notoriously buggy with **compound graphs** (parent/child groups with cross-boundary edges frequently cause overlapping nodes, broken group bounds, or runtime errors). | Nested groups (*Sharded DB Cluster*) are a core feature; Dagre breaks down precisely on compound hierarchies. |
| **D3-Force (Force-directed layout)** | Lightweight and organic for undirected network graphs. | No directional flow (`LR`/`TB`), poor determinism for structured architectures, and no concept of rectangular nested containers. | Distributed system diagrams require clear directional request flow, not force-simulated clusters. |
| **Custom layout algorithm** | Zero external dependencies and tailored behavior. | Layered graph layout with edge-crossing minimization and hierarchical containers is a deep algorithmic domain. | High engineering cost and risk compared to a proven layout engine. |

> **Summary:** `elkjs` is selected over Dagre because reliable compound-group layout (`INCLUDE_CHILDREN`) is non-negotiable for nested clusters, accepting a larger (lazy-loadable) bundle in exchange for accurate hierarchical layout.

---

## 7. 60fps Packet Animation — Dedicated `<PacketOverlay />` (`requestAnimationFrame` + Mutable Ref)

### Why It Was Chosen
In Simulate mode, up to **100 color-coded packets** move along edges — reflecting protocol color (HTTP/Cache emerald, SQL sky blue, Async violet), live error ratio (proportional rose-red error packets), simulation speed (`0.25x–4x`), and target congestion backpressure. Rather than driving 60Hz position updates through React state, the 10Hz simulator writes edge flow rates into a mutable ref (`simulationFlowRef.current`), and a single `requestAnimationFrame` loop inside `<PacketOverlay />` renders packet movement with **zero React re-renders per frame**. When paused or in Design mode, the RAF loop stops completely (0% idle CPU).

### Trade-Offs of `<PacketOverlay />` (RAF + Mutable Ref)
* **Pros:**
  * **Sustained 60fps:** Bypasses React Virtual DOM diffing and Zustand notifications entirely on animation frames.
  * Full visual fidelity: per-edge error-ratio packet coloring, logarithmic rate-sampling capped at 100 simultaneous packets, and congestion speed modulation.
  * Zero CPU overhead when paused or editing.
* **Cons:**
  * Imperative rendering code alongside declarative React components requires careful lifecycle cleanup.
  * Must manually stay aligned with React Flow's viewport transform (`x, y, zoom`) and rendered edge paths.

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **React Flow `animated: true` (CSS `stroke-dashoffset`)** | Trivial one-line setup; GPU-composited. | Only animates a uniform dashed line — cannot mix normal and error packets on the same edge, modulate density logarithmically by RPS, or reflect backpressure velocity cleanly. | Too visually limited to convey throughput, protocol type, and error ratios simultaneously. |
| **Packet positions in React / Zustand state (60Hz)** | Fully declarative React code. | Updating up to 100 packet coordinates 60 times per second causes thousands of reconciliations/sec, GC pressure, and frame drops on complex diagrams. | Directly undermines the 60fps performance target at 80 nodes / 150 edges. |
| **PixiJS / Three.js (WebGL)** | Handles tens of thousands of particles at high frame rates. | Heavy dependency and WebGL context overhead for drawing at most 100 simple circles. | Unnecessary complexity when a lightweight 2D Canvas/SVG overlay renders 100 packets in <0.5ms per frame. |

> **Summary:** Decoupling 60fps packet animation from React via a mutable ref and `requestAnimationFrame` avoids reconciliation bottlenecks while enabling richer traffic visuals than CSS dashed strokes without WebGL overhead.

---

## 8. Client-Side Image Export — `html-to-image`

### Why It Was Chosen
Users need crisp **PNG and SVG** exports for RFCs, Pull Requests, and slide decks — generated **100% locally in the browser** with no backend screenshot service. Because React Flow nodes are HTML/Tailwind DOM elements, `html-to-image` serializes the DOM subtree using SVG `<foreignObject>`, producing both SVG and high-DPI PNG outputs directly on the client.

### Trade-Offs of `html-to-image`
* **Pros:**
  * Supports **both PNG and SVG** export from the same DOM tree.
  * Delegates CSS layout and rendering to the **browser's native engine** via `<foreignObject>`, handling modern Tailwind v4 styling, flexbox/grid, borders, and locally bundled fonts faithfully.
  * 100% client-side, lightweight, and recommended in React Flow's official export guide.
* **Cons:**
  * Minor cross-browser quirks with SVG `<foreignObject>` (particularly in Safari if fonts or assets are cross-origin — largely mitigated here because all fonts and SVGs are self-hosted on the same origin).
  * Exported SVGs wrap HTML in `<foreignObject>`, which renders accurately in browsers and modern viewers but has limited editing support in legacy vector editors.

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **`html2canvas`** | Well-known; draws directly onto an HTML5 `<canvas>` without `<foreignObject>`. | **Re-implements a CSS rendering engine in JS:** Frequently breaks or misrenders modern CSS features (e.g., Tailwind v4 `oklch()` colors, complex shadows/flex rules) and **cannot export SVG**. | Poor compatibility with modern Tailwind v4 CSS and no SVG output. |
| **Server-side Playwright / Puppeteer** | Pixel-accurate screenshots and PDFs in headless Chromium. | Requires a backend server and transmitting user diagrams over the network. | Violates the 100% client-side / zero-network privacy invariant. |

> **Summary:** `html-to-image` supports both PNG and SVG 100% client-side and relies on the browser's own CSS engine rather than `html2canvas`'s incomplete JS renderer.

---

## 9. URL-Hash Sharing — `lz-string`

### Why It Was Chosen
Shareable links (`#design=<compressed>`) must work **without a backend or database**. Storing the diagram in `window.location.hash` guarantees browsers never transmit the architecture payload in HTTP requests. Because raw YAML is verbose for a URL, `lz-string` compresses it synchronously into compact, URL-safe characters.

### Trade-Offs of `lz-string`
* **Pros:**
  * Tiny footprint (~4KB), zero dependencies, synchronous API (simplifies boot-time hash decoding).
  * Built-in `compressToEncodedURIComponent()` avoids extra `%`-escaping bloat.
  * Typically shrinks repetitive YAML/JSON payloads by **60–75%**.
* **Cons:**
  * Lower compression ratio than Deflate/Gzip or Brotli on large payloads.
  * Very large diagrams can still produce long URLs that some chat apps or legacy clients may truncate.

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **Plain Base64 (`btoa` / `TextEncoder`)** | Built-in, 0KB bundle. | **Expands payload size by ~33%** instead of shrinking it, making URLs impractically long. | No compression; worsens URL length. |
| **`fflate` / `pako` (Deflate) + Base64URL** | Higher compression ratio and faster on large binary/text buffers. | Extra encoding glue (UTF-8 → `Uint8Array` → Deflate → Base64URL and reverse) and slightly larger footprint (`pako`); marginal savings for typical 2–15KB YAML files. | `lz-string` provides a single minimal, synchronous URL-safe utility; `fflate` remains a straightforward future upgrade if typical diagrams ever exceed ~50KB. |
| **Native `CompressionStream` (`deflate-raw`)** | 0KB bundle, strong deflate compression. | Asynchronous stream pipeline plus manual Base64URL conversion adds boilerplate for small boot-time strings. | Synchronous boot-time parsing with `lz-string` is simpler and more compact for small YAML documents. |
| **Backend URL Shortener / Database** | Short, clean URLs (`/d/abc123`). | Requires hosting, database storage, and uploading sensitive user architectures to a server. | Violates zero-backend and zero-network privacy invariants. |

> **Summary:** `lz-string` enables zero-backend, privacy-preserving `#hash` sharing in ~4KB with synchronous URL-safe compression that beats plain Base64 by ~70% in final URL length.

---

## 10. Self-Hosted Fonts — `@fontsource-variable/inter` & `@fontsource-variable/jetbrains-mono`

### Why It Was Chosen
The dark IDE aesthetic pairs `Inter` (UI labels) with `JetBrains Mono` (YAML editor, metrics, routes, and IDs). Loading fonts from Google Fonts CDN violates `connect-src 'none'`, leaks client IP addresses to a third party, and breaks offline usage. `@fontsource-variable/*` bundles `.woff2` variable fonts directly into Vite's static output.

### Trade-Offs of `@fontsource-variable/*`
* **Pros:**
  * **Zero external requests:** Served strictly from `'self'` and precached offline by the PWA Service Worker.
  * **Variable fonts:** A single font file covers all needed weights (400–700) instead of shipping multiple static weight files.
  * Pre-configured `unicode-range` subsetting via npm so browsers only load the Latin subset.
* **Cons:**
  * Adds ~50–150KB of static font assets to the local bundle and PWA precache compared to system fonts.

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **Google Fonts CDN** | One-line `<link>` setup; excluded from app bundle. | External network dependency, GDPR/IP privacy concern, breaks offline usage, and blocked by strict CSP. | Directly conflicts with zero-network privacy and offline PWA goals. |
| **System Fonts (`system-ui`, `monospace`)** | 0KB overhead; instant rendering. | Inconsistent typography and character metrics across Windows (`Segoe UI`/`Consolas`), macOS (`SF Pro`/`Menlo`), and Linux — causing uneven wrapping in compact data cards. | Consistent monospace alignment and crisp IDE aesthetics justify the modest self-hosted font payload. |
| **Manual `.woff2` files + custom `@font-face`** | Full manual control. | Extra maintenance for `font-display`, weight ranges, and subsetting. | Fontsource automates best-practice font bundling cleanly via standard Vite CSS imports. |

> **Summary:** Self-hosted `@fontsource-variable` packages preserve consistent cross-OS IDE typography while strictly satisfying zero-network CSP and offline PWA requirements.

---

## 11. Local File I/O — File System Access API + Progressive Fallback

### Why It Was Chosen
SysDesign.io promotes a **1-file Git-friendly workflow** where `.sysdesign.yaml` lives next to source code. Standard browser downloads create cluttered duplicates (`system (1).yaml`, `system (2).yaml`) in `Downloads/`. Using feature-detected **File System Access API** (`showOpenFilePicker` / `showSaveFilePicker`) gives Chromium users native in-place `Ctrl+S` saving directly to their repo file, while Firefox and Safari gracefully fall back to `<input type="file">` and Blob downloads backed by `localStorage` draft recovery.

### Trade-Offs of File System Access API + Fallback
* **Pros:**
  * True desktop-like in-place `Ctrl+S` save workflow on Chromium browsers.
  * Native Web API (0KB dependency) with explicit user permission per file handle.
  * Progressive enhancement guarantees full compatibility across Firefox and Safari.
* **Cons:**
  * Not universally supported: Firefox and Safari do not expose arbitrary local disk write handles.
  * Requires maintaining and testing two save/open code paths (in-place handle vs. download/upload fallback).

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **Only `<input type="file">` + `<a download>`** | Uniform implementation across all browsers; simpler code. | Poor workflow for iterative editing — every save produces a duplicate file in `Downloads/` instead of updating the file in a Git repository. | Degrades the core local 1-file developer workflow on Chromium (majority desktop browser share). |
| **OPFS (Origin Private File System) / IndexedDB** | Broad cross-browser support (including Safari/Firefox) and high capacity. | Files are trapped inside the browser's opaque origin sandbox — invisible to Git, VS Code, or OS file managers. | Suitable for internal drafts (`localStorage`), not for user-owned `.sysdesign.yaml` files tracked in Git. |
| **Electron / Tauri Desktop App** | Unrestricted native filesystem access across all OSes. | Requires downloading and installing a native binary; loses instant zero-friction browser access and URL-hash sharing. | A browser-first PWA with File System Access API delivers most of the desktop ergonomics without installation friction. |

> **Summary:** Feature-detecting the File System Access API delivers true in-place `Ctrl+S` saves for Git workflows on Chromium while preserving universal cross-browser support via progressive fallback.

---

## 12. Offline PWA — `vite-plugin-pwa` (Workbox)

### Why It Was Chosen
A local-first tool with zero backend dependencies should continue working seamlessly offline or in air-gapped environments. `vite-plugin-pwa` wraps Google's Workbox to auto-generate a Service Worker and precache manifest covering all Vite-hashed JS, CSS, font, and icon assets at build time.

### Trade-Offs of `vite-plugin-pwa` (Workbox)
* **Pros:**
  * Automatically precaches Vite's content-hashed build artifacts, eliminating manual asset-list drift.
  * Enables standalone desktop installation (PWA) without Electron packaging overhead.
  * Battle-tested cache versioning and cleanup via Workbox.
* **Cons:**
  * Service Worker update lifecycles (`registerType`) require care to avoid serving stale app versions after deployments.
  * Adds build configuration and PWA manifest/icon maintenance.

### Alternatives Considered

| Alternative | Pros | Cons | Why Not Chosen |
| --- | --- | --- | --- |
| **Hand-written Service Worker (`sw.js`)** | Zero plugin dependencies; full manual control. | Error-prone cache invalidation, manual hashed-asset injection, and subtle update-lifecycle edge cases. | Workbox eliminates a well-known class of Service Worker caching bugs automatically. |
| **No PWA (HTTP browser cache only)** | Zero Service Worker complexity. | Unreliable offline reloads and no standalone installable app experience. | Full offline capability directly reinforces the local-first architecture. |

> **Summary:** `vite-plugin-pwa` (Workbox) automates safe precaching of hashed Vite bundles for reliable offline usage without the maintenance hazards of a hand-rolled Service Worker.

---

## 13. Decision Summary Matrix

| Layer / Choice | Primary Alternative(s) | Decisive Reason |
| --- | --- | --- |
| **React Flow (`@xyflow/react`)** | Cytoscape/Sigma, GoJS, D3, Konva | Rich HTML/Tailwind component cards + native `parentId` compound grouping for 10–80 nodes. |
| **Zustand** | React Context, Redux Toolkit, Jotai | Granular selectors prevent 10Hz full-canvas re-renders; direct `getState()` access outside React; minimal boilerplate. |
| **CodeMirror 6** | Monaco Editor, Ace, `<textarea>` | ~150KB modular footprint, zero Web Worker/CSP friction, and clean `@codemirror/lint` API for sidebar YAML editing. |
| **`yaml` v2 (AST/CST)** | `js-yaml`, JSON, TOML | Comment-preserving in-place AST patching (`parseDocument()`), YAML 1.2 compliance, and exact line/col error diagnostics. |
| **`elkjs`** | Dagre, D3-Force, Custom | First-class hierarchical/compound graph layout (`INCLUDE_CHILDREN`) where Dagre breaks on nested groups. |
| **RAF + Mutable Ref Overlay** | React/Zustand 60Hz state, CSS dashes, WebGL | 0 React re-renders at 60fps for up to 100 color-coded error/protocol packets with 0% idle CPU on pause. |
| **`html-to-image`** | `html2canvas`, Server Puppeteer | 100% client-side PNG **and** SVG export using the browser's native CSS engine (handles modern Tailwind v4 cleanly). |
| **`lz-string`** | Plain Base64, `fflate`, Backend shortener | ~4KB synchronous URL-safe compression (~60–75% smaller than raw YAML) for zero-backend `#hash` sharing. |
| **`@fontsource-variable/*`** | Google Fonts CDN, System fonts | Zero external network requests (`connect-src 'none'`), offline PWA support, and consistent cross-OS monospace alignment. |
| **File System Access API + Fallback** | Download-only, OPFS, Electron/Tauri | In-place `Ctrl+S` directly into Git repositories on Chromium with seamless Firefox/Safari fallback. |
| **`vite-plugin-pwa` (Workbox)** | Hand-written `sw.js`, HTTP cache only | Automated, bug-resistant precaching of Vite-hashed assets for reliable offline operation. |
