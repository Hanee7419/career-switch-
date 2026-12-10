---
id: 11-04
title: Testing the pipeline
minutes: 45
summary: A test strategy for a bot that talks to five external services — the test pyramid, a fixtures folder of real data, fakes behind your interfaces, golden-file tests, Spring integration tests with a temp vault and a fake Telegram, controlling time, and an on-demand self-test on the server.
keywords: testing strategy test pyramid unit tests integration tests fixtures fakes mocks interfaces golden files snapshot springboottest test profile temp directory mockrestserviceserver clock fixed testcontainers self test smoke test ci github actions
---

Your bot depends on Telegram, Instagram, an OCR engine, a speech model, an LLM and Dropbox — all slow, rate-limited, sometimes down, and some non-deterministic. If your tests call them, tests are slow, flaky and burn quota. The design choices you made along the way — interfaces, pure functions, injected clocks — exist largely so you can test **without** them.

## The test pyramid

```flow
Many fast unit tests | parsers, cleaners, ensureLine, classify -> Some integration tests | Spring context, temp vault, fake HTTP -> A few end-to-end checks | a real post, by hand or a self-test
```

Most tests should be small and fast (milliseconds, no network). A handful check that the pieces work together. Very few touch real services — and never in an automatic test run.

## The fixtures folder: real data, captured once

Throughout the course you saved real artefacts. Collect them:

```text
src/test/resources/fixtures/
├── telegram/       update-carousel.json, update-reel.json, update-text-before-link.json, callback-retry.json
├── instagram/      gallery-dl-meta-01.json, yt-dlp-info.json, gallery-dl-401.txt, yt-dlp-429.txt
├── ocr/            slide-dark.png, slide-code.png (+ golden .txt files from lesson 06-02)
├── source-text/    carousel-constructor-injection.txt, reel-kafka.txt
├── llm/            notes-valid.json, notes-duplicate-concepts.json, notes-invented-quote.json, notes-truncated.txt
└── vault/          Concepts/Constructor injection.md (with existing insights), Topics/Spring.md
```

Real data finds real bugs: the emoji before a link, the stray `|` in an OCR line, the yt-dlp message that changed wording. Every time production surprises you, **save the surprise as a fixture and write a test for it**.

## Unit tests: the pure parts

These have no dependencies at all:

| Class | What to assert |
|---|---|
| `InstagramLinks` | Every known URL shape → right shortcode; non-posts rejected (05-01) |
| Update handler helpers | `extractUrls` and `command` on the Telegram fixtures (04-03) |
| `GalleryDlDownloader.classify` | Each saved failure output → temporary or permanent (05-04) |
| Text cleaning | Repeated lines removed, joins correct, dedupe works (06-06) |
| `problems()` validator | Duplicates, forbidden characters, invented evidence caught (07-06) |
| `conceptKey`, `cosine` | Collisions and similarities as expected (07-08) |
| `Sections.ensureLine`, `frontmatter`, `safeFileName` | Idempotent, valid, safe (08-03, 08-06) |
| `backoff`, `CircuitBreaker` | Growth, cap, open/close behaviour (11-03) |

## Fakes behind your interfaces

For classes that *use* external services, give them fakes. Because `Pipeline` depends on interfaces (lesson 03-02), a fake is a few lines:

```java
class FakeLlm implements LlmClient {
    private final Deque<String> answers = new ArrayDeque<>();
    final List<List<ChatMessage>> calls = new ArrayList<>();
    FakeLlm answer(String json) { answers.add(json); return this; }
    @Override public String complete(List<ChatMessage> messages, double t, int max, Object fmt) {
        calls.add(messages);
        if (answers.isEmpty()) throw new TemporaryFailureException("no more fake answers", Duration.ZERO, null);
        return answers.removeFirst();
    }
}

@Test
void repairsInvalidOutputOnce() {
    var llm = new FakeLlm().answer(read("llm/notes-duplicate-concepts.json")).answer(read("llm/notes-valid.json"));
    var service = new KnowledgeService(llm, validator, json);
    PostNotes notes = service.extract(read("source-text/carousel-constructor-injection.txt"), List.of());
    assertEquals(2, llm.calls.size());                                   // it retried once…
    assertTrue(llm.calls.get(1).getLast().content().contains("duplicate concept"));   // …explaining the problem
    assertFalse(notes.ideas().isEmpty());
}
```

Fakes beat mocking frameworks here: they're plain code, readable, and reusable across tests. (Mockito is fine too — use whichever reads better.)

## Golden-file tests for notes

From lesson 08-06: run `plan()` on fixture inputs and compare the Markdown with checked-in expected files. When you **intentionally** change the note format, regenerate the expected files and review the diff in Git — the diff *is* the review of your format change.

