# SysDesign.io — Simulation Engine & Animation Specification

> **Engine Type:** Deterministic Fixed-Step Tick Flow & Queue Simulator (`src/engine/`)  
> **Rule:** Pure TypeScript only — zero React, DOM, or browser API imports.

---

## 1. Execution Model & Global Controls

- **Tick Rate:** `10 Hz` (`TICK_INTERVAL_MS = 100`). Each tick advances simulated time by `dt = 0.1 * speed` seconds.
- **Global Controls:**
  - `isPlaying`: `boolean` (pausing freezes ticks and stops packet RAF loop).
  - `speed`: `0.25 | 0.5 | 1 | 2 | 4` (default `1`).
  - `trafficRps`: `0..20000` (default from YAML `simulation.trafficRps`, else `1000`).
  - `failureRate`: `0..50` percent (injected uniform random-equivalent drop/error ratio `globalErrorFrac = failureRate / 100`).
  - `trafficSpike`: 1-click button applying a `3.0x` multiplier to `trafficRps` for `5.0` simulated seconds (`spikeRemainingSec`).
- **Per-Node Runtime Chaos State (ephemeral, NOT saved to YAML):**
  - `healthy`: `capacityMult = 1.0`, `latencyMult = 1.0`, `extraErrorFrac = 0`.
  - `degraded`: `capacityMult = 0.5`, `latencyMult = 3.0`, `extraErrorFrac = 0.10`.
  - `down`: `capacityMult = 0`, `latencyMult = 0`, `extraErrorFrac = 1.0` (node drops all traffic; upstream LB/Gateway fails over if another healthy target exists).

---

## 2. Graph Traversal & Cycle Guard

Each tick evaluates nodes in deterministic topological order (`O(V + E)`):
1. Build adjacency lists from `document.connections`.
2. Run Kahn's algorithm to compute a topological ordering of `nodes`.
3. **Cycle Guard:** If cycles exist, identify remaining unvisited nodes in `document.nodes` order and mark edges pointing back to an already-evaluated node as `backEdges` (skipped during flow propagation). The tick **always** terminates in a single pass.
4. **Source Injection:** All `client` nodes split `effectiveTraffic = trafficRps * (spikeRemainingSec > 0 ? 3 : 1)` proportionally by `config.baseTrafficShare`. If no `client` node exists, inject `effectiveTraffic` evenly into all nodes with in-degree `0`.

---

## 3. Shared Load-Latency & Status Formulas

For any node with `incomingRps > 0` and `effectiveCapacity > 0`:

- **Utilization:** `u = incomingRps / effectiveCapacity`
- **Processed & Overload Drops:**
  - `processedRps = Math.min(incomingRps, effectiveCapacity)`
  - `overloadDropRps = Math.max(0, incomingRps - effectiveCapacity)`
- **Smooth Congestion Latency (bounded, no `Infinity`/`NaN`):**
  - If `u <= 0.75`: `latencyMs = baseLatency * (1 + 0.35 * u)`
  - If `0.75 < u < 1.0`: `latencyMs = baseLatency * (1.2625 + 3.5 * Math.pow((u - 0.75) / 0.25, 2))`
  - If `u >= 1.0`: `latencyMs = baseLatency * (4.7625 + Math.min(10, (u - 1.0) * 6))`
  - Apply chaos multiplier: `latencyMs *= latencyMult`.
- **Error Rate Calculation:**
  - `componentErrorFrac = clamp(globalErrorFrac + extraErrorFrac + (nodeErrorRate ?? 0), 0, 1)`
  - `errorRps = overloadDropRps + processedRps * componentErrorFrac`
  - `successRps = Math.max(0, incomingRps - errorRps)`
  - `errorRate = incomingRps > 0 ? errorRps / incomingRps : 0`
- **Node Health Status:**
  - `down`: `faultState === "down"`
  - `critical`: `u >= 0.95 || errorRate >= 0.20`
  - `warning`: `u >= 0.75 || errorRate >= 0.05`
  - `healthy`: otherwise

---

## 4. Per-Component Evaluation Rules

