---
id: 03-07
title: Logs, health checks and building a runnable jar
minutes: 35
summary: Logging that helps at 2 a.m. (levels, parameters, MDC job context, files), never leaking secrets, an Actuator health check with your own indicators, and packaging the bot as one jar.
keywords: logging slf4j logback log levels parameterized logging mdc logging.file.name rotation structured logging actuator health endpoint healthindicator management.server.address jar maven package java -jar xmx fat jar
---

Once the bot runs on a server, you can't watch it in IntelliJ. **Logs** and a **health check** become your eyes. And to get it onto the server at all, you need to **package** it. This lesson covers all three.

## Logging basics

Spring Boot logs through **SLF4J** (the API you call) backed by **Logback** (the engine that writes). In each class:

```java
private static final Logger log = LoggerFactory.getLogger(JobWorker.class);
```

### Levels: say how important it is

| Level | Use for | Example |
|---|---|---|
| `ERROR` | Something failed and needs your attention | "Job DAbc123XyZ failed after 5 attempts" |
| `WARN` | Unexpected but handled | "Instagram rate limited, retrying in 10 min" |
| `INFO` | Normal milestones, a few per job | "Job DAbc123XyZ done in 48s → Sources/…md" |
| `DEBUG` | Detail for diagnosing | "OCR slide 3: 412 characters, confidence 87" |
| `TRACE` | Extremely detailed | rarely needed |

Set levels per package in `application.yml`:

```yaml
logging:
  level:
    root: INFO
    dev.hanisha.reelsbot: INFO        # DEBUG in application-dev.yml
```

### Parameters, not concatenation

```java
log.info("Job {} done in {} ms", job.shortcode(), elapsed);          // ✅
log.info("Job " + job.shortcode() + " done in " + elapsed + " ms");  // ❌ builds the string even when INFO is off
log.error("Job {} failed", job.shortcode(), exception);               // ✅ exception last → full stack trace logged
```

The `{}` style is cheaper and keeps messages consistent. Passing the exception as the **last argument** (without a `{}` for it) prints its stack trace.

## Context on every line: MDC

When jobs and the poller interleave, a log line like "OCR failed" is useless — *which* post? The **MDC** (Mapped Diagnostic Context) attaches key/value pairs to every log line written by the current thread:

```java
void runJob(JobRow job) {
    try (var ignored = MDC.putCloseable("job", job.shortcode())) {
        log.info("Starting");                  // → ... [job=DAbc123XyZ] Starting
        pipeline.process(job);
        log.info("Done");
    }                                          // removed automatically when the block ends
}
```

Show it in every line by adding it to the log pattern:

```yaml
logging:
  pattern:
    console: "%d{HH:mm:ss.SSS} %-5level [%X{job:-}] %logger{20} - %msg%n"
```

Now `journalctl -u reelsbot | grep DAbc123XyZ` shows the complete story of one post — every stage, in order. This one habit makes debugging the pipeline ten times easier.

## Writing logs to a file

On the server, systemd's journal will capture console output (Module 10), which is usually enough. If you also want files:

```yaml
logging:
  file:
    name: /var/log/reelsbot/bot.log
  logback:
    rollingpolicy:
      max-file-size: 10MB
      max-history: 14          # keep two weeks of rolled files
```

Rotation matters: an unrotated log on a small disk eventually fills it and *stops the bot*.

> [!warning] What must never appear in logs
> - The Telegram token — including inside URLs and exception messages from HTTP libraries.
> - API keys, Dropbox tokens, Instagram cookies.
> - Full message contents of other people (not an issue if only you use the bot — but keep the habit).
>
> Review your log output with `grep` for your token's first characters before deploying. It takes ten seconds.

## Health checks with Actuator

**Spring Boot Actuator** adds operational endpoints. The important one is `/actuator/health`, which answers `{"status":"UP"}` when the app is healthy. Configure it carefully:

```yaml
management:
  server:
    address: 127.0.0.1        # only reachable from the machine itself
    port: 8081
  endpoints:
    web:
      exposure:
        include: health        # expose nothing else
  endpoint:
    health:
      show-details: always     # safe because it's localhost-only
```

On the server: `curl -s localhost:8081/actuator/health | jq`.

### Your own health indicators

