# SysDesign.io — 1-File Schema & Two-Way Sync Specification

> **Primary Format:** `.sysdesign.yaml` (YAML 1.2, UTF-8, `# comments` preserved)  
> **Secondary Format:** `.sysdesign.json` (lossless conversion of the same data structure, without comments)  
> **Schema Version:** `"1.0"`

---

## 1. Design Principles

1. **Human-Readable & Diff-Friendly:** Semantic architecture (`system`, `groups`, `nodes`, `connections`) lives at the top of the file; visual coordinates live in an optional `layout:` section at the bottom.
2. **Minimal Required Fields:** Hand-authoring a node in the Code tab requires only `id`, `type`, and `label`. Every config property has a strict, sensible default.
3. **20px Grid Snapping:** All persisted coordinates (`x`, `y`, `width`, `height`) are rounded to multiples of `20` to prevent noisy 1px Git diffs.
4. **Comment Preservation:** Canvas mutations patch the `yaml` v2 Document AST (`parseDocument`) rather than regenerating YAML from scratch, keeping user `# comments` and key order intact.

---

## 2. Top-Level Schema Structure

```yaml
version: "1.0"                    # Required. Semver major.minor string.
system:                           # Required.
  name: "E-Commerce Platform"     # Required, non-empty string (max 80 chars).
  description: "Event-driven..."  # Optional string (max 500 chars).

simulation:                       # Optional. Default slider values on load.
  trafficRps: 2450                # Number, 0..20000 (default: 1000)
  speed: 1.0                      # Enum: 0.25 | 0.5 | 1 | 2 | 4 (default: 1)
  failureRate: 0                  # Number, 0..50 percentage (default: 0)

groups:                           # Optional array of visual containers.
  - id: "db_cluster"              # Required. Pattern: ^[a-z0-9][a-z0-9_-]{0,47}$
    label: "Sharded DB Cluster"   # Required, non-empty string.
    color: "slate"                # Optional: slate | blue | purple | emerald | amber
    notes: "3-shard PostgreSQL"   # Optional string.

nodes:                            # Required array (may be empty for blank canvas).
  - id: "lb"                      # Required. Unique across nodes & groups.
    type: "load_balancer"         # Required. One of the 10 ComponentType enums.
    label: "Load Balancer (Nginx)"# Required, non-empty string.
    group: "db_cluster"           # Optional. Must reference an existing group.id.
    config: {}                    # Optional. Strictly typed per `type` (see §3).
    notes: "TLS termination"      # Optional string.

connections:                      # Required array (may be empty).
  - id: "e_client_lb"             # Optional. Auto-derived as `${from}__${to}` if omitted.
    from: "clients"               # Required. Must reference an existing node.id.
    to: "lb"                      # Required. Must reference an existing node.id (from != to).
    label: "/orders"              # Optional short edge label (max 40 chars).
    protocol: "http"              # Optional: http | grpc | async | sql | cache | cdn
    weight: 1                     # Optional positive number (used by weighted LB/routing).

layout:                           # Optional. Missing entries are auto-placed via elkjs.
  direction: "LR"                 # Optional: LR (default) | TB
  nodes:
    clients: { x: 80, y: 240 }
  groups:
    db_cluster: { x: 960, y: 60, width: 320, height: 520 }
```

---

## 3. Component Types & Typed `config` Schemas

Every field inside `config` is optional in YAML and hydrated with its default during Zod validation.

