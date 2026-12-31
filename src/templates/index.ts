export interface TemplateDefinition {
  id: string;
  name: string;
  description: string;
  category: string;
  yaml: string;
}

const ECOMMERCE_YAML = `# E-Commerce Event-Driven Architecture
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
`;

const URL_SHORTENER_YAML = `# URL Shortener (Read-Heavy Architecture)
version: "1.0"
system:
  name: "URL Shortener"
  description: "Read-heavy redirect pipeline backed by edge CDN, Redis caching (95% hit rate), and PostgreSQL read replicas."

simulation:
  trafficRps: 4000
  speed: 1
  failureRate: 0

groups: []

nodes:
  - id: clients
    type: client
    label: "Clients / Users"
  - id: edge_cdn
    type: cdn
    label: "Edge CDN"
    config:
      hitRate: 0.7
      maxRps: 50000
      edgeLatencyMs: 5
      originLatencyMs: 30
  - id: lb
    type: load_balancer
    label: "Load Balancer"
    config:
      algorithm: round_robin
      maxRps: 15000
      baseLatencyMs: 2
  - id: url_svc
    type: microservice
    label: "URL Microservice"
    config:
      instances: 4
      maxRpsPerInstance: 1500
      baseLatencyMs: 10
  - id: redis_cache
    type: cache
    label: "Redis Cache"
    config:
      hitRate: 0.95
      maxRps: 20000
      hitLatencyMs: 1.5
      missLatencyMs: 10
      evictionPolicy: LRU
  - id: postgres_db
    type: database
    label: "PostgreSQL (Read Replica)"
    config:
      engine: "PostgreSQL"
      maxReadRps: 3000
      maxWriteRps: 500
      readWriteRatio: 0.95
      baseLatencyMs: 12
      replication: read_replica

connections:
  - from: clients
    to: edge_cdn
    protocol: cdn
  - from: edge_cdn
    to: lb
    protocol: http
  - from: lb
    to: url_svc
    protocol: http
  - from: url_svc
    to: redis_cache
    protocol: cache
  - from: redis_cache
    to: postgres_db
    protocol: sql

layout:
  direction: LR
  nodes:
    clients: { x: 40, y: 180 }
    edge_cdn: { x: 300, y: 180 }
    lb: { x: 580, y: 180 }
    url_svc: { x: 880, y: 180 }
    redis_cache: { x: 1180, y: 180 }
    postgres_db: { x: 1480, y: 180 }
  groups: {}
`;

const API_GATEWAY_RATE_LIMIT_YAML = `# API Gateway with Strict Rate Limiting
version: "1.0"
system:
  name: "API Gateway + Rate Limiting"
  description: "Central API Gateway enforcing a strict 3,000 rps rate limit across Auth, Billing, and Search services."

simulation:
  trafficRps: 2800
  speed: 1
  failureRate: 0

groups: []

nodes:
  - id: clients
    type: client
    label: "Clients / Users"
  - id: lb
    type: load_balancer
    label: "Load Balancer"
    config:
      algorithm: round_robin
      maxRps: 12000
      baseLatencyMs: 2
  - id: gateway
    type: api_gateway
    label: "API Gateway"
    config:
      rateLimitRps: 3000
      baseLatencyMs: 8
      routes:
        - path: "/auth"
          target: auth_svc
          trafficPct: 30
        - path: "/billing"
          target: billing_svc
          trafficPct: 20
        - path: "/search"
          target: search_svc
          trafficPct: 50
  - id: auth_svc
    type: microservice
    label: "Auth Microservice"
    config:
      instances: 2
      maxRpsPerInstance: 800
      baseLatencyMs: 14
  - id: billing_svc
    type: microservice
    label: "Billing Microservice"
    config:
      instances: 2
      maxRpsPerInstance: 600
      baseLatencyMs: 22
  - id: search_svc
    type: microservice
    label: "Search Microservice"
    config:
      instances: 3
      maxRpsPerInstance: 900
      baseLatencyMs: 18
  - id: postgres_db
    type: database
    label: "PostgreSQL"
    config:
      engine: "PostgreSQL"
      maxReadRps: 2500
      maxWriteRps: 1000
      readWriteRatio: 0.75
      baseLatencyMs: 12
      replication: read_replica

connections:
  - from: clients
    to: lb
    protocol: http
  - from: lb
    to: gateway
    protocol: http
  - from: gateway
    to: auth_svc
    label: "/auth"
    protocol: http
  - from: gateway
    to: billing_svc
    label: "/billing"
    protocol: http
  - from: gateway
    to: search_svc
    label: "/search"
    protocol: http
  - from: auth_svc
    to: postgres_db
    protocol: sql
  - from: billing_svc
    to: postgres_db
    protocol: sql
  - from: search_svc
    to: postgres_db
    protocol: sql

layout:
  direction: LR
  nodes:
    clients: { x: 40, y: 240 }
    lb: { x: 300, y: 240 }
    gateway: { x: 600, y: 220 }
    auth_svc: { x: 980, y: 60 }
    billing_svc: { x: 980, y: 240 }
    search_svc: { x: 980, y: 420 }
    postgres_db: { x: 1300, y: 240 }
  groups: {}
`;