"The JVM is running" isn't the same as "the bot works". Teach the health check what *healthy* means for this bot:

```java
@Component
public class PollerHealth implements HealthIndicator {
    private final PollerStats stats;          // updated by the poller after each successful getUpdates
    private final Clock clock;

    public PollerHealth(PollerStats stats, Clock clock) { this.stats = stats; this.clock = clock; }

    @Override
    public Health health() {
        Instant last = stats.lastSuccessfulPoll();
        if (last == null || last.isBefore(Instant.now(clock).minus(Duration.ofMinutes(5)))) {
            return Health.down().withDetail("lastPoll", String.valueOf(last)).build();
        }
        return Health.up().withDetail("lastPoll", last.toString()).build();
    }
}
```

Other indicators worth adding later: "the vault folder is writable", "free disk space above 1 GB", "last job didn't fail with a cookies error". In Module 11 you'll have the bot message you on Telegram when health goes `DOWN`.

## Packaging: one runnable jar

```bash
./mvnw clean package
ls -lh target/*.jar
java -jar target/reelsbot-0.0.1-SNAPSHOT.jar --spring.profiles.active=dev
```

`clean` deletes previous build output; `package` compiles, **runs your tests**, and builds the jar. Spring Boot's Maven plugin creates an executable "fat" jar: your classes plus every dependency jar nested inside, plus a launcher. One file, runnable anywhere with a JDK.

Useful variations:

```bash
./mvnw -DskipTests package          # when you're iterating fast (don't make it a habit)
java -Xmx512m -jar app.jar          # cap the heap — important on small servers
java -jar app.jar --bot.ocr.engine=vision   # override any property on the command line
```

> [!tip] Memory on a small server
> A Spring Boot bot idles at roughly 150–300 MB. Setting `-Xmx` (maximum heap) stops Java from assuming it owns the whole machine, leaving room for `ffmpeg`, `tesseract` and Whisper, which run as separate processes with their own memory.

### Versioning your builds

Change `<version>` in `pom.xml` when you deploy something meaningful (`0.1.0`, `0.2.0`…). Spring Boot can put build info into the health/info endpoints, and you'll always know which version is running on the server — invaluable when "it worked yesterday".

## Try it

1. Add MDC around a fake job in a `CommandLineRunner`, set the console pattern to show `%X{job:-}`, and confirm the job ID appears on every line logged inside the block.
2. Log an exception three ways (in the message with `{}`, as the last argument, with `e.getMessage()`) and compare the output.
3. Add Actuator with the localhost-only config, start the app, and `curl` the health endpoint.
4. Implement `PollerHealth` using a simple bean holding an `Instant` that your poller updates, and make the health go `DOWN` by disconnecting from Wi-Fi for 5+ minutes (or temporarily lowering the threshold).
5. Build the jar, run it with `java -Xmx256m -jar …`, and check memory with `ps -o rss,cmd -C java`.

## Check yourself

**Q:** Why use `log.info("Job {} done", id)` instead of string concatenation?

**A:** The parameterised form only builds the final string if INFO logging is enabled, and keeps message templates consistent. Concatenation always builds the string, wasting work when the level is off.

**Q:** What problem does MDC solve in this bot?

**A:** Logs from different jobs and the poller interleave. MDC tags every log line written while processing a job with that job's shortcode, so you can filter one post's full history out of the log.

**Q:** Why bind the Actuator endpoints to `127.0.0.1` and expose only `health`?

**A:** Actuator can reveal sensitive details (environment, configuration, internals). Binding to localhost means only someone already on the server can reach it, and exposing only `health` minimises what's available even then.

**Q:** What does `./mvnw clean package` produce for a Spring Boot app, and what's special about it?

**A:** An executable "fat" jar containing your compiled classes, all dependency jars nested inside, and a launcher, so `java -jar app.jar` runs the whole application with no other files needed.

## Go deeper

- [Spring Boot reference: Logging](https://docs.spring.io/spring-boot/reference/features/logging.html) — levels, patterns, files and rotation.
- [Spring Boot reference: Actuator endpoints](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html) — health, custom indicators, exposure.
- [Spring Boot Maven plugin](https://docs.spring.io/spring-boot/maven-plugin/index.html) — packaging executable jars.
