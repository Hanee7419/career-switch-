---
id: 03-02
title: Beans and dependency injection, explained slowly
minutes: 40
summary: What a bean is, why constructor injection makes code testable, @Component vs @Bean, choosing between implementations (Tesseract vs a vision model) with configuration, and bean lifecycle.
keywords: bean dependency injection inversion of control constructor injection component service repository configuration bean qualifier primary conditionalonproperty interface implementation singleton scope postconstruct predestroy circular dependency
---

"Dependency injection" sounds abstract, but it solves a very concrete problem your bot has: the pipeline needs an OCR engine, an LLM client, a note writer and a downloader — and you want to **swap any of them** (Tesseract ↔ a vision model, Gemini ↔ a local model) or **fake them in tests** without rewriting the pipeline.

## The problem, without DI

```java
public class Pipeline {
    private final TesseractOcr ocr = new TesseractOcr("/usr/bin/tesseract");
    private final GeminiClient llm = new GeminiClient(System.getenv("GEMINI_KEY"));
    private final NoteWriter notes = new NoteWriter(Path.of("/home/me/vault"));
    // …
}
```

`Pipeline` creates its own collaborators, so:

- It's welded to Tesseract and Gemini. Switching means editing `Pipeline`.
- You can't test it without a real Tesseract, a real API key, and writing to a real vault.
- Configuration (paths, keys) is scattered everywhere.

## The fix: ask for dependencies, don't create them

```java
public class Pipeline {
    private final OcrEngine ocr;
    private final LlmClient llm;
    private final NoteWriter notes;

    public Pipeline(OcrEngine ocr, LlmClient llm, NoteWriter notes) {   // "give me these"
        this.ocr = ocr;
        this.llm = llm;
        this.notes = notes;
    }
}
```

Now `Pipeline` depends on **interfaces** (`OcrEngine`, `LlmClient`) and receives concrete implementations from outside. That's **dependency injection**: dependencies are *injected* through the constructor. Something else decides which implementations to use. In a Spring app, that "something else" is the container.

In a test, you can construct it by hand with fakes:

```java
var pipeline = new Pipeline(slide -> "fake text", new FakeLlm(), new InMemoryNoteWriter());
```

No Spring needed, no network, no disk. This is the single biggest practical benefit of DI.

## Beans

A **bean** is simply an object that the Spring container creates and manages. There are two ways to declare one.

### 1. Annotate your own class

```java
@Service
public class Pipeline {
    public Pipeline(OcrEngine ocr, LlmClient llm, NoteWriter notes) { … }
}
```

`@Component` is the generic annotation; `@Service`, `@Repository` and `@Controller` are the same thing with a clearer name (`@Repository` also translates database exceptions). Spring finds them during component scanning, sees the constructor, finds beans matching each parameter type, and calls it. With a single constructor you don't even need `@Autowired`.

### 2. A `@Bean` method, for things you don't own

You can't put `@Component` on the JDK's `HttpClient` or on `Clock`. Create them in a configuration class instead:

```java
@Configuration
public class InfraConfig {

    @Bean
    HttpClient httpClient() {
        return HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    }

    @Bean
    Clock clock() {
        return Clock.systemUTC();   // inject a Clock instead of calling Instant.now() → time becomes testable
    }
}
```

Any bean can now ask for an `HttpClient` or a `Clock` in its constructor.

> [!tip] Inject time
> Code that calls `Instant.now()` directly is hard to test ("does the retry happen after 5 minutes?"). Inject a `Clock` and call `Instant.now(clock)`. In tests, pass `Clock.fixed(...)` and control time completely.

## Constructor injection only

Spring can also inject into fields (`@Autowired private OcrEngine ocr;`). Don't. Constructor injection is better because:

- Fields can be `final` — dependencies can't change after construction.
- The object can't exist in a half-built state.
- Tests can construct it with plain `new`, no reflection tricks.
- A constructor with eight parameters *visibly* tells you the class does too much.

## One interface, several implementations

Your bot has a real choice to make for OCR. Model it as an interface with two implementations:

```java
public interface OcrEngine {
    String read(Path image);
}

@Component
@ConditionalOnProperty(name = "bot.ocr.engine", havingValue = "tesseract", matchIfMissing = true)
public class TesseractOcr implements OcrEngine { … }

@Component
@ConditionalOnProperty(name = "bot.ocr.engine", havingValue = "vision")
public class VisionLlmOcr implements OcrEngine { … }
```

