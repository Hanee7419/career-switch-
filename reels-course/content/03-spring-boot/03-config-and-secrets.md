---
id: 03-03
title: Configuration, profiles and keeping secrets out of code
minutes: 40
summary: application.yml, where values can come from and which wins, typed and validated configuration with records, dev vs prod profiles, and the safe way to feed tokens to the bot locally and on a server.
keywords: application.yml properties configurationproperties record validation notblank profiles dev prod environment variables relaxed binding placeholder spring.config.import .env secrets precedence
---

Your bot needs many settings: the Telegram token, the vault path, tool locations, which OCR engine, LLM model names, timeouts, your Telegram user ID. Hard-coding any of them means editing code to change them, and hard-coding *secrets* means leaking them. Spring Boot's configuration system solves both.

## application.yml

Settings live in `src/main/resources/application.yml` (or `.properties` — same thing, different syntax). YAML uses indentation for nesting:

```yaml
bot:
  telegram:
    token: ${TELEGRAM_BOT_TOKEN}          # read from an environment variable
    allowed-user-id: ${TELEGRAM_ALLOWED_USER_ID}
    poll-timeout: 30s
  vault:
    path: /home/hanisha/lab/test-vault
    sources-folder: Sources
    concepts-folder: Concepts
  tools:
    gallery-dl: /home/hanisha/.local/bin/gallery-dl
    yt-dlp: /home/hanisha/.local/bin/yt-dlp
    ffmpeg: /usr/bin/ffmpeg
    tesseract: /usr/bin/tesseract
  ocr:
    engine: tesseract
    languages: eng+hin
```

`${TELEGRAM_BOT_TOKEN}` is a **placeholder**: Spring replaces it with the value of that environment variable (or another property of that name). If it's missing, startup fails with "Could not resolve placeholder" — good, you *want* to fail fast without a token. You can give a default for non-secrets: `${BOT_POLL_TIMEOUT:30s}`.

## Typed configuration with records

Reading values one at a time with `@Value("${bot.vault.path}")` works but scatters config everywhere. Better: bind a whole section into a **record**:

```java
@ConfigurationProperties(prefix = "bot")
@Validated
public record BotProperties(
        @Valid @NotNull Telegram telegram,
        @Valid @NotNull Vault vault,
        @Valid @NotNull Tools tools) {

    public record Telegram(@NotBlank String token, long allowedUserId, Duration pollTimeout) { }
    public record Vault(@NotNull Path path, @NotBlank String sourcesFolder, @NotBlank String conceptsFolder) { }
    public record Tools(@NotBlank String galleryDl, @NotBlank String ytDlp, @NotBlank String ffmpeg, @NotBlank String tesseract) { }
}
```

Turn it on once:

```java
@SpringBootApplication
@ConfigurationPropertiesScan          // finds @ConfigurationProperties records
public class ReelsbotApplication { … }
```

And inject it like any bean:

```java
@Service
public class NoteWriter {
    private final Path sources;
    public NoteWriter(BotProperties props) {
        this.sources = props.vault().path().resolve(props.vault().sourcesFolder());
    }
}
```

What you get for free:

- **Type conversion** — `30s` becomes a `Duration`, a path string becomes a `Path`, `true` becomes a `boolean`.
- **Kebab-case to camelCase** — `sources-folder` binds to `sourcesFolder`.
- **Validation at startup** — with `@Validated` and the Validation starter, a blank token stops the app immediately with a clear message, instead of failing on the first Telegram call.
- **One place to see every setting** the bot uses.

## Where values come from, and who wins

Spring Boot merges many **property sources**. When the same key is set in several, the higher one in this list wins (simplified):

1. Command-line arguments: `java -jar bot.jar --bot.ocr.engine=vision`
2. Environment variables: `BOT_OCR_ENGINE=vision`
3. A profile-specific file **outside** the jar, e.g. `application-prod.yml` next to it or in a `config/` folder
4. `application.yml` **outside** the jar
5. A profile-specific file **inside** the jar
6. `application.yml` **inside** the jar (your defaults)

This ordering is what lets one jar run anywhere: defaults inside the jar, overrides from the environment or a file on each machine.

### Environment variable names (relaxed binding)

Environment variables can't contain dots or dashes, so Spring maps them: **replace dots with underscores, remove dashes, uppercase.**

| Property | Environment variable |
|---|---|
| `bot.ocr.engine` | `BOT_OCR_ENGINE` |
| `bot.telegram.poll-timeout` | `BOT_TELEGRAM_POLLTIMEOUT` |
| `bot.vault.path` | `BOT_VAULT_PATH` |

