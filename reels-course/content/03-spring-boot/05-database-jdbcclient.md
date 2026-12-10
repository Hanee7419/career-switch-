---
id: 03-05
title: "Remembering things: a small database with SQLite and JdbcClient"
minutes: 45
summary: What the bot must remember between restarts, why SQLite fits, designing the jobs table, schema.sql, JdbcClient queries mapped to records, upserts for idempotency, and transactions.
keywords: database sqlite h2 jdbc jdbcclient datasource hikari schema.sql spring.sql.init table primary key unique constraint upsert on conflict index transaction transactional flyway
---

Your bot has a memory problem. Restart it and it forgets everything: which posts it already processed, which jobs were half done, what the last Telegram `update_id` was, which notes exist. Without memory it will reprocess posts, create duplicate notes, and lose work on every restart. A small database fixes all of this.

## What the bot needs to remember

| Fact | Why |
|---|---|
| Every job: link, shortcode, status, attempts, last error | Resume after restart, retry failures, show history |
| Which shortcodes are done | Don't process the same post twice (**idempotency**) |
| The last Telegram `update_id` | Don't re-read old messages after a restart |
| Which notes exist (title → path) | Faster linking than scanning the vault every time |

## Why SQLite

**SQLite** is a complete SQL database stored in **one file**, with no server process. For a personal bot that's ideal:

- Nothing to install or run beyond a JDBC driver.
- Backup = copy one file.
- Plenty fast for thousands of jobs.

Its main limitation — only one writer at a time — doesn't matter when one worker processes one job at a time. (If you prefer pure Java, **H2** in file mode is a fine alternative; the SQL in this lesson needs only small changes.)

## Setup

Add to `pom.xml` (the **JDBC API** starter from start.spring.io gives you `spring-boot-starter-jdbc`):

```xml
<dependency>
    <groupId>org.xerial</groupId>
    <artifactId>sqlite-jdbc</artifactId>
    <version><!-- latest from Maven Central --></version>
</dependency>
```

Configure the data source:

```yaml
spring:
  datasource:
    url: jdbc:sqlite:${BOT_DB_PATH:./reelsbot.db}
    hikari:
      maximum-pool-size: 1        # SQLite allows one writer; one connection avoids "database is locked"
  sql:
    init:
      mode: always                # run schema.sql at startup (SQLite isn't treated as "embedded")
```

Spring Boot creates a **connection pool** (HikariCP) for you. With SQLite, a pool of one connection is the simplest way to avoid write conflicts.

## Designing the tables

Put this in `src/main/resources/schema.sql`. `IF NOT EXISTS` makes it safe to run on every startup:

```sql
CREATE TABLE IF NOT EXISTS jobs (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id         INTEGER NOT NULL,
    url             TEXT    NOT NULL,
    shortcode       TEXT    NOT NULL UNIQUE,      -- one job per post, ever
    status          TEXT    NOT NULL,             -- QUEUED, RUNNING, DONE, FAILED
    attempts        INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TEXT,                          -- ISO-8601 time; NULL = run now
    last_error      TEXT,
    note_path       TEXT,
    created_at      TEXT    NOT NULL,
    updated_at      TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_jobs_status_next ON jobs(status, next_attempt_at);

CREATE TABLE IF NOT EXISTS kv (                    -- small settings, like the Telegram offset
    k TEXT PRIMARY KEY,
    v TEXT NOT NULL
);
```

Design decisions worth understanding:

- **`shortcode … UNIQUE`** — the database itself guarantees one job per post. Even if your code has a bug and tries to insert twice, the second insert fails or is ignored. Constraints are your last line of defence.
- **An index on `(status, next_attempt_at)`** — the worker constantly asks "which job is due next?"; the index makes that lookup instant.
- **Times as ISO-8601 text** (`2026-12-10T05:20:00Z`) — SQLite has no date type, and ISO strings sort correctly as text.

## JdbcClient: SQL with less boilerplate

Spring's `JdbcClient` (6.1+) is a fluent wrapper around JDBC. You write SQL; it handles connections, parameters and mapping:

```java
public record JobRow(long id, long chatId, String url, String shortcode, String status,
                     int attempts, String lastError) { }

@Repository
public class JobRepository {
    private final JdbcClient db;
    private final Clock clock;

    public JobRepository(JdbcClient db, Clock clock) {
        this.db = db;
        this.clock = clock;
    }

    /** Returns true if a new job was created, false if this post was already known. */
    public boolean enqueue(long chatId, String url, String shortcode) {
        String now = Instant.now(clock).toString();
        int inserted = db.sql("""
                INSERT INTO jobs (chat_id, url, shortcode, status, created_at, updated_at)
                VALUES (:chatId, :url, :shortcode, 'QUEUED', :now, :now)
                ON CONFLICT(shortcode) DO NOTHING
                """)
                .param("chatId", chatId)
                .param("url", url)
                .param("shortcode", shortcode)
                .param("now", now)
                .update();
        return inserted == 1;
    }

    public Optional<JobRow> nextDue() {
        return db.sql("""
                SELECT id, chat_id, url, shortcode, status, attempts, last_error
                FROM jobs
                WHERE status = 'QUEUED' AND (next_attempt_at IS NULL OR next_attempt_at <= :now)
                ORDER BY id
                LIMIT 1
                """)
                .param("now", Instant.now(clock).toString())
                .query(JobRow.class)          // maps columns to record components (chat_id → chatId)
                .optional();
    }

    public void markDone(long id, String notePath) {
        db.sql("UPDATE jobs SET status='DONE', note_path=:p, updated_at=:now WHERE id=:id")
          .param("p", notePath).param("now", Instant.now(clock).toString()).param("id", id)
          .update();
    }
}
```

