---
id: 03-01
title: What Spring Boot is and what happens when it starts
minutes: 35
summary: Spring vs Spring Boot, starters and auto-configuration, generating the bot's project, and a step-by-step tour of what happens between `main()` and "Started in 2.1 seconds".
keywords: spring framework spring boot inversion of control application context starter auto-configuration start.spring.io pom.xml maven wrapper springbootapplication startup log embedded server spring boot 4 webmvc starter
---

You use Spring Boot at work, but day-to-day work often hides *why* things happen. For this project you'll set up a Spring Boot app from nothing, so it's worth understanding what the framework actually does for you — and what it costs.

## Spring vs Spring Boot

- **Spring Framework** is a toolkit whose core idea is the **container**: instead of your code creating and connecting objects with `new`, you describe your classes and Spring creates them, wires them together and manages their lifecycle. This is called **inversion of control** — the framework calls your code, not the other way round.
- **Spring Boot** sits on top and removes setup work:
  - **Starters** — one dependency that pulls in a coherent set of libraries (e.g. a web server, JSON, validation).
  - **Auto-configuration** — "you have the Jackson library and a web starter on the classpath? Then you probably want a JSON mapper and an HTTP message converter" — and it creates them for you, unless you define your own.
  - **Externalised configuration** — `application.yml`, environment variables and command-line flags, all merged with clear priority rules.
  - **A runnable jar** — `java -jar bot.jar` with everything inside.

> [!analogy] Picture it
> Spring Framework is a well-stocked kitchen. Spring Boot is the same kitchen with the stove already lit, the pans on the right burners and a note saying "change anything you like". You still cook — you just don't plumb the gas line first.

## Does a bot even need a web framework?

Your bot mostly makes **outgoing** calls (Telegram, LLMs, Dropbox). Strictly, it doesn't need to serve HTTP at all. But including the web starter gives you two useful things cheaply:

