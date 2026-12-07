// Weekday theory track: 30 minutes, Mon–Fri, 10:30–11:00. 80 topics = 16 weeks × 5 days.
// Covers what interviews ask beyond DSA/LLD/HLD: Java depth, OS, DBMS, networks,
// microservices, testing/DevOps, distributed-systems theory, AI basics.

export type Theory = { area: string; topic: string; res: string };

const t = (area: string, res: string, topics: string[]): Theory[] => topics.map((topic) => ({ area, topic, res }));

export const theory: Theory[] = [
  // Weeks 1–2 · Java depth
  ...t('Java', 'baeldung', [
    'How Java runs: JDK vs JRE vs JVM, bytecode, JIT, class loading',
    'Generics: type erasure, bounded types, wildcards (? extends / ? super)',
    'Exceptions: checked vs unchecked, try-with-resources, custom exceptions',
    'Java 8+: lambdas, functional interfaces, method references',
    'Optional, records, sealed classes, var, text blocks (Java 17)',
    'Immutability: final, immutable classes, defensive copies',
    'Object methods: equals, hashCode, toString; shallow vs deep copy',
    'Interfaces vs abstract classes; default and static methods',
    'Garbage collectors (G1, ZGC), memory leaks in Java, heap dumps',
    'ThreadLocal, CountDownLatch, Semaphore, virtual threads (Java 21)',
  ]),
  // Weeks 3–4 · Operating systems
  ...t('OS', 'ostep', [
    'Process vs thread; process states; PCB',
    'Context switching; user vs kernel mode; system calls',
    'CPU scheduling: FCFS, SJF, Round Robin, priority',
    'Synchronization: critical section, mutex vs semaphore',
    'Deadlock: 4 conditions, prevention, avoidance (Banker’s), detection',
    'Producer–consumer, readers–writers, dining philosophers',
    'Memory: paging, segmentation, fragmentation',
    'Virtual memory, page faults, page replacement (FIFO, LRU), thrashing',
    'IPC: pipes, shared memory, message queues, sockets',
    'Blocking vs non-blocking I/O; select/epoll idea; file systems basics',
  ]),
  // Weeks 5–6 · DBMS
  ...t('DBMS', 'gfg', [
    'ACID properties with real examples',
    'Normalization: 1NF, 2NF, 3NF, BCNF; when to denormalize',
    'Keys and constraints: primary, foreign, candidate, composite',
    'Joins in depth; subqueries vs joins; window functions',
    'Index theory: B-tree vs B+ tree vs hash; clustered vs non-clustered',
    'Concurrency control: locks, two-phase locking, MVCC',
    'Isolation anomalies: dirty read, non-repeatable read, phantom read',
    'Query optimization: execution plans, covering indexes',
    'NoSQL types: key-value, document, wide-column, graph — when to use',
    'SQL drills: Nth highest salary, duplicates, running totals (LeetCode SQL 50)',
  ]),
  // Weeks 7–8 · Computer networks
  ...t('Networks', 'hpbn', [
    'OSI vs TCP/IP model; what each layer does',
    'TCP vs UDP; 3-way handshake; connection teardown',
    'TCP flow control, congestion control, retransmission',
    'What happens when you type a URL (DNS → TCP → TLS → HTTP)',
    'DNS: resolution path, A/CNAME/MX records, TTL, caching',
    'HTTP/1.1 vs HTTP/2 vs HTTP/3; methods, idempotency, status codes',
    'HTTPS and the TLS handshake; certificates; symmetric vs asymmetric keys',
    'Cookies, sessions, JWT, OAuth 2.0 flows',
    'WebSockets vs long polling vs server-sent events',
    'L4 vs L7 load balancers; forward vs reverse proxy; CDN',
  ]),
  // Weeks 9–11 · Microservices & Spring depth
  ...t('Microservices', 'microservicesio', [
    'Monolith vs microservices: trade-offs and when to split',
    'Service communication: REST vs gRPC vs messaging',
    'API gateway and service discovery',
    'Resilience: circuit breaker, retries with backoff, timeouts, bulkhead',
    'Distributed transactions: 2PC vs Saga (choreography vs orchestration)',
    'Idempotency and the transactional outbox pattern',
    'Event-driven architecture; CQRS and event sourcing basics',
  ]),
  ...t('Spring', 'springsecurity', [
    'Spring Security: filter chain, authentication vs authorization',
    'JWT auth in Spring Boot; refresh tokens; BCrypt password hashing',
    'Spring Boot internals: auto-configuration, starters, profiles',
    'Spring AOP and proxies; why @Transactional on private methods fails',
  ]),
  ...t('Messaging', 'kafka', [
    'Kafka: partitions and ordering, consumer groups, offsets',
    'Delivery guarantees (at-most/at-least/exactly once); Kafka vs RabbitMQ vs SQS; DLQs',
    'Rate-limiting algorithms: token bucket, leaky bucket, fixed and sliding window',
    'Caching pitfalls: stampede, invalidation, TTL, consistency',
  ]),
  // Weeks 12–13 · Testing, DevOps, security
  ...t('Testing', 'mockito', [
    'Testing pyramid: unit vs integration vs end-to-end',
    'Mockito: mocks, stubs, verify, argument captors',
    'Spring tests: @SpringBootTest, @WebMvcTest, Testcontainers',
  ]),
  ...t('DevOps', 'k8s', [
    'Kubernetes basics: pods, deployments, services',
    'Kubernetes: ConfigMaps, Secrets, health probes, autoscaling',
    'Linux essentials: processes, top, grep, permissions, reading logs',
    'Git in depth: rebase vs merge, cherry-pick, bisect, conflicts',
    'CI/CD: pipelines, blue-green and canary deploys, rollbacks',
    'Observability: RED/USE metrics, distributed tracing, alerting',
  ]),
  ...t('Security', 'owasp', [
    'OWASP Top 10: injection, XSS, CSRF, broken auth — and fixes in Spring',
  ]),
  // Weeks 14–15 · Distributed-systems theory
  ...t('Distributed systems', 'sdp', [
    'Back-of-envelope estimation: QPS, storage, bandwidth',
    'Replication: leader–follower, multi-leader, quorums',
    'Partitioning: strategies, hot keys, rebalancing',
    'Consistency models; consensus basics (Raft); leader election',
    'Bloom filters, HyperLogLog, geohash — what and where',
    'Search basics: inverted index; when to use Elasticsearch',
    'Blob/object storage and CDNs for media',
    'Unique IDs at scale: UUID vs Snowflake',
    'Distributed locks (Redis, ZooKeeper) and their pitfalls',
    'API design: cursor vs offset pagination, versioning, rate limits',
  ]),
  // Week 16 · AI basics + revision
  ...t('AI', 'springai', [
    'LLM basics for backend engineers: tokens, context, embeddings',
    'RAG: vector databases, chunking, retrieval',
  ]),
  ...t('Revision', 'gfg', [
    'Revise: top 20 OS + networking interview questions',
    'Revise: top 20 DBMS + Java interview questions',
    'Revise: top 20 microservices + system design questions',
  ]),
];

if (theory.length !== 80) {
  // Keeps the track aligned to 16 weeks × 5 weekdays.
  console.warn(`theory track has ${theory.length} topics, expected 80`);
}

export const theoryFor = (weekIdx: number, dayIdx: number): Theory | undefined =>
  dayIdx < 5 ? theory[weekIdx * 5 + dayIdx] : undefined;