Notice:

- **Named parameters** (`:shortcode`) — never build SQL by concatenating values. Concatenation enables **SQL injection** (a caption containing `'); DROP TABLE jobs; --` would be executed). Parameters are sent separately from the SQL and can't change its meaning.
- **`query(JobRow.class)`** maps columns to record components by name, converting `snake_case` columns to `camelCase` components.
- **`ON CONFLICT(shortcode) DO NOTHING`** is an **upsert** variant: insert if new, silently skip if the shortcode exists. The return value (rows inserted: 1 or 0) tells you which happened, so the bot can reply "Already saved that one 👍" instead of processing a duplicate.

> [!bot] In your bot
> That one `ON CONFLICT` clause is your first idempotency guarantee. Share the same reel twice by accident, or Telegram redelivers an update after a restart — either way, exactly one job exists.

## Storing the Telegram offset

```java
public long loadOffset() {
    return db.sql("SELECT v FROM kv WHERE k = 'tg_offset'")
             .query(String.class).optional()
             .map(Long::parseLong).orElse(0L);
}

public void saveOffset(long offset) {
    db.sql("""
           INSERT INTO kv(k, v) VALUES ('tg_offset', :v)
           ON CONFLICT(k) DO UPDATE SET v = excluded.v
           """)
      .param("v", Long.toString(offset))
      .update();
}
```

`DO UPDATE SET v = excluded.v` is the full **upsert**: insert, or if the key exists, update it (`excluded` refers to the row you tried to insert).

## Transactions: all or nothing

Sometimes several changes must happen together: "mark the job done *and* record its note path *and* store the note in the notes table". If the app crashes between them, you'd have inconsistent data. A **transaction** groups them so either all succeed or none do:

```java
@Transactional
public void completeJob(long jobId, String noteTitle, String notePath) {
    jobs.markDone(jobId, notePath);
    notes.upsert(noteTitle, notePath);
}   // committed together when the method returns; rolled back if it throws
```

`@Transactional` works on public methods of Spring beans called *from another bean* (Spring wraps the bean in a proxy; a call from inside the same class bypasses the proxy — a classic gotcha you may know from work).

## Evolving the schema later

`schema.sql` with `IF NOT EXISTS` is perfect while learning. When you later need to *change* tables (add a column), use a migration tool like **Flyway**, which runs numbered scripts (`V1__init.sql`, `V2__add_note_path.sql`) exactly once each and records what it ran. In Spring Boot 4 it has its own starter, `spring-boot-starter-flyway`.

## Try it

1. Add the SQLite driver and config, create `schema.sql`, start the app, and open the database with the `sqlite3` command-line tool (`sudo apt install sqlite3`; then `sqlite3 reelsbot.db '.tables'`).
2. Implement `JobRepository.enqueue` and call it twice with the same shortcode from a `CommandLineRunner`. Confirm the first returns `true`, the second `false`, and only one row exists.
3. Implement `loadOffset`/`saveOffset` and confirm the value survives an app restart.
4. Try SQL injection on yourself: temporarily build an insert with string concatenation and a "caption" containing a single quote. Watch it break. Then restore the parameterised version.
5. Write `completeJob` with `@Transactional`, make the second statement throw on purpose, and confirm the first change was rolled back.

## Check yourself

**Q:** What does `ON CONFLICT(shortcode) DO NOTHING` give you, and why is the `UNIQUE` constraint important for it?

**A:** It makes inserting a job idempotent: the first insert for a shortcode creates the row; later ones are skipped without an error. The `UNIQUE` constraint is what defines a "conflict" — and it also protects data even if application code has a bug.

**Q:** Why must SQL values be passed as parameters instead of concatenated into the SQL string?

**A:** Concatenated values become part of the SQL itself, so crafted input (or just a stray quote) can change or break the statement — SQL injection. Parameters are sent separately and are always treated as data.

**Q:** Why set the Hikari pool size to 1 for SQLite in this bot?

**A:** SQLite allows only one writer at a time. With several pooled connections writing concurrently you can get "database is locked" errors. One connection serialises access, which costs nothing for a one-job-at-a-time bot.

**Q:** What does `@Transactional` guarantee in `completeJob`?

**A:** Both updates are committed together or not at all. If anything throws before the method finishes, all changes made in that transaction are rolled back.

## Go deeper

- [Spring Framework reference: JdbcClient](https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html#jdbc-JdbcClient) — the fluent API.
- [SQLite: UPSERT](https://sqlite.org/lang_upsert.html) — `ON CONFLICT` in detail.
- [sqlite-jdbc on GitHub](https://github.com/xerial/sqlite-jdbc) — the driver, its options and versions.