const ASYNC_JOB_PROCESSING_YAML = `# Async Video & Job Processing Pipeline
version: "1.0"
system:
  name: "Async Video/Job Processing"
  description: "Upload service storing binaries in Blob Storage and queueing jobs in Kafka for a bottlenecked worker."

simulation:
  trafficRps: 900
  speed: 1
  failureRate: 0

groups: []

nodes:
  - id: clients
    type: client
    label: "Clients / Users"
  - id: gateway
    type: api_gateway
    label: "API Gateway"
    config:
      rateLimitRps: 4000
      baseLatencyMs: 8
      routes:
        - path: "/upload"
          target: upload_svc
          trafficPct: 100
  - id: upload_svc
    type: microservice
    label: "Upload Service"
    config:
      instances: 3
      maxRpsPerInstance: 800
      baseLatencyMs: 20
  - id: blob_storage
    type: blob_storage
    label: "Blob Storage"
    config:
      maxRps: 5000
      baseLatencyMs: 30
      storageTier: hot
  - id: job_queue
    type: message_queue
    label: "Kafka Queue"
    config:
      topics: ["video.uploaded", "jobs.transcode"]
      maxQueueDepth: 3000
      maxThroughputRps: 8000
      baseLatencyMs: 5
  - id: worker_svc
    type: microservice
    label: "Worker Microservice"
    config:
      instances: 1
      maxRpsPerInstance: 600
      baseLatencyMs: 45
  - id: metadata_db
    type: database
    label: "Jobs Database"
    config:
      engine: "PostgreSQL"
      maxReadRps: 1500
      maxWriteRps: 1000
      readWriteRatio: 0.4
      baseLatencyMs: 14
      replication: multi_az

connections:
  - from: clients
    to: gateway
    protocol: http
  - from: gateway
    to: upload_svc
    label: "/upload"
    protocol: http
  - from: upload_svc
    to: blob_storage
    protocol: http
  - from: upload_svc
    to: job_queue
    protocol: async
  - from: job_queue
    to: worker_svc
    protocol: async
  - from: worker_svc
    to: metadata_db
    protocol: sql

layout:
  direction: LR
  nodes:
    clients: { x: 40, y: 220 }
    gateway: { x: 300, y: 200 }
    upload_svc: { x: 680, y: 220 }
    blob_storage: { x: 1000, y: 60 }
    job_queue: { x: 1000, y: 240 }
    worker_svc: { x: 1320, y: 300 }
    metadata_db: { x: 1620, y: 300 }
  groups: {}
`;

const BLANK_CANVAS_YAML = `# Blank SysDesign.io Workspace
version: "1.0"
system:
  name: "Untitled Architecture"
  description: "Empty workspace ready for drag-and-drop or YAML authoring."

simulation:
  trafficRps: 1000
  speed: 1
  failureRate: 0

groups: []
nodes: []
connections: []

layout:
  direction: LR
  nodes: {}
  groups: {}
`;

const ECOMMERCE_TEMPLATE: TemplateDefinition = {
  id: 'ecommerce',
  name: 'E-Commerce Event-Driven',
  description:
    'Clients, Nginx LB, API Gateway, Redis Cache, Order & Payment services, Kafka Event Broker, and a 3-shard PostgreSQL cluster.',
  category: 'Event-Driven',
  yaml: ECOMMERCE_YAML,
};

export const DEFAULT_TEMPLATE_ID = 'ecommerce';

export const DEFAULT_TEMPLATE: TemplateDefinition = ECOMMERCE_TEMPLATE;

export const TEMPLATES: readonly TemplateDefinition[] = [
  ECOMMERCE_TEMPLATE,
  {
    id: 'url_shortener',
    name: 'URL Shortener (Read-Heavy)',
    description:
      'Edge CDN, Load Balancer, URL Microservice, Redis Cache (95% hit rate), and PostgreSQL Read Replica.',
    category: 'Read-Heavy',
    yaml: URL_SHORTENER_YAML,
  },
  {
    id: 'api_gateway_rate_limit',
    name: 'API Gateway + Rate Limiting',
    description:
      'Load Balancer into a 3,000 rps rate-limited API Gateway routing to Auth, Billing, and Search services.',
    category: 'Microservices',
    yaml: API_GATEWAY_RATE_LIMIT_YAML,
  },
  {
    id: 'async_job_processing',
    name: 'Async Video/Job Processing',
    description:
      'Upload pipeline writing to Blob Storage and Kafka Queue with a bottlenecked Worker Microservice.',
    category: 'Async Pipeline',
    yaml: ASYNC_JOB_PROCESSING_YAML,
  },
  {
    id: 'blank',
    name: 'Blank Canvas',
    description: 'Empty workspace ready for drag-and-drop or YAML authoring.',
    category: 'Starter',
    yaml: BLANK_CANVAS_YAML,
  },
];

export function getTemplateById(id: string): TemplateDefinition | undefined {
  return TEMPLATES.find((template) => template.id === id);
}
