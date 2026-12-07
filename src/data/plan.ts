// The 16-week plan. Every day has its DSA problems and an "extra" learn + build task.
// Problems are LeetCode slugs (link: https://leetcode.com/problems/<slug>/), except where `url` is given.

export type Problem = { name: string; slug?: string; url?: string; level?: 'Easy' | 'Medium' | 'Hard' };

export type Day = {
  dsa: Problem[];
  dsaTask?: string; // used when the day has a timed set / revision instead of named problems
  learn: string;
  learnRes?: string; // key into resources
  build: string;
};

export type Week = {
  n: number;
  month: 1 | 2 | 3 | 4;
  title: string;
  concept: string; // what to watch/read in the 30-minute concept slot
  conceptRes?: string;
  days: Day[]; // Mon..Sat (6 days). Sunday is generated.
  sunday: string; // the special task for this week's Sunday
  checkpoint?: string[];
};

const p = (name: string, slug: string, level: Problem['level'] = 'Medium'): Problem => ({ name, slug, level });

export const months = [
  { n: 1, title: 'DSA foundations + Java depth', goal: 'Solve easy and medium array, hashing, window, stack, binary-search and linked-list problems; explain Java and Spring internals.' },
  { n: 2, title: 'Trees, graphs + low-level design', goal: 'Solve medium tree and graph problems; design Parking Lot or BookMyShow in Java in 45 minutes; ship with Docker and CI.' },
  { n: 3, title: 'DP, greedy + high-level design + cloud', goal: 'Finish NeetCode 150; design a URL shortener or notification system in 45 minutes; deploy on AWS free tier; referrals out.' },
  { n: 4, title: 'Company prep, mocks, interviews', goal: 'Practise what each company actually asks; run full mock loops until a 45-minute round feels routine.' },
];