With `bot.ocr.engine: vision` in `application.yml`, only `VisionLlmOcr` is created; otherwise Tesseract is the default (`matchIfMissing = true`). `Pipeline` never changes — it just asks for an `OcrEngine`. Switching engines becomes a **one-line config change**.

Other ways to choose when several beans match:

| Tool | Use when |
|---|---|
| `@ConditionalOnProperty` | Config decides which one *exists* (best for "engine choice") |
| `@Primary` | Several exist; one is the default |
| `@Qualifier("name")` | Several exist; a specific consumer wants a specific one |
| `List<OcrEngine>` parameter | You want *all* of them (e.g. try each in turn as fallbacks) |

If Spring finds two candidates and you used none of these, startup fails with "expected single matching bean but found 2" — a helpful error, not a mystery.

## Scope and lifecycle

By default every bean is a **singleton**: one instance for the whole application, shared by everyone who asks for it. That's why beans should be **stateless** or thread-safe (lesson 02-08) — the same `NoteWriter` may be used by several threads.

Beans have a lifecycle you can hook into:

```java
@Component
public class ToolCheck {
    @PostConstruct      // after dependencies are injected
    void verifyTools() {
        // e.g. run "tesseract --version" and fail fast if it's missing
    }

    @PreDestroy         // when the application shuts down
    void cleanup() { … }
}
```

Failing fast at startup ("tesseract not found at /usr/bin/tesseract") is far better than failing on the first post at 2 a.m.

> [!mistake] Circular dependencies
> If `A` needs `B` and `B` needs `A`, Spring can't create either, and startup fails. It's almost always a design smell: some shared logic wants to live in a third class `C` that both depend on.

## The bot's wiring, at a glance

```flow
TelegramPoller -> JobQueue
JobWorker -> JobQueue
JobWorker -> Pipeline
Pipeline -> Downloader | GalleryDl or YtDlp
Pipeline -> OcrEngine | Tesseract or Vision
Pipeline -> Transcriber | whisper.cpp or Groq
Pipeline -> KnowledgeService -> LlmClient
Pipeline -> NoteWriter -> VaultPaths
```

Each arrow is a constructor parameter. Each box is a bean. Every box marked "or" is an interface with implementations chosen by config.

## Try it

1. In your Spring project, create the `OcrEngine` interface and two implementations that just return `"tesseract says hi"` and `"vision says hi"`. Use `@ConditionalOnProperty` to choose, and a `CommandLineRunner` bean that prints `ocr.read(Path.of("x"))` at startup. Flip the property and restart.
2. Remove the conditions so both beans exist, restart, and read the "found 2" error. Fix it with `@Primary`, then with `@Qualifier`.
3. Write a plain JUnit test (no Spring) that constructs a `Pipeline`-like class with a lambda fake for `OcrEngine`.
4. Add a `Clock` bean and a `@PostConstruct` method that logs the current time from it.
5. Draw your bot's bean graph in your notes. Mark which ones are interfaces with multiple implementations.

## Check yourself

**Q:** What's the main practical benefit of constructor injection for this project?

**A:** Classes depend on interfaces passed in from outside, so you can swap implementations by configuration and test classes with simple fakes, without network calls, API keys or real files.

**Q:** When do you use `@Bean` instead of `@Component`?

**A:** When you need Spring to manage an object whose class you don't own or can't annotate (like `HttpClient` or `Clock`), or when creating it needs custom setup code.

**Q:** Why should singleton beans be stateless or thread-safe?

**A:** There's one instance shared across the whole application, potentially used by several threads at once. Mutable state inside it could be corrupted by concurrent use.

**Q:** How would you make "which OCR engine" a configuration choice?

**A:** Define an `OcrEngine` interface with one implementation per engine, and annotate each with `@ConditionalOnProperty` on a property like `bot.ocr.engine`, so only the configured implementation becomes a bean.

## Go deeper

- [Spring Framework reference: Dependency injection](https://docs.spring.io/spring-framework/reference/core/beans/dependencies/factory-collaborators.html) — the authoritative explanation.
- [Spring Boot reference: Spring beans and DI](https://docs.spring.io/spring-boot/reference/using/spring-beans-and-dependency-injection.html) — how Boot finds and wires your classes.
