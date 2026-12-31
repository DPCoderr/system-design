# AGENTS.md — Coding Agent Guide for SysDesign.io

**SysDesign.io** is a 100% client-side, privacy-first interactive System Design web app (React 19 + TypeScript + Vite + React Flow + Zustand + Tailwind CSS v4 + CodeMirror 6 + `yaml` v2 + Zod + `elkjs`).

---

## Authoritative Specifications (Read Before Implementing)

| Document | Scope |
| --- | --- |
| [docs/PRD.md](docs/PRD.md) | Product goals, MVP scope, explicit non-goals, user stories & acceptance criteria |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Tech stack, folder structure, Zustand/RAF data flow, CSP & privacy invariants |
| [docs/SCHEMA.md](docs/SCHEMA.md) | `.sysdesign.yaml` v1.0 schema, 10 component configs, validation, two-way sync & Auto-Layout |
| [docs/SIMULATION_SPEC.md](docs/SIMULATION_SPEC.md) | 10Hz tick solver, cycle-guard, component math, chaos states, Beginner Guide rules & packet animation |
| [docs/UI_UX_SPEC.md](docs/UI_UX_SPEC.md) | Dark theme tokens, layout zones, Design vs. Simulate modes, card tables, shortcuts & 5 templates |
| [docs/TECH_DECISIONS.md](docs/TECH_DECISIONS.md) | Tooling rationale, trade-offs, and evaluated alternatives |
| [docs/TASKS.md](docs/TASKS.md) | Sequential milestones (`M1`–`M8`), resolved decisions, subagent plan & Definition of Done |

---

## Non-Negotiable Invariants

1. **Zero-Network Privacy:** Never add `fetch`, `XMLHttpRequest`, analytics, Google Fonts, or CDN links. Production HTML must enforce `connect-src 'none'`. All fonts and icons are bundled locally.
2. **Pure Simulation Engine (`src/engine/`):** Zero React, DOM, or browser imports inside `src/engine/`. Every tick must be deterministic, `O(V + E)` with cycle-guard, and never produce `NaN` or `Infinity`.
3. **60fps Packet Animation:** Never store animated packet positions in React or Zustand state. `<PacketOverlay />` runs a `requestAnimationFrame` loop reading edge flow metrics from a mutable ref and caps simultaneous packets at `100`.
4. **Comment-Preserving Two-Way Sync:** Patch YAML via `yaml` v2 AST (`parseDocument`) so user `# comments` survive visual canvas edits. Snap all persisted `layout` coordinates/sizes to multiples of `20`. On YAML syntax/schema errors, keep the canvas on the *Last Known Good State*.
5. **Single Schema Source:** All TypeScript types for the `.sysdesign.yaml` document must be inferred from Zod schemas in `src/schema/validators.ts`.
6. **UI Copy Language:** All user-facing UI labels, tooltips, templates, and Beginner Guide insights must be in **English**.

---

## Commands

```bash
npm run dev        # Start Vite dev server
npm run build      # Production build (injects strict CSP + PWA precache)
npm run typecheck  # tsc --noEmit (strict mode)
npm run lint       # ESLint check
npm run test       # Vitest unit tests (schema, yamlSync, autoLayout, engine, insights)
npm run test:e2e   # Playwright end-to-end tests (includes zero-network privacy audit)
```

---

## Agent Execution & Context Isolation Protocol

- **One Milestone per Chat:** Run each milestone (`M2` through `M8`) in a fresh chat so context stays focused. Read only the relevant spec sections and existing files for the active milestone.
- **Branch, Issue, and PR Workflow:** Never commit milestone work directly to `main`.
  1. Start from an up-to-date `main` and create a feature branch per milestone (for example, `feat/m2-schema-yaml-layout`).
  2. Make clean commits per ticket (for example, `feat(m2): add Zod schema and defaults for all 10 components`).
  3. After all Definition of Done checks and the Verification Gate pass, push the branch and open a GitHub Pull Request with `gh pr create` that links the milestone issue (`Closes #<issue-number>`).
  4. Stop after opening the PR so the user can review and merge on GitHub before starting the next milestone in a new chat.