export const weeks: Week[] = [
  {
    n: 1, month: 1, title: 'Arrays & hashing, two pointers',
    concept: 'NeetCode roadmap: Arrays & Hashing intro, then Two Pointers intro', conceptRes: 'neetcode',
    days: [
      { dsa: [p('Contains Duplicate', 'contains-duplicate', 'Easy'), p('Valid Anagram', 'valid-anagram', 'Easy'), p('Two Sum', 'two-sum', 'Easy')], learn: 'Big-O: time and space complexity (Striver lecture), Java Collections overview', learnRes: 'striver', build: 'Set up a GitHub repo "dsa-java" and push this week’s solutions with complexity comments' },
      { dsa: [p('Group Anagrams', 'group-anagrams'), p('Top K Frequent Elements', 'top-k-frequent-elements')], learn: 'HashMap internals: hashing, buckets, collisions, treeification, load factor, resize', learnRes: 'baeldung', build: 'Write your own tiny HashMap<K,V> (array of linked nodes, put/get/resize) in Java' },
      { dsa: [p('Product of Array Except Self', 'product-of-array-except-self'), p('Valid Sudoku', 'valid-sudoku')], learn: 'equals()/hashCode() contract; HashMap vs TreeMap vs LinkedHashMap', learnRes: 'baeldung', build: 'Add unit tests (JUnit 5) for your HashMap: collisions, resize, null keys' },
      { dsa: [{ name: 'Encode and Decode Strings', url: 'https://neetcode.io/problems/string-encode-and-decode', level: 'Medium' }, p('Longest Consecutive Sequence', 'longest-consecutive-sequence')], learn: 'Comparator, Comparable, Java Streams (map, filter, groupingBy)', learnRes: 'baeldung', build: 'Rewrite Group Anagrams and Top K with Streams; compare readability' },
      { dsa: [p('Valid Palindrome', 'valid-palindrome', 'Easy'), p('Two Sum II', 'two-sum-ii-input-array-is-sorted')], learn: 'String immutability, StringBuilder, string pool, intern()', learnRes: 'baeldung', build: 'Clinic queue tracker: write the one-page requirements (receptionist, patient, token, WhatsApp status)' },
      { dsa: [p('3Sum', '3sum'), p('Container With Most Water', 'container-with-most-water')], learn: 'Spring Boot project structure: controller → service → repository', learnRes: 'spring', build: 'Clinic tracker: create the Spring Boot skeleton (Spring Initializr: Web, JPA, Postgres, Validation)' },
    ],
    sunday: 'Challenge: Trapping Rain Water (Hard)',
  },
  {
    n: 2, month: 1, title: 'Sliding window, stack',
    concept: 'NeetCode roadmap: Sliding Window intro, then Stack intro', conceptRes: 'neetcode',
    days: [
      { dsa: [p('Best Time to Buy and Sell Stock', 'best-time-to-buy-and-sell-stock', 'Easy'), p('Longest Substring Without Repeating Characters', 'longest-substring-without-repeating-characters')], learn: 'Threads, Runnable, thread lifecycle', learnRes: 'jenkov', build: 'Write a program where 2 threads increment a counter; observe the race condition' },
      { dsa: [p('Longest Repeating Character Replacement', 'longest-repeating-character-replacement'), p('Permutation in String', 'permutation-in-string')], learn: 'synchronized, volatile, happens-before, race conditions', learnRes: 'jenkov', build: 'Fix yesterday’s counter 3 ways: synchronized, AtomicInteger, ReentrantLock' },
      { dsa: [p('Minimum Window Substring', 'minimum-window-substring', 'Hard'), p('Sliding Window Maximum', 'sliding-window-maximum', 'Hard')], learn: 'ExecutorService, Future, CompletableFuture', learnRes: 'jenkov', build: 'Fetch 5 URLs in parallel with CompletableFuture and combine results' },
      { dsa: [p('Valid Parentheses', 'valid-parentheses', 'Easy'), p('Min Stack', 'min-stack')], learn: 'ConcurrentHashMap internals; producer–consumer with BlockingQueue', learnRes: 'jenkov', build: 'Implement producer–consumer with BlockingQueue (2 producers, 3 consumers)' },
      { dsa: [p('Evaluate Reverse Polish Notation', 'evaluate-reverse-polish-notation'), p('Generate Parentheses', 'generate-parentheses')], learn: 'JVM memory: heap vs stack, GC basics, OutOfMemoryError causes', learnRes: 'baeldung', build: 'Write 5 interview answers on Java concurrency in your notes (1 paragraph each)' },
      { dsa: [p('Daily Temperatures', 'daily-temperatures'), p('Car Fleet', 'car-fleet')], learn: 'REST basics in Spring: @RestController, @Valid, exception handling (@ControllerAdvice)', learnRes: 'spring', build: 'Clinic tracker: Patient and Token entities + POST /tokens, GET /tokens/{id}' },
    ],
    sunday: 'Challenge: Largest Rectangle in Histogram (Hard)',
  },
  {
    n: 3, month: 1, title: 'Binary search, linked list',
    concept: 'NeetCode roadmap: Binary Search intro, then Linked List intro', conceptRes: 'neetcode',
    days: [
      { dsa: [p('Binary Search', 'binary-search', 'Easy'), p('Search a 2D Matrix', 'search-a-2d-matrix')], learn: 'Spring IoC, dependency injection, bean lifecycle and scopes', learnRes: 'spring', build: 'Write answers: “What happens when a Spring Boot app starts?” in your own words' },
      { dsa: [p('Koko Eating Bananas', 'koko-eating-bananas'), p('Find Minimum in Rotated Sorted Array', 'find-minimum-in-rotated-sorted-array')], learn: '@Transactional: propagation, rollback rules, self-invocation trap', learnRes: 'baeldung', build: 'Clinic tracker: make “issue token” transactional; test rollback with a forced exception' },
      { dsa: [p('Search in Rotated Sorted Array', 'search-in-rotated-sorted-array'), p('Time Based Key-Value Store', 'time-based-key-value-store')], learn: 'JPA/Hibernate: N+1 problem, lazy vs eager, fetch joins', learnRes: 'baeldung', build: 'Reproduce an N+1 query in the clinic tracker, then fix it with a fetch join' },
      { dsa: [p('Reverse Linked List', 'reverse-linked-list', 'Easy'), p('Merge Two Sorted Lists', 'merge-two-sorted-lists', 'Easy'), p('Linked List Cycle', 'linked-list-cycle', 'Easy')], learn: 'SQL: B-tree indexes, composite indexes, reading EXPLAIN', learnRes: 'usetheindex', build: 'Add indexes to the clinic tracker tables; compare EXPLAIN before/after' },
      { dsa: [p('Reorder List', 'reorder-list'), p('Remove Nth Node From End of List', 'remove-nth-node-from-end-of-list')], learn: 'SQL: transactions, isolation levels, deadlocks, optimistic locking (@Version)', learnRes: 'baeldung', build: 'Solve 5 SQL problems on LeetCode’s free SQL 50 list (joins, group by)' },
      { dsa: [p('Copy List with Random Pointer', 'copy-list-with-random-pointer'), p('Add Two Numbers', 'add-two-numbers')], learn: 'Webhooks and async notifications; WhatsApp Cloud API overview', learnRes: 'whatsapp', build: 'Clinic tracker: design the status-notification flow (draw it), stub the sender' },
    ],
    sunday: 'Read solution: Median of Two Sorted Arrays (Hard), then code it',
  },
  {
    n: 4, month: 1, title: 'Linked list finish, recursion, review',
    concept: 'Striver: Recursion playlist (first 4 videos)', conceptRes: 'striver',
    days: [
      { dsa: [p('Find the Duplicate Number', 'find-the-duplicate-number'), p('LRU Cache', 'lru-cache')], learn: 'REST API design: status codes, idempotency keys, pagination, versioning', learnRes: 'restapi', build: 'Add pagination and an idempotency key to POST /tokens' },
      { dsa: [p('Merge k Sorted Lists', 'merge-k-sorted-lists', 'Hard'), p('Reverse Nodes in k-Group', 'reverse-nodes-in-k-group', 'Hard')], learn: 'Heaps and Java PriorityQueue', learnRes: 'baeldung', build: 'Implement a min-heap from scratch (array-based) with tests' },
      { dsa: [p('Pow(x, n)', 'powx-n'), p('Subsets', 'subsets')], learn: 'Caching: Spring @Cacheable, Redis basics (data types, TTL)', learnRes: 'redis', build: 'Cache “current token number” in Redis with a TTL' },
      { dsa: [p('Subarray Sum Equals K', 'subarray-sum-equals-k'), p('Sort Colors', 'sort-colors')], learn: 'Docker: images, containers, Dockerfile, docker compose', learnRes: 'docker', build: 'Dockerize the clinic tracker + Postgres + Redis with docker compose' },
      { dsa: [p('Majority Element', 'majority-element', 'Easy'), p('Merge Intervals', 'merge-intervals')], learn: 'Resume: impact bullets (action + what + number). Look up 3 real job posts', learnRes: 'overleaf', build: 'Resume v1 in Overleaf (Jake’s template), one page' },
      { dsa: [], dsaTask: 'Timed set: re-solve 4 random problems from Weeks 1–3 in 90 minutes, no hints', learn: 'Write 2 MelpApp project stories: problem, what you built, result', build: 'Clinic tracker: finish the core queue flow end to end (create → call next → done)' },
    ],
    sunday: 'Month 1 checkpoint test (see Progress tab)',
    checkpoint: ['Solve 2 unseen array/hashing mediums in 50 minutes', 'Explain HashMap internals in 3 minutes, no notes', 'Explain @Transactional and the N+1 problem', 'Resume v1 done'],
  },
  {
    n: 5, month: 2, title: 'Binary trees & BST',
    concept: 'NeetCode roadmap: Trees intro (DFS, BFS)', conceptRes: 'neetcode',
    days: [
      { dsa: [p('Invert Binary Tree', 'invert-binary-tree', 'Easy'), p('Maximum Depth of Binary Tree', 'maximum-depth-of-binary-tree', 'Easy'), p('Diameter of Binary Tree', 'diameter-of-binary-tree', 'Easy')], learn: 'OOP in Java: encapsulation, abstraction, composition over inheritance', learnRes: 'refactoring', build: 'Model a library: Book, Member, Loan classes with clear responsibilities' },
      { dsa: [p('Balanced Binary Tree', 'balanced-binary-tree', 'Easy'), p('Same Tree', 'same-tree', 'Easy'), p('Subtree of Another Tree', 'subtree-of-another-tree', 'Easy')], learn: 'SOLID: Single Responsibility, Open/Closed', learnRes: 'refactoring', build: 'Refactor one MelpApp-style service you know to follow SRP (on paper or code)' },
      { dsa: [p('Lowest Common Ancestor of a BST', 'lowest-common-ancestor-of-a-binary-search-tree'), p('Binary Tree Level Order Traversal', 'binary-tree-level-order-traversal'), p('Binary Tree Right Side View', 'binary-tree-right-side-view')], learn: 'SOLID: Liskov, Interface Segregation, Dependency Inversion', learnRes: 'refactoring', build: 'Write one bad and one good example for each SOLID rule in Java' },
      { dsa: [p('Count Good Nodes in Binary Tree', 'count-good-nodes-in-binary-tree'), p('Validate Binary Search Tree', 'validate-binary-search-tree'), p('Kth Smallest Element in a BST', 'kth-smallest-element-in-a-bst')], learn: 'How an LLD round runs: requirements → entities → class diagram → code', learnRes: 'awesomeLld', build: 'GitHub Actions: add a CI workflow that runs mvn test on every push' },
      { dsa: [p('Construct Binary Tree from Preorder and Inorder', 'construct-binary-tree-from-preorder-and-inorder-traversal'), p('Binary Tree Maximum Path Sum', 'binary-tree-maximum-path-sum', 'Hard')], learn: 'Patterns: Singleton (thread-safe), Factory, Builder', learnRes: 'refactoring', build: 'Implement all three patterns in Java with a tiny example each' },
      { dsa: [p('Serialize and Deserialize Binary Tree', 'serialize-and-deserialize-binary-tree', 'Hard'), p('Binary Tree Inorder Traversal (iterative)', 'binary-tree-inorder-traversal', 'Easy')], learn: 'LLD problem: Parking Lot (watch one walkthrough)', learnRes: 'conceptCoding', build: 'Code Parking Lot yourself in Java (entities, strategy for spot allocation)' },
    ],
    sunday: 'Re-do the 3 hardest tree problems of the week without help',
  },
  {
    n: 6, month: 2, title: 'Heaps, tries, backtracking',
    concept: 'NeetCode roadmap: Heap / Priority Queue, Tries, Backtracking intros', conceptRes: 'neetcode',
    days: [
      { dsa: [p('Kth Largest Element in a Stream', 'kth-largest-element-in-a-stream', 'Easy'), p('Last Stone Weight', 'last-stone-weight', 'Easy'), p('K Closest Points to Origin', 'k-closest-points-to-origin')], learn: 'Patterns: Strategy, Observer', learnRes: 'refactoring', build: 'Clinic tracker: Observer pattern for status changes → notification senders' },
      { dsa: [p('Kth Largest Element in an Array', 'kth-largest-element-in-an-array'), p('Task Scheduler', 'task-scheduler'), p('Design Twitter', 'design-twitter')], learn: 'Patterns: Decorator, Adapter, Facade', learnRes: 'refactoring', build: 'Adapter for WhatsApp vs SMS sender behind one interface' },
      { dsa: [p('Find Median from Data Stream', 'find-median-from-data-stream', 'Hard'), p('Implement Trie (Prefix Tree)', 'implement-trie-prefix-tree')], learn: 'Patterns: State, Command, Chain of Responsibility', learnRes: 'refactoring', build: 'Model token status (WAITING → CALLED → DONE / SKIPPED) with the State pattern' },
      { dsa: [p('Design Add and Search Words Data Structure', 'design-add-and-search-words-data-structure'), p('Word Search II', 'word-search-ii', 'Hard')], learn: 'LLD problem: Vending Machine', learnRes: 'awesomeLld', build: 'Code Vending Machine in Java with the State pattern' },
      { dsa: [p('Subsets (re-solve)', 'subsets'), p('Combination Sum', 'combination-sum'), p('Permutations', 'permutations')], learn: 'LLD problem: Rate Limiter (token bucket, sliding window)', learnRes: 'awesomeLld', build: 'Code a thread-safe token-bucket rate limiter with tests' },
      { dsa: [p('Subsets II', 'subsets-ii'), p('Combination Sum II', 'combination-sum-ii'), p('Word Search', 'word-search')], learn: 'LLD problem: Splitwise', learnRes: 'conceptCoding', build: 'Code Splitwise (users, groups, expenses, simplify debts)' },
    ],
    sunday: 'Challenge: N-Queens (Hard) or redo Word Search II',
  },
  {
    n: 7, month: 2, title: 'Backtracking finish, graphs',
    concept: 'Striver: Graph series (representation, BFS, DFS, topological sort)', conceptRes: 'striver',
    days: [
      { dsa: [p('Palindrome Partitioning', 'palindrome-partitioning'), p('Letter Combinations of a Phone Number', 'letter-combinations-of-a-phone-number'), p('N-Queens', 'n-queens', 'Hard')], learn: 'LLD problem: BookMyShow (two users booking the same seat)', learnRes: 'conceptCoding', build: 'Code seat locking with optimistic locking or a lock with timeout' },
      { dsa: [p('Number of Islands', 'number-of-islands'), p('Max Area of Island', 'max-area-of-island')], learn: 'LLD problem: Elevator System', learnRes: 'awesomeLld', build: 'Code Elevator (requests, direction strategy, multiple cars)' },
      { dsa: [p('Clone Graph', 'clone-graph'), p('Rotting Oranges', 'rotting-oranges'), p('Flood Fill', 'flood-fill', 'Easy')], learn: 'LLD problem: thread-safe LRU and LFU cache', learnRes: 'awesomeLld', build: 'Code a generic, thread-safe LRU cache (ReadWriteLock)' },
      { dsa: [p('Pacific Atlantic Water Flow', 'pacific-atlantic-water-flow'), p('Surrounded Regions', 'surrounded-regions')], learn: 'LLD problem: Logger / pub-sub message queue', learnRes: 'awesomeLld', build: 'Code an in-memory pub-sub with topics and multiple subscribers' },
      { dsa: [p('Course Schedule', 'course-schedule'), p('Course Schedule II', 'course-schedule-ii')], learn: 'Timed LLD: Parking Lot again in 45 minutes', learnRes: 'awesomeLld', build: 'Record yourself explaining the design for 5 minutes; watch it back' },
      { dsa: [p('Number of Provinces', 'number-of-provinces'), p('Redundant Connection', 'redundant-connection')], learn: 'Deploying: Render / Railway free tiers, environment variables, health checks', learnRes: 'docker', build: 'Deploy the clinic tracker (free tier) with a public demo URL' },
    ],
    sunday: 'Re-solve: Course Schedule II and Redundant Connection from memory',
  },
  {
    n: 8, month: 2, title: 'Shortest paths, mixed practice',
    concept: 'Striver: Dijkstra, Prim, Union-Find videos', conceptRes: 'striver',
    days: [
      { dsa: [p('Word Ladder', 'word-ladder', 'Hard'), p('Network Delay Time', 'network-delay-time')], learn: 'Timed LLD: Tic-Tac-Toe or Chess in 45 minutes', learnRes: 'awesomeLld', build: 'Write the design doc (classes + why) for today’s LLD' },
      { dsa: [p('Min Cost to Connect All Points', 'min-cost-to-connect-all-points'), p('Cheapest Flights Within K Stops', 'cheapest-flights-within-k-stops')], learn: 'LLD problem: Library Management', learnRes: 'awesomeLld', build: 'Code it with Repository + Service layers and tests' },
      { dsa: [p('Swim in Rising Water', 'swim-in-rising-water', 'Hard'), p('Reconstruct Itinerary', 'reconstruct-itinerary', 'Hard')], learn: 'LLD problem: food-delivery order flow (Swiggy-like)', learnRes: 'conceptCoding', build: 'Code order states + delivery partner assignment strategy' },
      { dsa: [], dsaTask: 'Timed set: 3 tree/graph mediums in 75 minutes (pick from Weeks 5–7 revision list)', learn: 'Observability: logs, metrics, traces; Spring Boot Actuator + Micrometer', learnRes: 'spring', build: 'Add Actuator health + metrics and structured logs to the clinic tracker' },
      { dsa: [p('Is Graph Bipartite?', 'is-graph-bipartite'), p('Find Eventual Safe States', 'find-eventual-safe-states')], learn: 'LLD mock: ask a friend or Claude to interview you on a new LLD problem', learnRes: 'awesomeLld', build: 'Write down every mistake from the mock and the fix' },
      { dsa: [], dsaTask: 'Re-solve your 4 weakest tree/graph problems', learn: 'Write the clinic tracker’s class design as a ready interview answer', build: 'Clinic tracker: README with architecture diagram + 2-minute demo video' },
    ],
    sunday: 'Month 2 checkpoint test (see Progress tab)',
    checkpoint: ['Solve 1 unseen tree + 1 unseen graph medium in 50 minutes', 'Parking Lot in Java in 45 minutes with 2+ patterns', 'Clinic tracker deployed with README and demo'],
  },
  {
    n: 9, month: 3, title: '1-D dynamic programming + HLD basics',
    concept: 'Striver: DP series lectures 1–6 (memoization → tabulation)', conceptRes: 'striver',
    days: [
      { dsa: [p('Climbing Stairs', 'climbing-stairs', 'Easy'), p('Min Cost Climbing Stairs', 'min-cost-climbing-stairs', 'Easy')], learn: 'How a request travels: DNS, HTTP/HTTPS, load balancers, reverse proxies', learnRes: 'sdp', build: 'Draw the request path for your clinic tracker in a diagram' },
      { dsa: [p('House Robber', 'house-robber'), p('House Robber II', 'house-robber-ii')], learn: 'Scaling: vertical vs horizontal, stateless services, sessions', learnRes: 'sdp', build: 'AWS free tier: create an account, IAM user, budget alert at $1' },
      { dsa: [p('Longest Palindromic Substring', 'longest-palindromic-substring'), p('Palindromic Substrings', 'palindromic-substrings')], learn: 'Caching: cache-aside, write-through, eviction, CDN', learnRes: 'bytebytego', build: 'AWS: run the clinic tracker on EC2 (or ECS) with RDS Postgres free tier' },
      { dsa: [p('Decode Ways', 'decode-ways'), p('Coin Change', 'coin-change')], learn: 'Databases: SQL vs NoSQL, replication, sharding, partition keys', learnRes: 'sdp', build: 'AWS: store patient documents in S3 with pre-signed URLs' },
      { dsa: [p('Maximum Product Subarray', 'maximum-product-subarray'), p('Word Break', 'word-break')], learn: 'Consistent hashing', learnRes: 'bytebytego', build: 'Implement consistent hashing with virtual nodes in Java' },
      { dsa: [p('Longest Increasing Subsequence', 'longest-increasing-subsequence'), p('Partition Equal Subset Sum', 'partition-equal-subset-sum')], learn: 'Message queues: Kafka basics (topics, partitions, consumer groups)', learnRes: 'kafka', build: 'Send WhatsApp notifications through a queue (SQS or Kafka in Docker)' },
    ],
    sunday: 'Re-solve all 12 DP problems of the week, tabulation only',
  },
  {
    n: 10, month: 3, title: '2-D dynamic programming + resume ready',
    concept: 'Striver: DP on grids and DP on strings', conceptRes: 'striver',
    days: [
      { dsa: [p('Unique Paths', 'unique-paths'), p('Longest Common Subsequence', 'longest-common-subsequence')], learn: 'CAP theorem; strong vs eventual consistency', learnRes: 'sdp', build: 'Write when you’d pick Postgres vs DynamoDB vs Cassandra, with reasons' },
      { dsa: [p('Best Time to Buy and Sell Stock with Cooldown', 'best-time-to-buy-and-sell-stock-with-cooldown'), p('Coin Change II', 'coin-change-ii')], learn: 'Interview framework: requirements → APIs → data model → design → deep dives', learnRes: 'hellointerview', build: 'Practise the framework on “design a parking-lot booking service” (30 min)' },
      { dsa: [p('Target Sum', 'target-sum'), p('Interleaving String', 'interleaving-string')], learn: 'HLD problem: URL shortener', learnRes: 'hellointerview', build: 'Draw it on Excalidraw; estimate QPS and storage' },
      { dsa: [p('Longest Increasing Path in a Matrix', 'longest-increasing-path-in-a-matrix', 'Hard'), p('Edit Distance', 'edit-distance')], learn: 'Resume final: match keywords from 5 real job posts (see Jobs tab)', learnRes: 'overleaf', build: 'Get 2 people to review the resume; fix everything they flag' },
      { dsa: [p('Distinct Subsequences', 'distinct-subsequences', 'Hard'), p('Burst Balloons', 'burst-balloons', 'Hard')], learn: 'Referral strategy: find IIT Madras alumni on LinkedIn at target companies', learnRes: 'linkedin', build: 'Make a tracker of 30 target companies + 1 alum each' },
      { dsa: [], dsaTask: 'Re-solve 4 DP problems from Week 9 in 80 minutes', learn: 'HLD problem: distributed rate limiter', learnRes: 'bytebytego', build: 'Write the design (Redis + sliding window) in 1 page' },
    ],
    sunday: 'Mixed timed contest; update LinkedIn headline and About section',
  },
  {
    n: 11, month: 3, title: 'Greedy, intervals, bits + referrals',
    concept: 'NeetCode roadmap: Greedy, Intervals, Bit Manipulation intros', conceptRes: 'neetcode',
    days: [
      { dsa: [p('Maximum Subarray', 'maximum-subarray'), p('Jump Game', 'jump-game'), p('Jump Game II', 'jump-game-ii')], learn: 'Referral outreach: short message template (role, 2 lines about you, ask)', learnRes: 'linkedin', build: 'Send 5 referral messages' },
      { dsa: [p('Gas Station', 'gas-station'), p('Hand of Straights', 'hand-of-straights'), p('Merge Triplets to Form Target Triplet', 'merge-triplets-to-form-target-triplet')], learn: 'HLD problem: notification system (link to your WhatsApp feature)', learnRes: 'bytebytego', build: 'Write the design; this is your strongest story — practise telling it' },
      { dsa: [p('Partition Labels', 'partition-labels'), p('Valid Parenthesis String', 'valid-parenthesis-string')], learn: 'HLD problem: chat system (WhatsApp)', learnRes: 'hellointerview', build: 'Draw it; explain WebSockets vs long polling' },
      { dsa: [p('Insert Interval', 'insert-interval'), p('Merge Intervals (re-solve)', 'merge-intervals'), p('Non-overlapping Intervals', 'non-overlapping-intervals')], learn: 'Job search: apply on careers pages (Salesforce, Rippling, Databricks, Razorpay)', learnRes: 'linkedin', build: 'Send 5 more referral messages + 5 applications' },
      { dsa: [p('Minimum Number of Arrows to Burst Balloons', 'minimum-number-of-arrows-to-burst-balloons'), p('Minimum Interval to Include Each Query', 'minimum-interval-to-include-each-query', 'Hard')], learn: 'HLD problem: news feed / Twitter timeline (fan-out on write vs read)', learnRes: 'hellointerview', build: 'Write the trade-offs table for fan-out' },
      { dsa: [p('Single Number', 'single-number', 'Easy'), p('Number of 1 Bits', 'number-of-1-bits', 'Easy'), p('Counting Bits', 'counting-bits', 'Easy'), p('Reverse Bits', 'reverse-bits', 'Easy'), p('Missing Number', 'missing-number', 'Easy')], learn: 'Behavioral: STAR method', learnRes: 'star', build: 'Write 6 STAR stories: conflict, failure, ownership, impact, learning, deadline' },
    ],
    sunday: 'Timed contest; follow up on every referral message',
  },
  {
    n: 12, month: 3, title: 'Math & matrix, gaps, HLD + AI backend',
    concept: 'NeetCode roadmap: Math & Geometry intro', conceptRes: 'neetcode',
    days: [
      { dsa: [p('Sum of Two Integers', 'sum-of-two-integers'), p('Reverse Integer', 'reverse-integer'), p('Rotate Image', 'rotate-image'), p('Spiral Matrix', 'spiral-matrix')], learn: 'HLD problem: distributed job scheduler', learnRes: 'hellointerview', build: 'Write the design; connect it to your calendar-agent ideas' },
      { dsa: [p('Set Matrix Zeroes', 'set-matrix-zeroes'), p('Happy Number', 'happy-number', 'Easy'), p('Plus One', 'plus-one', 'Easy'), p('Multiply Strings', 'multiply-strings')], learn: 'HLD problem: ticket booking at scale (BookMyShow)', learnRes: 'hellointerview', build: 'Draw it; focus on seat locking and payments' },
      { dsa: [], dsaTask: 'Timed set: 3 mixed mediums in 75 minutes', learn: 'HLD problem: payment system (idempotency, ledger, retries)', learnRes: 'bytebytego', build: 'Write how you’d guarantee exactly-once charging' },
      { dsa: [], dsaTask: 'Any NeetCode 150 problem still unsolved', learn: 'AI in backend jobs: calling an LLM API from Spring (Spring AI), RAG basics', learnRes: 'springai', build: 'Add a small LLM feature to the clinic tracker (e.g. summarise a day’s queue)' },
      { dsa: [], dsaTask: 'Re-solve your worst 5 from the revision list', learn: 'HLD mock with a friend or Claude', learnRes: 'hellointerview', build: 'Follow up on referrals; apply to 10 roles' },
      { dsa: [], dsaTask: 'Timed contest-style set (4 problems, 90 minutes)', learn: 'Say your STAR stories out loud; record and re-listen', learnRes: 'star', build: 'Update resume with the AWS + AI work' },
    ],
    sunday: 'Month 3 checkpoint test (see Progress tab)',
    checkpoint: ['All NeetCode 150 problems attempted', 'Solve 1 unseen DP medium in 30 minutes', 'URL shortener + notification designs in 40 min each', 'Referrals sent to 20+ companies; 6 STAR stories written'],
  },
  {
    n: 13, month: 4, title: 'Salesforce + Atlassian prep',
    concept: 'Read 5 recent interview experiences for the company of the day', conceptRes: 'lcDiscuss',
    days: [
      { dsa: [], dsaTask: 'Interview simulation: 2 mediums in 60 minutes, speaking out loud', learn: 'Salesforce: read 5 recent interview experiences; list repeated questions', learnRes: 'lcDiscuss', build: 'Make a Salesforce question bank (DSA, Java, OOP, SQL)' },
      { dsa: [], dsaTask: 'Solve 4 problems from the Salesforce question bank', learn: 'Salesforce: Java, OOP, design patterns and SQL questions', learnRes: 'baeldung', build: 'Answer 10 Java/OOP questions out loud, 2 minutes each' },
      { dsa: [], dsaTask: 'Interview simulation: 2 mediums in 60 minutes', learn: 'Atlassian: read 5 interview experiences + Atlassian company values', learnRes: 'lcDiscuss', build: 'Make an Atlassian question bank' },
      { dsa: [], dsaTask: 'Solve 4 problems from the Atlassian question bank', learn: 'One LLD problem from the Atlassian experiences', learnRes: 'awesomeLld', build: 'Code it in 60 minutes with tests' },
      { dsa: [], dsaTask: 'DSA mock with a friend or Claude', learn: 'Map your 6 STAR stories to Atlassian’s values', learnRes: 'star', build: 'Rewrite the 2 weakest stories' },
      { dsa: [], dsaTask: 'Timed contest-style set', learn: 'Pipeline review: which applications replied?', learnRes: 'linkedin', build: 'Apply or follow up on 10 roles' },
    ],
    sunday: 'Contest + revise the week’s question banks',
  },
  {
    n: 14, month: 4, title: 'Rippling, Databricks, Razorpay prep',
    concept: 'Read 5 recent interview experiences for the company of the day', conceptRes: 'lcDiscuss',
    days: [
      { dsa: [], dsaTask: 'Interview simulation: 2 mediums in 60 minutes', learn: 'Rippling: read 5 recent interview experiences', learnRes: 'lcDiscuss', build: 'Make a Rippling question bank' },
      { dsa: [], dsaTask: 'Solve 4 problems from the Rippling question bank', learn: 'Machine coding: build a working feature in 60–90 minutes', learnRes: 'awesomeLld', build: 'Machine-coding practice: in-memory key-value store with TTL + tests' },
      { dsa: [], dsaTask: 'Interview simulation: 1 hard + 1 medium in 75 minutes', learn: 'Databricks + Razorpay: read interview experiences', learnRes: 'lcDiscuss', build: 'Make question banks for both' },
      { dsa: [], dsaTask: 'Solve 4 problems from those banks', learn: 'HLD problem: file storage (Dropbox) or distributed key-value store', learnRes: 'hellointerview', build: 'Write the design in 40 minutes, timed' },
      { dsa: [], dsaTask: 'Full mock loop: DSA 45 + LLD 45 + behavioral 30', learn: 'Note every weak spot from the loop', learnRes: 'star', build: 'Fix plan: 1 action per weak spot' },
      { dsa: [], dsaTask: 'Timed contest-style set', learn: 'Follow up on referrals and applications', learnRes: 'linkedin', build: 'Send 5 new referral requests' },
    ],
    sunday: 'Contest + revise the week’s question banks',
  },
  {
    n: 15, month: 4, title: 'Interview mode',
    concept: 'Your own notebook: patterns section', conceptRes: 'neetcode',
    days: [
      { dsa: [], dsaTask: 'Warm-up: 2 easies + 1 medium', learn: '“Why this company” answer for each company in your pipeline', learnRes: 'star', build: 'Write 3 questions to ask each interviewer' },
      { dsa: [], dsaTask: 'One problem per pattern: hashing, two pointers, sliding window, binary search', learn: 'Re-do URL shortener and notification system in 30 minutes each', learnRes: 'hellointerview', build: 'Note what you forgot' },
      { dsa: [], dsaTask: 'One problem per pattern: trees, graphs, heaps, backtracking', learn: 'Salary prep: check ranges on Levels.fyi and AmbitionBox; decide your number', learnRes: 'levels', build: 'Write your negotiation script (current CTC, expected, notice)' },
      { dsa: [], dsaTask: 'DSA mock with a friend or Claude', learn: 'Debrief every real interview so far: questions + what went wrong', learnRes: 'star', build: 'Re-solve every real interview question you got' },
      { dsa: [], dsaTask: 'One problem per pattern: DP, greedy, intervals', learn: 'Re-do chat system design in 30 minutes', learnRes: 'hellointerview', build: 'Apply or follow up on 10 roles' },
      { dsa: [], dsaTask: 'Timed contest-style set', learn: 'Full mock loop', learnRes: 'star', build: 'Fix the weakest area from the loop' },
    ],
    sunday: 'Contest + rest',
  },
  {
    n: 16, month: 4, title: 'Final polish',
    concept: 'Your own notebook, start to end', conceptRes: 'neetcode',
    days: [
      { dsa: [], dsaTask: '1 medium + read the notebook (arrays → linked list)', learn: 'Interviews and applications', learnRes: 'linkedin', build: 'Follow up on every open process' },
      { dsa: [], dsaTask: '1 medium + read the notebook (trees → DP)', learn: 'Re-solve every question from your real interviews', learnRes: 'lcDiscuss', build: 'Update the question log' },
      { dsa: [], dsaTask: 'Full mock loop', learn: 'Fix the weakest area from the loop', learnRes: 'star', build: 'One more mock on that area' },
      { dsa: [], dsaTask: 'Re-solve the 10 problems you got wrong most often', learn: 'Revise design patterns + your 5 strongest LLD answers', learnRes: 'refactoring', build: 'Explain each LLD answer out loud in 5 minutes' },
      { dsa: [], dsaTask: '2 easies only, to stay sharp', learn: 'Prepare 3 questions to ask each interviewer', learnRes: 'star', build: 'Rest early' },
      { dsa: [], dsaTask: 'Review all 16 weeks', learn: 'Plan the next 4 weeks around remaining gaps', learnRes: 'neetcode', build: 'Write the next plan' },
    ],
    sunday: 'Rest. You did 16 weeks.',
    checkpoint: ['Pass 3 full mock loops in a row', 'Interviews done at 5+ target companies'],
  },
];

export const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function problemUrl(pr: Problem): string {
  if (pr.url) return pr.url;
  return `https://leetcode.com/problems/${pr.slug}/`;
}

export function videoUrl(pr: Problem): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent('neetcode ' + pr.name.replace(/\s*\(.*\)$/, ''))}`;
}