| `type` | Config Fields & Defaults | Validation Constraints |
| --- | --- | --- |
| `client` | `baseTrafficShare: 1` | `> 0` (relative weight if multiple `client` nodes exist) |
| `load_balancer` | `algorithm: "round_robin"` (`round_robin` \| `weighted` \| `least_connections`), `maxRps: 10000`, `baseLatencyMs: 3` | `maxRps: 1..1000000`, `baseLatencyMs: 0..5000` |
| `api_gateway` | `rateLimitRps: 5000`, `baseLatencyMs: 8`, `routes: []` (`Array<{ path: string, target: string, trafficPct?: number }>`) | `rateLimitRps: 1..1000000`; `target` must match a downstream `node.id` or label |
| `cache` | `hitRate: 0.85`, `maxRps: 15000`, `hitLatencyMs: 1.5`, `missLatencyMs: 12`, `evictionPolicy: "LRU"` (`LRU` \| `LFU` \| `TTL`) | `hitRate: 0..1` |
| `message_queue` | `topics: ["events"]`, `maxQueueDepth: 5000`, `maxThroughputRps: 10000`, `baseLatencyMs: 5`, `retentionSec: 3600` | `maxQueueDepth: 10..1000000`, `topics.length <= 10` |
| `microservice` | `instances: 2`, `maxRpsPerInstance: 1000`, `baseLatencyMs: 15`, `errorRate: 0` | `instances: 1..100`, `errorRate: 0..1` |
| `database` | `engine: "PostgreSQL"`, `maxReadRps: 2000`, `maxWriteRps: 800`, `readWriteRatio: 0.75`, `baseLatencyMs: 12`, `replication: "read_replica"` (`none` \| `read_replica` \| `multi_az`) | `readWriteRatio: 0..1` |
| `database_shard` | `shardKeyRange: "0-33%"`, `maxReadRps: 1200`, `maxWriteRps: 600`, `readWriteRatio: 0.70`, `baseLatencyMs: 10`, `trafficSkew: 1.0` | `trafficSkew: 0.1..5.0` (values `> 1.5` simulate hot shards) |
| `cdn` | `hitRate: 0.90`, `maxRps: 50000`, `edgeLatencyMs: 5`, `originLatencyMs: 40` | `hitRate: 0..1` |
| `blob_storage` | `maxRps: 5000`, `baseLatencyMs: 25`, `storageTier: "hot"` (`hot` \| `cool` \| `archive`) | `maxRps: 1..1000000` |

---

## 4. Complete Valid Example (Default E-Commerce Template)

```yaml
# E-Commerce Event-Driven Architecture
version: "1.0"
system:
  name: "E-Commerce Order System"
  description: "API Gateway with Redis caching, order/payment services, Kafka buffering, and sharded PostgreSQL."

simulation:
  trafficRps: 2450
  speed: 1
  failureRate: 0

groups:
  - id: db_cluster
    label: "Sharded DB Cluster"
    color: slate

nodes:
  - id: clients
    type: client
    label: "Clients / Users"
  - id: lb
    type: load_balancer
    label: "Load Balancer (Nginx)"
    config:
      algorithm: round_robin
      maxRps: 10000
      baseLatencyMs: 2
  - id: gateway
    type: api_gateway
    label: "API Gateway"
    config:
      rateLimitRps: 5000
      baseLatencyMs: 10
      routes:
        - path: "/catalog"
          target: cache
          trafficPct: 40
        - path: "/orders"
          target: order_svc
          trafficPct: 35
        - path: "/payments"
          target: payment_svc
          trafficPct: 25
  - id: cache
    type: cache
    label: "Redis Cache"
    config:
      hitRate: 0.84
      maxRps: 15000
      hitLatencyMs: 1.2
      evictionPolicy: LRU
  - id: order_svc
    type: microservice
    label: "Order Microservice"
    config:
      instances: 3
      maxRpsPerInstance: 600
      baseLatencyMs: 18
  - id: payment_svc
    type: microservice
    label: "Payment Microservice"
    config:
      instances: 2
      maxRpsPerInstance: 500
      baseLatencyMs: 24
  - id: broker
    type: message_queue
    label: "Event Broker (Kafka)"
    config:
      topics: ["orders.created", "payments.settled"]
      maxQueueDepth: 2000
      maxThroughputRps: 8000
      baseLatencyMs: 6
  - id: shard_01
    type: database_shard
    label: "Shard 01"
    group: db_cluster
    config:
      shardKeyRange: "ID 1–1M"
      maxReadRps: 1200
      maxWriteRps: 600
      trafficSkew: 1.0
  - id: shard_02
    type: database_shard
    label: "Shard 02"
    group: db_cluster
    config:
      shardKeyRange: "ID 1M–2M"
      maxReadRps: 1200
      maxWriteRps: 600
      trafficSkew: 1.15
  - id: shard_03
    type: database_shard
    label: "Shard 03"
    group: db_cluster
    config:
      shardKeyRange: "ID 2M–3M"
      maxReadRps: 1200
      maxWriteRps: 600
      trafficSkew: 0.85

connections:
  - from: clients
    to: lb
    protocol: http
  - from: lb
    to: gateway
    protocol: http
  - from: gateway
    to: cache
    protocol: cache
  - from: gateway
    to: order_svc
    protocol: http
  - from: gateway
    to: payment_svc
    protocol: http
  - from: cache
    to: broker
    protocol: async
  - from: order_svc
    to: broker
    protocol: async
  - from: payment_svc
    to: broker
    protocol: async
  - from: broker
    to: shard_01
    protocol: sql
  - from: broker
    to: shard_02
    protocol: sql
  - from: broker
    to: shard_03
    protocol: sql

layout:
  direction: LR
  nodes:
    clients: { x: 40, y: 280 }
    lb: { x: 300, y: 280 }
    gateway: { x: 600, y: 260 }
    cache: { x: 940, y: 100 }
    order_svc: { x: 940, y: 280 }
    payment_svc: { x: 940, y: 460 }
    broker: { x: 1260, y: 220 }
    shard_01: { x: 20, y: 60 }
    shard_02: { x: 20, y: 240 }
    shard_03: { x: 20, y: 420 }
  groups:
    db_cluster: { x: 1560, y: 40, width: 280, height: 580 }
```
*(Note: Child nodes inside a `group` store coordinates **relative** to their parent group's top-left corner, matching React Flow's `parentId` coordinate system.)*