## Integration tests with Spring

Some bugs only appear when the real wiring runs: config binding, bean conditions, SQL against SQLite. Use `@SpringBootTest` with a test profile, a temporary vault and database, and fake HTTP:

```java
@SpringBootTest
@ActiveProfiles("test")
class PipelineIT {
    @TempDir static Path tmp;

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry r) {
        r.add("bot.vault.path", () -> tmp.resolve("vault").toString());
        r.add("spring.datasource.url", () -> "jdbc:sqlite:" + tmp.resolve("test.db"));
    }

    @TestConfiguration
    static class Fakes {
        @Bean @Primary Downloader downloader() { return new FixtureDownloader("instagram/gallery-dl-meta-01.json", "ocr/slide-dark.png"); }
        @Bean @Primary LlmClient llm() { return new FakeLlm().answer(read("llm/notes-valid.json")); }
    }

    @Autowired JobRepository jobs;
    @Autowired JobRunner runner;

    @Test
    void aSharedPostBecomesNotes() throws Exception {
        jobs.enqueue(1L, "https://www.instagram.com/p/DAbc123XyZ/", "DAbc123XyZ");
        runner.runNextJob();
        assertTrue(Files.exists(tmp.resolve("vault/Concepts/Constructor injection.md")));
        try (var s = Files.list(tmp.resolve("vault/Sources"))) { assertEquals(1, s.count()); }
    }
}
```

The test profile (`application-test.yml`) disables the real poller (e.g. `bot.telegram.enabled: false` with `@ConditionalOnProperty` on the poller) so tests never contact Telegram.

## Controlling time

Retries, backoff and "older than a day" cleanups depend on time. Because components take a `Clock` (lesson 03-02), tests use a fixed one — or a small mutable fake you can advance:

```java
class TestClock extends Clock {
    private Instant now = Instant.parse("2026-12-10T03:00:00Z");
    void advance(Duration d) { now = now.plus(d); }
    @Override public Instant instant() { return now; }
    @Override public ZoneId getZone() { return ZoneOffset.UTC; }
    @Override public Clock withZone(ZoneId z) { return this; }
}
```

"A job scheduled for retry in 4 minutes isn't claimed at 3 minutes, but is at 5" becomes a 10-line test that runs instantly.

## The one real end-to-end check: a self-test

Automatic tests never touch Instagram or real APIs. But you still want to know the real chain works on the server. Add a `/selftest` command (allow-listed, lesson 11-01) that runs the pipeline on one **known public post** into a scratch folder and reports each stage's time and result:

```text
🧪 Self-test
✅ download 6.2s · ✅ ocr 2.1s · ✅ llm 4.8s · ✅ notes (dry run)
yt-dlp 2026.xx · gallery-dl 1.x · model: <flash model>
```

Run it after each deploy (lesson 10-07) and from the nightly timer after tool upgrades.

## Run tests automatically

`./mvnw package` already runs tests before building the jar, so a failing test blocks a deploy. Optionally add a GitHub Actions workflow that runs `./mvnw test` on every push — free for public repositories — so you see a red mark before you even deploy.

## Try it

1. Create the fixtures folder and move every artefact you've saved so far into it, named clearly.
2. Write unit tests for at least five rows of the unit-test table.
3. Write `FakeLlm` and the `repairsInvalidOutputOnce` test.
4. Write one `@SpringBootTest` integration test with a temp vault, the SQLite test database and fakes, proving a shared post becomes notes.
5. Implement `/selftest` and run it.

## Check yourself

**Q:** Why should automatic tests never call real Instagram or LLM APIs?

**A:** They're slow, rate-limited, sometimes unavailable and non-deterministic, and they consume quota. Tests would be flaky and could get accounts limited. Fakes and fixtures make tests fast and repeatable.

**Q:** What makes fakes easy to use in this codebase?

**A:** The pipeline depends on interfaces (`LlmClient`, `Downloader`, `OcrEngine`…) injected through constructors, so a test can pass a small hand-written implementation instead of the real one.

**Q:** How do you test retry timing without waiting?

**A:** Inject a `Clock` everywhere and use a fixed or manually advanced test clock, so the test moves time forward instantly and checks the behaviour at each point.

**Q:** What's the purpose of `/selftest` if you already have automated tests?

**A:** Automated tests use fakes, so they can't detect real-world breakage like an Instagram change, expired cookies or an API change. The self-test runs the real chain on a known post, on the real server, on demand.

## Go deeper

- [Spring Boot reference: Testing](https://docs.spring.io/spring-boot/reference/testing/index.html) — `@SpringBootTest`, test slices and more.
- [Martin Fowler: The Practical Test Pyramid](https://martinfowler.com/articles/practical-test-pyramid.html) — a thorough, practical guide.