1. A tiny HTTP server for a **health check** (`/actuator/health`) that tells you "the bot is alive" (lesson 03-07).
2. A process that **keeps running** — a Spring Boot app with no web server exits as soon as startup finishes, unless something else keeps it alive (your polling thread would, but it's easy to get wrong).

So you'll include it, bound to `localhost` only.

## Generate the project

Go to **start.spring.io** and choose:

| Setting | Choice | Why |
|---|---|---|
| Project | Maven | Matches what you use at work; the course examples use it |
| Language | Java | |
| Spring Boot | the latest stable (non-SNAPSHOT, non-M/RC) version | |
| Group / Artifact | `dev.yourname` / `reelsbot` | Becomes your base package |
| Packaging | Jar | |
| Java | 21 (or 25) | LTS versions |
| Dependencies | **Spring Web**, **Spring Boot Actuator**, **JDBC API**, **Validation** | Web server + health, database access, config validation |

Download, unzip into `~/lab/reels-bot`, open in IntelliJ.

> [!info] Spring Boot 4 renamed some starters
> In Spring Boot 4, "Spring Web" adds `spring-boot-starter-webmvc` (it was `spring-boot-starter-web` in Boot 3), and JSON uses Jackson 3 (`tools.jackson` packages). Tutorials written for Boot 3 still teach the right *ideas*; just expect some names and imports to differ.

## What's in the project

```text
reelsbot/
├── mvnw, mvnw.cmd, .mvn/          ← Maven Wrapper: builds with the right Maven version, no install needed
├── pom.xml                        ← dependencies and build configuration
└── src/
    ├── main/java/dev/yourname/reelsbot/ReelsbotApplication.java
    ├── main/resources/application.properties   ← rename to application.yml if you prefer YAML
    └── test/java/…/ReelsbotApplicationTests.java
```

The `pom.xml` starts with a **parent**:

```xml
<parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>…</version>
</parent>
```

The parent manages **versions** for hundreds of libraries, chosen to work together. That's why your starter dependencies have no `<version>` tag. When you add a library Spring Boot doesn't manage (like the SQLite driver later), you specify the version yourself.

## The main class

```java
@SpringBootApplication
public class ReelsbotApplication {
    public static void main(String[] args) {
        SpringApplication.run(ReelsbotApplication.class, args);
    }
}
```

`@SpringBootApplication` is three annotations in one:

- `@Configuration` — this class can define beans.
- `@EnableAutoConfiguration` — turn on Boot's auto-configuration.
- `@ComponentScan` — find your classes annotated with `@Component`, `@Service`, etc. **in this package and below**. That's why the main class sits in the root package — a class in a sibling package wouldn't be found.

## What happens when it starts

Run it with `./mvnw spring-boot:run` (or the green arrow in IntelliJ) and watch the log. Behind those lines, this sequence happens:

```flow
main() -> SpringApplication.run -> Load config | yml, env vars, args -> Create the container -> Scan for your classes -> Auto-configure | beans you didn't define -> Create beans | and inject dependencies -> Start web server -> Run startup hooks -> Ready
```

1. **Load configuration** from all sources and decide which **profile** is active (lesson 03-03).
2. **Create the application context** — the container that will hold every object.
3. **Scan** your packages for annotated classes and register them as bean definitions.
4. **Auto-configuration** adds bean definitions for things you didn't define yourself, based on what's on the classpath and in config. (Run with `--debug` to see a "conditions evaluation report" explaining every decision.)
5. **Create the beans** in dependency order, injecting each one's dependencies through its constructor (lesson 03-02). If a dependency is missing or two beans need each other, startup **fails here** with a long but readable message.
6. **Start the embedded web server** (Tomcat by default) on port 8080.
7. **Run startup hooks**: `CommandLineRunner`/`ApplicationRunner` beans and lifecycle beans — this is where your bot's polling loop will start (lesson 03-06).
8. Log **"Started ReelsbotApplication in 2.1 seconds"** and publish an `ApplicationReadyEvent`.

### Reading the startup log

```text
 :: Spring Boot ::                (v4.x.x)
INFO  ReelsbotApplication : Starting ReelsbotApplication using Java 21.0.x with PID 12345
INFO  ReelsbotApplication : No active profile set, falling back to 1 default profile: "default"
INFO  TomcatWebServer     : Tomcat initialized with port 8080 (http)
INFO  TomcatWebServer     : Tomcat started on port 8080 (http) with context path '/'
INFO  ReelsbotApplication : Started ReelsbotApplication in 2.103 seconds (process running for 2.5)
```

Each line answers a question: which Java, which profile, which port. When something fails, scroll up to the **first** `ERROR` or the line starting with `***************************` — Spring prints a "APPLICATION FAILED TO START" box with a description and an "Action:" suggestion, which is usually exactly right.

## The cost of magic

Auto-configuration is convenient until something surprising happens and you don't know where a bean came from. Three habits keep you in control:

1. **Prefer explicit configuration** for anything important to the bot (timeouts, paths, the HTTP client). Define it yourself in a `@Configuration` class so it's visible in your code.
2. **Use `--debug`** when something behaves unexpectedly, and read the conditions report.
3. **Keep dependencies lean.** Every starter you add brings auto-configuration with it. Add only what you use.

## Try it

1. Generate the project on start.spring.io with the settings above, open it, and run it. Find each of the five startup log lines shown in this lesson.
2. Run it with `./mvnw spring-boot:run -Dspring-boot.run.arguments=--debug` (or add `--debug` to IntelliJ's program arguments) and find, in the conditions report, one auto-configuration that matched and one that didn't.
3. Move the main class into a sub-package, create a `@Component` class in the original root package, and see whether it's created (add a constructor that prints something). Move things back and explain the result.
4. Run `./mvnw dependency:tree` and find which library provides JSON support and which provides the web server.
5. Break startup on purpose: create two classes that each require the other in their constructors. Read the error box and its suggested action.

## Check yourself

**Q:** What's the difference between Spring Framework and Spring Boot?

**A:** Spring Framework provides the container (inversion of control, dependency injection) and many modules. Spring Boot builds on it with starters, auto-configuration, externalised configuration and runnable jars, so a working app needs almost no setup.

**Q:** Why does the main class live in the root package?

**A:** `@SpringBootApplication` includes `@ComponentScan`, which scans the main class's package and its sub-packages. Putting it at the root means all your feature packages are found.

**Q:** Why do starter dependencies in `pom.xml` usually have no version?

**A:** The `spring-boot-starter-parent` manages versions for them (and many other libraries), choosing combinations that are tested to work together.

**Q:** Startup fails with a long error. Where do you look first?

**A:** At the "APPLICATION FAILED TO START" box (its Description and Action), or the first `ERROR`/root-cause in the log. The last `Caused by` in a stack trace gives the root reason.

## Go deeper

- [Spring Initializr](https://start.spring.io) — generate projects; click "Explore" to preview files before downloading.
- [Spring Boot reference: Getting started](https://docs.spring.io/spring-boot/tutorial/first-application/index.html) — the official first-app tutorial.
- [Spring Boot reference: Auto-configuration](https://docs.spring.io/spring-boot/reference/using/auto-configuration.html) — how it decides what to create.
