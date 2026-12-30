# SysDesign.io — UI / UX Specification

> **Theme:** Dark-First IDE Aesthetic (inspired by modern developer tools)  
> **Language:** English  
> **Target Viewport:** Desktop-first (`>= 1024px`)

---

## 1. Visual Design System

| Token | Value | Usage |
| --- | --- | --- |
| `--bg-canvas` | `#0b101b` | Dotted grid canvas background (`20px` dot spacing, `#1e293b` dots) |
| `--bg-surface` | `#111827` | Sidebar, top bar, Inspector drawer |
| `--bg-card` | `#172033` | Component cards, template cards |
| `--border-subtle` | `#263248` | Default card & panel borders (`1px solid`) |
| `--text-primary` | `#f1f5f9` | Titles, primary metrics (`Inter`) |
| `--text-secondary` | `#94a3b8` | Subtitles, table headers, helper text |
| `--font-mono` | `JetBrains Mono` | YAML code editor, RPS/latency numbers, routes, IDs |
| `--status-healthy` | `#10b981` | Healthy glow, live indicator, cache hits |
| `--status-warning` | `#f59e0b` | Load `75%–95%`, elevated error rate, code warnings |
| `--status-critical` | `#f43f5e` | Load `>= 95%`, node down, syntax errors |
| `--accent-blue` | `#3b82f6` | Selected node border, active tabs, primary actions |
| `--accent-purple` | `#8b5cf6` | Async / Message Queue connections & packets |

---

## 2. Application Layout

```text
┌──────────────────────────────────────────────────────────────────────────────┐
│ TOP BAR: [Logo SysDesign.io] [File status] [Templates] | [Design | Simulate] │
│          (Simulate controls when active) | [Auto-Layout] [Export] [Save/Open]│
├──────────────────┬───────────────────────────────────────┬───────────────────┤
│ LEFT SIDEBAR     │                                       │ RIGHT INSPECTOR   │
│ (280px–420px,    │          INTERACTIVE CANVAS           │ (300px, contextual│
│  resizable)      │      (React Flow + PacketOverlay)     │  opens ONLY when  │
│                  │                                       │  item selected)   │
│ [Components|Code]│                                       │                   │
│                  │                                       │ - Label & Type    │
│ • Palette grid   │                                       │ - Typed Config    │
│   OR             │   ┌───────────────────────────────┐   │ - Notes           │
│ • CodeMirror 6   │   │  Floating Bottom Metrics Bar  │   │ - Delete / Chaos  │
│   YAML editor    │   │  [Sparklines+KPIs][Beg.Guide] │   │                   │
└──────────────────┴───────────────────────────────────────┴───────────────────┘
```

### Top Header Bar
- **Left:** Brand mark (`SysDesign.io`), active filename + dirty indicator (`e_commerce_system.sysdesign.yaml (Saved)` / `(Unsaved)`), **Templates** button, and compact privacy shield badge (`100% Local`).
- **Center:** Segmented mode switcher: **`Design`** | **`Simulate (Live)`**.
  - When in **Simulate** mode, reveal inline controls: `Play/Pause`, `Speed` (`0.25x–4x`), `Traffic` slider (`0–20k req/s`), `Failure Rate` slider (`0–50%`), and `Spike (3x)` button.
- **Right:** `Auto-Layout`, `Export` dropdown (`Export PNG`, `Export SVG`, `Export JSON`, `Copy Shareable Link`), `Save` (`Ctrl+S`), and `Open` (accepts `.yaml`/`.yml`/`.json`).

### Left Sidebar (Collapsible & Resizable)
- **Tab 1 — Components:**
  - Compact green privacy callout: *"Drag & drop onto canvas. 100% private, zero server storage."*
  - 2-column drag palette for all **10 component types** + **`Group / Cluster`** container.
  - Hovering any palette item (when Beginner tooltips are enabled) shows a 1-sentence plain-English explanation of what the component does.
- **Tab 2 — Code (YAML):**
  - Banner: *"Real-time two-way sync with canvas"* + `Copy YAML` button.
  - Full-height **CodeMirror 6** editor with YAML syntax highlighting, line numbers, and inline error/warning squiggles.
  - Bottom status footer: `6 nodes, 7 edges · Valid YAML` (green) OR `Syntax error on line 14: ...` (red, with clickable jump-to-line).

### Contextual Right Inspector (300px)
- **Closed by default** so the canvas stays uncluttered (matching mockups).
- Opens automatically when a **node**, **edge**, or **group** is selected; closes via `×` or clicking empty canvas (`Esc`).
- **Node selected:** Editable `Label`, read-only `id` & `type`, structured typed inputs for that component's `config` (e.g., routes list for API Gateway, topics list for Message Queue, hit-rate slider for Cache, skew slider for Shard), `Group` assignment dropdown, and `Notes` textarea.
- **Edge selected:** Editable `Label`, `Protocol` dropdown (`http | grpc | async | sql | cache | cdn`), and `Weight` input.
- **Group selected:** Editable `Label`, `Color` swatch picker, and `Notes`.

### Floating Bottom Bar (Simulate Mode Only)
Positioned centered at bottom of canvas (matching Mockup 1):
1. **Live Simulation Metrics Panel:**
   - Two compact SVG rolling sparklines (Throughput & Latency over last 60s).
   - 4 crisp KPI readouts: `Throughput (rps)`, `Avg Latency (ms)`, `Queue Depth (msgs)`, `Error Rate (%)`.