Notice the dash in `poll-timeout` simply disappears. It's a common source of "why is my env var ignored?".

## Profiles: dev vs prod

A **profile** is a named set of overrides. Keep differences between your laptop and the server in profile files:

```yaml
# application-dev.yml — your laptop
bot:
  vault:
    path: /home/hanisha/lab/test-vault
logging:
  level:
    dev.hanisha.reelsbot: DEBUG
```

```yaml
# application-prod.yml — the server
bot:
  vault:
    path: /var/lib/reelsbot/vault
  tools:
    gallery-dl: /opt/reelsbot/venv/bin/gallery-dl
```

Activate with `--spring.profiles.active=dev` (in IntelliJ's run configuration) or `SPRING_PROFILES_ACTIVE=prod` on the server. The startup log tells you which profile is active — check it whenever paths look wrong.

## Secrets: the safe recipe

Secrets never go in `application.yml` committed to Git. Only **placeholders** do. Then supply real values per environment:

### On your laptop

Option A — environment variables in IntelliJ's run configuration (Run → Edit Configurations → Environment variables).

Option B — a `.env`-style file that Spring imports, kept out of Git:

```yaml
# application.yml
spring:
  config:
    import: optional:file:.env[.properties]
```

```properties
# .env  (listed in .gitignore!)
TELEGRAM_BOT_TOKEN=123456:ABC...
TELEGRAM_ALLOWED_USER_ID=987654321
GEMINI_API_KEY=AIza...
```

`optional:` means "fine if the file doesn't exist" (so the server, which won't have it, still starts). `[.properties]` tells Spring to read the file as properties even though its name doesn't end in `.properties`.

### On the server

You'll put the same `KEY=value` lines in a file readable only by the bot's user (e.g. `/etc/reelsbot/env`, permissions `600`) and point systemd at it with `EnvironmentFile=` (Module 10). The app sees them as environment variables. No secret ever touches the repository.

> [!warning] Don't print your config
> It's tempting to log the whole `BotProperties` at startup to check values. Records generate a `toString()` that includes **every field — the token too**. Either log specific non-secret fields, or override `toString()` in the record that holds secrets to mask them.

```java
public record Telegram(@NotBlank String token, long allowedUserId, Duration pollTimeout) {
    @Override public String toString() {
        return "Telegram[token=***, allowedUserId=" + allowedUserId + ", pollTimeout=" + pollTimeout + "]";
    }
}
```

## Try it

1. Create `BotProperties` with the nested records above, add `@ConfigurationPropertiesScan`, and fill `application.yml` using placeholders for secrets.
2. Start the app *without* `TELEGRAM_BOT_TOKEN` set and read the error. Then set it in IntelliJ and start again.
3. Make the token blank (`TELEGRAM_BOT_TOKEN=` with nothing after it) and confirm `@NotBlank` validation stops startup.
4. Create `application-dev.yml` that changes the vault path, run with the `dev` profile, and log `props.vault().path()` from a `CommandLineRunner`.
5. Override `bot.ocr.engine` three ways — in `application.yml`, as an environment variable `BOT_OCR_ENGINE`, and as a `--bot.ocr.engine=…` argument — and confirm the precedence order by logging which value wins.
6. Add the `toString()` override to mask the token and log the whole properties object to confirm the token doesn't appear.

## Check yourself

**Q:** Which environment variable sets `bot.telegram.poll-timeout`?

**A:** `BOT_TELEGRAM_POLLTIMEOUT` — dots become underscores, dashes are removed, and everything is uppercased.

**Q:** Why use `@ConfigurationProperties` records with `@Validated` instead of scattered `@Value` fields?

**A:** You get all settings in one typed, documented place, automatic conversion (durations, paths), and validation that fails at startup with a clear message if something is missing or invalid — instead of failing later at runtime.

**Q:** Where should the real Telegram token live on your laptop and on the server?

**A:** Never in committed files. On the laptop: an environment variable in the run configuration or a git-ignored `.env` file imported with `optional:file:.env[.properties]`. On the server: a root-owned, permission-restricted environment file loaded by systemd.

**Q:** Why can logging a configuration record leak secrets?

**A:** A record's generated `toString()` includes every component, so the token would be printed in full. Mask it with a custom `toString()` or log only non-secret fields.

## Go deeper

- [Spring Boot reference: Externalized configuration](https://docs.spring.io/spring-boot/reference/features/external-config.html) — every property source and the precedence order.
- [Spring Boot reference: Profiles](https://docs.spring.io/spring-boot/reference/features/profiles.html) — activating and combining profiles.