- **PR, Docs, and Comment Writing Style (`unslop` + Junior-Friendly PR Format):** Apply the rules in [.agents/skills/unslop/SKILL.md](.agents/skills/unslop/SKILL.md) to all PR descriptions, GitHub issues, documentation edits, and code comments to keep prose plain and direct. Follow [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md) for every PR description, written in clear English that a junior developer can review without memorizing the specs (briefly define technical terms on first use):
  - **Summary:** Plain-English overview of what the PR adds and why.
  - **Tools and libraries used:** Table explaining which libraries or patterns were used and where.
  - **Review priority guide:** Use colored GitHub Alert blocks to separate risk levels: `> [!CAUTION]` (red) for critical invariants that must be 100% right, `> [!WARNING]` (yellow/orange) for important functional behavior, and `> [!NOTE]` (blue) for lower-priority context or temporary placeholders.
  - **Edge cases and coverage:** Table listing each edge case, what could go wrong, how it is handled, test evidence, priority (`🔴 Critical`, `🟠 Important`, `🔵 Low`), and status (`✅ Covered`, `⚠️ Partial`, `⏳ Deferred`), followed by a `> [!TIP]` (green) summary confirming whether all in-scope edge cases are met. Functional status indicators (`🔴`, `🟠`, `🔵`, `✅`, `⚠️`, `⏳`) are explicitly allowed in PR tables as an exception to `unslop` rule 18.
  - **What changed & Verification:** Grouped module overview plus exact verification commands and pass counts.
- **Subagent Model & Boundaries:** Subagents inherit the active model (`Model: "inherit"`). Only launch subagents (max **1–2 in parallel**) for strictly disjoint files/directories *after* shared TypeScript contracts are in place (see `docs/TASKS.md`). Never allow two agents to modify the same file concurrently.
- **Follow `docs/TASKS.md` sequentially** (`M1` to `M8`). Complete and verify every task's Definition of Done before opening the milestone PR.

---

## Clean Code & Anti-Spaghetti Standards

1. **Strict Layer Boundaries (No Cross-Layer Leakage):**
   - `src/engine/` — Pure TypeScript only (zero React, DOM, Zustand, or React Flow imports).
   - `src/schema/` — Pure Zod schemas, `yaml` v2 AST sync, and JSON helpers (zero React/UI imports).
   - `src/layout/` — Pure `elkjs` layout logic (lazy-loaded via dynamic `import('elkjs')`; zero React/Zustand imports).
   - `src/io/` — Pure browser I/O adapters (File System Access API, `localStorage`, `lz-string`, `html-to-image`; zero UI components).
   - `src/store/` — Zustand stores orchestrating `schema/`, `engine/`, `layout/`, and `io/`.
   - `src/components/` — Presentation & user interaction only. Never embed simulation math, YAML AST manipulation, or graph algorithms inside React components.
2. **Small, Focused Modules (No God Files):**
   - Keep components and modules small and single-purpose (aim for ≤200 lines per file; decompose large cards, inspectors, or editors into cohesive subcomponents and shared helpers).
   - Avoid duplicating component-type logic: centralize metadata/defaults in `src/schema/defaults.ts` and shared card chrome in a base card wrapper.
   - Prefer shallow control flow with early returns over deep nesting (>3 levels).
3. **Strict TypeScript Discipline:**
   - No `any`, no `@ts-ignore`/`@ts-expect-error` without an explicit reason, and no unsafe non-null assertions (`!`) on parsed or user-supplied data.
   - Use exhaustive `switch` checks across all 10 `ComponentType` variants so missing cases fail at compile time.
4. **Granular Zustand Selectors:** Subscribe components to individual slices (e.g., `useSimulationStore((s) => s.nodeMetrics[id])`) — never subscribe cards to the entire simulation snapshot.
5. **Component Scope & Design Tokens:** Implement only the 10 built-in component types (`client`, `load_balancer`, `api_gateway`, `cache`, `message_queue`, `microservice`, `database`, `database_shard`, `cdn`, `blob_storage`) plus `groups`. Use Tailwind v4 theme tokens from `docs/UI_UX_SPEC.md` rather than scattered hardcoded hex values.
6. **Zero Dead Code:** No commented-out code blocks, unused exports, or `console.log` statements in `src/`.
7. **Verification Gate:** Before committing or marking any task complete, run:
   ```bash
   npm run typecheck && npm run lint && npm run test
   ```