---

## 5. Validation Rules

Validation runs in two stages (both returning structured `{ line, col, message, severity }` diagnostics for CodeMirror):
1. **Syntax Validation:** YAML parser errors (line/column from `yaml` v2 `doc.errors`).
2. **Schema & Referential Integrity (Zod + `superRefine`):**
   - `version` must be `"1.0"` (unknown future major versions display an unsupported-version error).
   - All `node.id` and `group.id` values must be globally unique and match `^[a-z0-9][a-z0-9_-]{0,47}$`.
   - Every `node.group` must reference an existing `group.id`.
   - Every `connection.from` and `connection.to` must reference existing `node.id` values and `from !== to`.
   - Duplicate `(from, to)` edges are flagged as a warning (allowed only if distinct `id`s are set).
   - Cycles are **warnings** (not hard errors) — the simulation engine handles them safely via a cycle-guard, and CodeMirror displays a warning marker.

---

## 6. Two-Way Sync & Auto-Layout Strategy

### Code → Canvas (`onCodeChange`)
1. Debounce editor changes by **300ms**.
2. Parse YAML with `parseDocument(yamlText)` and validate via Zod.
3. **If invalid:** Do **not** mutate the canvas (retain *Last Known Good State*). Show error badge in editor footer (`Syntax error on line X` or `Invalid reference: ...`) and underline the exact line in CodeMirror.
4. **If valid:**
   - Diff against current document; preserve existing `layout` coordinates for nodes that already have them.
   - If new nodes lack `layout.nodes[id]`, compute positions for missing nodes using incremental placement (or `elkjs` if >50% of nodes lack positions) and snap to 20px grid.
   - Update `useDesignStore.document` without overwriting the user's CodeMirror cursor/scroll position.

### Canvas / Inspector → Code (`onVisualMutation`)
1. If CodeMirror currently has an **unresolved syntax error**, show a non-blocking banner in the Code tab: *"Code has syntax errors — canvas edit will overwrite invalid text [Revert Code] [Apply Canvas Change]"* (or block canvas drag while Code tab has active errors if editor is focused; default: preserve safety by prompting before clobbering unparsed text).
2. Otherwise, patch the parsed `yaml` v2 AST in place:
   - Update changed `nodes`, `groups`, `connections`, or `layout` AST nodes.
   - Snap `x`, `y`, `width`, `height` to `Math.round(v / 20) * 20`.
   - Emit updated `yamlSource` with `lineWidth: 100` while preserving `# comments`.

### Auto-Layout (`elkjs`)
- Triggered via the top-bar **Auto-Layout** button (or `Ctrl+Shift+L`), or automatically when loading a YAML file with no `layout` block.
- Uses ELK `layered` algorithm (`elk.direction: RIGHT` for `LR`, `DOWN` for `TB`; `elk.hierarchyHandling: INCLUDE_CHILDREN` for `groups`; node spacing `80px` / `60px` inside groups, layer spacing `140px` or `180px` when edges carry labels).
- All computed positions and group bounding boxes are snapped to 20px grid, written to `layout:`, and pushed as one Undo entry.