| Type | Effective Capacity | Downstream Distribution & Special Behavior |
| --- | --- | --- |
| `client` | Unlimited | Emits its share of `effectiveTraffic` evenly across outgoing edges (or proportional to `connection.weight`). |
| `load_balancer` | `maxRps * capacityMult` | Filters out `down` downstream targets (automatic failover; if all targets are `down`, drops traffic as errors). Distributes `successRps` by `algorithm`: `round_robin` (equal split), `weighted` (`connection.weight`), or `least_connections` (weighted by downstream remaining capacity). |
| `api_gateway` | `rateLimitRps * capacityMult` | Traffic above `rateLimitRps` is rate-limited (`429` counted in `errorRps`). Routes `successRps` using `config.routes` (`trafficPct` normalized across connected targets); unmatched outgoing edges split remaining traffic evenly. Skips `down` targets only if multiple routes share a target; otherwise forwards errors. |
| `cache` | `maxRps * capacityMult` | Splits `successRps` into `hitRps = successRps * hitRate` (served locally at `hitLatencyMs`, does **not** forward downstream) and `missRps = successRps * (1 - hitRate)` (forwarded downstream at `missLatencyMs`). If `down`, acts as bypass (`0%` hit rate, forwards `100%` downstream to simulate cache stampede!). |
| `message_queue` | `maxThroughputRps * capacityMult` | **Stateful Buffer (`queueDepth` persists across ticks):**<br>1. `consumerCap = sum(downstream remaining capacity)` (if no downstream nodes, `consumerCap = maxThroughputRps`).<br>2. `available = queueDepth + incomingRps * dt`.<br>3. `deliveredMsgs = Math.min(available, Math.min(maxThroughputRps, consumerCap) * dt)`.<br>4. `nextDepth = available - deliveredMsgs`.<br>5. If `nextDepth > maxQueueDepth`, `droppedMsgs = nextDepth - maxQueueDepth`, `queueDepth = maxQueueDepth` (backpressure errors).<br>6. Emits `outRps = deliveredMsgs / dt` downstream (distributed by `weight`, or by `database_shard.trafficSkew` when targets are shards).<br>7. Latency includes queueing delay: `baseLatencyMs + (queueDepth / Math.max(1, consumerCap)) * 1000`. |
| `microservice` | `instances * maxRpsPerInstance * capacityMult` | Applies standard congestion latency + `config.errorRate`. Forwards `successRps` downstream (equal split or `weight`; when targeting `database_shard` nodes, distributes proportionally to each shard's `trafficSkew`). |
| `database` | `maxReadRps * readWriteRatio + maxWriteRps * (1 - readWriteRatio)` (adjusted by `capacityMult`; `read_replica` multiplies `maxReadRps` by `2.0`) | Terminal sink (or forwards replication events if outgoing edges exist). Computes separate `readRps = successRps * readWriteRatio` and `writeRps = successRps * (1 - readWriteRatio)` for card display. |
| `database_shard` | Same read/write weighted formula as `database` | Upstream distributors (`load_balancer`, `microservice`, `message_queue`, `api_gateway`) use `config.trafficSkew` (default `1.0`) when splitting traffic across connected shards, enabling realistic **Hot Shard** bottlenecks. Exposes `readRps`, `writeRps`, and `throughputRps` for card table display. |
| `cdn` | `maxRps * capacityMult` | Identical split pattern to `cache`: `hitRate` served at edge (`edgeLatencyMs`), `(1 - hitRate)` cache misses forwarded to origin (`originLatencyMs`). If `down`, forwards `100%` to origin. |
| `blob_storage` | `maxRps * capacityMult` | Storage tier latency multiplier: `hot: 1.0`, `cool: 1.8`, `archive: 5.0`. Terminal sink unless connected downstream. |

---

## 5. Global Metrics & Rolling History

Computed at the end of every tick and emitted in `SimulationSnapshot`:
- **`throughputRps`**: Total `successRps` delivered across terminal sinks + cache/CDN hits (capped at `effectiveTraffic`).
- **`avgLatencyMs`**: Traffic-weighted average end-to-end path latency across active paths (computed via forward cumulative path latency per node during topological pass).
- **`totalQueueDepth`**: Sum of `Math.round(queueDepth)` across all `message_queue` nodes.
- **`errorRatePct`**: `(totalErrorRps / Math.max(1, effectiveTraffic)) * 100`.
- **Rolling Sparkline History:** Ring buffer of the last **60 seconds** (sampled at `1 Hz` — 60 data points) for `throughputRps`, `avgLatencyMs`, `totalQueueDepth`, and `errorRatePct`.

---

## 6. Beginner Guide — Rule-Based Live Insights (`src/engine/insights.ts`)

Evaluated every 5 ticks (`500ms`) with a `3s` hysteresis cooldown to avoid flickering. Rules are checked in strict priority order; the **highest-priority active rule** is displayed in the bottom Beginner Guide box:

| Priority | Rule ID | Trigger Condition | Plain-English Insight Message |
| --- | --- | --- | --- |
| 1 | `spof_down` | Any `load_balancer` or `api_gateway` is `down` and global `errorRatePct > 50%` | `"Single Point of Failure: {label} is down, blocking incoming traffic. Add redundancy or restore the node."` |
| 2 | `cache_stampede` | A `cache` or `cdn` is `down` and a downstream DB utilization jumps `> 0.85` | `"Cache Stampede: {label} is offline, sending 100% of traffic straight to the database and overloading it."` |
| 3 | `queue_overflow` | Any `message_queue` has `queueDepth >= maxQueueDepth * 0.95` | `"Queue Overflow: {label} buffer is full — downstream consumers are too slow, causing dropped messages."` |
| 4 | `hot_shard` | A `database_shard` has `utilization > 0.85` while another shard in the same group has `utilization < 0.50` | `"Hot Shard Detected: {label} is receiving disproportionate traffic while sibling shards sit idle. Check shard key skew."` |
| 5 | `node_overloaded` | Any node has `utilization >= 0.95` | `"Bottleneck on {label}: Incoming load ({inRps} rps) exceeds capacity ({cap} rps), spiking latency and errors."` |
| 6 | `queue_buffering` | Any `message_queue` has `queueDepth > 0` and `< maxQueueDepth * 0.95` | `"Message broker ({label}) is buffering spike traffic between producers and databases, preventing overload."` |
| 7 | `failover_active` | A `microservice` or `database` is `down`, yet global `errorRatePct < 10%` | `"Failover Active: {label} is offline, and upstream routing automatically shifted traffic to healthy peers."` |
| 8 | `cache_effective` | Any `cache` or `cdn` has `hitRps > 0` and `hitRate >= 0.70` | `"{label} is serving {hitPct}% of requests directly at {lat}ms, shielding downstream services from load."` |
| 9 | `healthy_idle` | Default when playing and system is healthy | `"System healthy: Traffic is flowing smoothly within capacity limits. Try raising Traffic or clicking a node to test failures."` |

---

## 7. Packet Animation Mapping (`<PacketOverlay />`)

The visual animation layer reads `edgeFlows[edgeId] = { rps, errorRatio, protocol }` via a mutable ref inside a `requestAnimationFrame` loop (zero React re-renders):
- **Spawn Rate:** Logarithmic rate-sampling per active edge (`packetsPerSec = clamp(Math.log10(rps + 1) * 1.4, 0.3, 6.0)`), globally normalized so total active packets never exceed **100**.
- **Travel Speed:** Scaled by `speed` slider (`0.25x..4x`); slightly slower on congested target edges (`u > 0.85`) to visually convey backpressure.
- **Packet Color Coding:**
  - **Emerald (`#34d399`):** Normal HTTP / Cache hit / CDN edge traffic.
  - **Sky Blue (`#38bdf8`):** Service-to-service / SQL / Database shard writes & reads.
  - **Violet (`#a78bfa`):** Async Message Queue / Event Broker traffic.
  - **Rose Red (`#f43f5e`):** Failed / rate-limited / dropped packets (spawned proportionally to `errorRatio`).