2. **Beginner Guide Callout (optional, side-by-side):**
   - Lightbulb icon + single live insight sentence from `src/engine/insights.ts`.
   - `×` close button hides it and persists `beginnerGuideEnabled: false` in `localStorage` (re-enable anytime via a tiny `💡 Guide` toggle in the bottom corner or toolbar).

---

## 3. Component Cards — Visual & Table Layouts

Every card shows a clean header (icon + label, double-click to rename) and handles (`left` target, `right` source; `top`/`bottom` supported in `TB` layout). In **Simulate** mode, cards display a semantic border glow (`healthy`/`warning`/`critical`/`down`), a compact live badge underneath, and a subtle hover action button (`⚡ Fault`: cycles `Healthy → Degraded → Down`).

| Component | Card Body Content (Design & Simulate) | Live Badge / Visual Indicator |
| --- | --- | --- |
| `client` | Compact icon card (`Monitor` + `Smartphone`) + label | `{rps} req/s` |
| `load_balancer` | Key-value row: `Algorithm` (`Round Robin` / `Weighted` / `Least Conn`) | `{rps} req/s · {lat}ms` |
| `api_gateway` | Mini routing table (`Path` \| `Target`) showing up to 3 routes (`+N more`) + `Rate Limit` | `{lat}ms` (amber/red if rate-limiting) |
| `cache` | Key-value row: `Policy` (`LRU`/`LFU`/`TTL`) + pill badge `Hit: {hitRate}%` | `Hit: {hitPct}%, {lat}ms` |
| `message_queue` | Vertical/tall card listing `Topics` + **live buffer bar/dot matrix** filling proportionally to `queueDepth / maxQueueDepth` | `{depth} / {max} msgs` |
| `microservice` | Key-value row: `Instances` (`3x`) + `Cap` (`1.8k rps`) | `{rps} rps · {lat}ms` |
| `database` | Key-value row: `Engine` (`PostgreSQL`), `Replication` badge, mini Read/Write bar | `R:{read} / W:{write} rps` |
| `database_shard` | Compact 3-column table (`Key Range` \| `Read` \| `Write`) + bottom `Throughput: {rps} rps` row (matches Mockup 1) | Utilization bar (amber/red on hot shard) |
| `cdn` | Key-value row: `Edge Hit` (`90%`) | `Edge: {hitPct}%, {lat}ms` |
| `blob_storage` | Key-value row: `Tier` (`Hot`/`Cool`/`Archive`) | `{rps} rps · {lat}ms` |
| `Group / Cluster` | Dashed container border (`1px dashed`), subtle tinted header pill (`Sharded DB Cluster`), resizable bounds | None (container only) |

---

## 4. Design Mode vs. Simulate Mode Behavior

| Capability | Design / Edit Mode | Simulate (Live) Mode |
| --- | --- | --- |
| Drag / connect / delete nodes | Enabled | Locked (prevents accidental edits while testing chaos; pan/zoom stays enabled) |
| Edit YAML in Code tab | Enabled | Read-only (or clicking "Edit" prompts switch back to Design mode) |
| Click node | Opens right Inspector to edit config | Selects node + shows live metrics breakdown & Chaos (`Healthy`/`Degraded`/`Down`) buttons |
| Hover node | Shows connection handles | Shows quick `Kill / Degrade` chaos toggle button |
| Bottom Metrics & Beginner Guide | Hidden (clean canvas for docs/slides) | Visible |

---

## 5. Ergonomics & Keyboard Shortcuts

- **Canvas Helpers:** 20px snap-to-grid, box multi-select (`Shift + Drag`), collapsible **Minimap** (bottom-right), zoom controls (`+`, `-`, `Fit`).
- **Keyboard Shortcuts (disabled when focus is inside CodeMirror or text inputs):**
  - `Ctrl/Cmd + S`: Save local file
  - `Ctrl/Cmd + Z` / `Ctrl/Cmd + Shift + Z` (or `Ctrl + Y`): Undo / Redo
  - `Ctrl/Cmd + C` / `Ctrl/Cmd + V` / `Ctrl/Cmd + D`: Copy / Paste / Duplicate selected nodes
  - `Delete` / `Backspace`: Delete selected nodes, edges, or groups
  - `Space`: Play / Pause (when in Simulate mode)
  - `F`: Zoom to fit all nodes
  - `Ctrl/Cmd + Shift + L`: Run Auto-Layout
  - `M`: Toggle Design ↔ Simulate mode
  - `Escape`: Deselect all & close Inspector / active modal

---

## 6. Built-in Templates (5 Presets)

Accessible via the **Templates** modal (confirming if current document has unsaved changes):
1. **E-Commerce Event-Driven (Default on first launch):** Clients → Nginx LB → API Gateway → Redis Cache + Order & Payment Microservices → Kafka Event Broker → Sharded DB Cluster (3 Shards).
2. **URL Shortener (Read-Heavy):** Clients → CDN → Load Balancer → URL Microservice → Redis Cache (95% hit rate) → PostgreSQL (Read Replica).
3. **API Gateway + Rate Limiting:** Clients → Load Balancer → API Gateway (strict 3,000 rps limit) → Auth, Billing & Search Microservices → PostgreSQL.
4. **Async Video/Job Processing:** Clients → API Gateway → Upload Service → Blob Storage + Kafka Queue → Worker Microservice (bottlenecked consumer) → Database.
5. **Blank Canvas:** Empty workspace ready for drag-and-drop or YAML authoring.
