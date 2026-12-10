---
id: 02-06
title: Calling HTTP APIs from plain Java (HttpClient + Jackson)
minutes: 45
summary: Make real API calls with java.net.http.HttpClient, turn JSON into records with Jackson (and back), handle errors and timeouts — the same code shape your bot uses for Telegram, LLMs and Dropbox.
keywords: httpclient httprequest httpresponse bodyhandlers bodypublishers timeout redirect jackson objectmapper jsonmapper record jsonproperty jsonignoreproperties jsonnode jackson 3 tools.jackson maven dependency
---

Time to translate curl into Java. Before using Spring's helpers (Module 3), you'll do it by hand with the JDK's built-in `HttpClient` and the **Jackson** JSON library. Understanding this layer means Spring will feel like a convenience, not magic.

## Project setup

Create a Maven project (IntelliJ → New Project → Java → Maven, JDK 21+). Add Jackson to `pom.xml` inside `<dependencies>`:

```xml
<dependency>
    <groupId>tools.jackson.core</groupId>
    <artifactId>jackson-databind</artifactId>
    <version>3.x.y</version> <!-- replace with the latest 3.x version listed on Maven Central -->
</dependency>
```

> [!info] Jackson 2 vs Jackson 3
> Jackson 3 (used by Spring Boot 4) lives in the `tools.jackson` package; Jackson 2 (Spring Boot 3 and older code) lives in `com.fasterxml.jackson`. The annotations — `@JsonProperty`, `@JsonIgnoreProperties` — stay in `com.fasterxml.jackson.annotation` in both. Examples you find online are often Jackson 2: if an import doesn't resolve, swap the package. Two other differences you'll notice: in Jackson 3 all Jackson exceptions are **unchecked**, and a few tree methods were renamed (`asText()` became `asString()`). The concepts are identical. Look up the current version on [Maven Central](https://central.sonatype.com/artifact/tools.jackson.core/jackson-databind) and put it in the `<version>` tag — finding versions there is a skill you'll use constantly.

## Step 1: a raw call

```java
import java.net.URI;
import java.net.http.*;
import java.time.Duration;

public class GetMe {
    public static void main(String[] args) throws Exception {
        String token = System.getenv("TG_TOKEN");          // never hard-code secrets
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("https://api.telegram.org/bot" + token + "/getMe"))
                .timeout(Duration.ofSeconds(20))
                .GET()
                .build();

        HttpResponse<String> response = client.send(request, HttpResponse.BodyHandlers.ofString());
        System.out.println(response.statusCode());
        System.out.println(response.body());
    }
}
```

Four objects, four jobs:

- **`HttpClient`** — the connection manager. **Create one and reuse it** for the life of the program: it keeps connections open between calls (lesson 01-01).
- **`HttpRequest`** — one request: URL, method, headers, body, timeout. Immutable; build a new one each time.
- **`BodyHandler`** — how to read the response body: `ofString()` for JSON, `ofFile(path)` to stream a download straight to disk, `ofInputStream()` for large bodies.
- **`HttpResponse`** — status code, headers and body.

### Two timeouts, two meanings

- `connectTimeout` — how long to wait for the TCP/TLS connection.
- `request.timeout` — how long to wait for the **response** (headers) after sending.

Without timeouts, a stuck server can freeze your bot forever. Always set both. (One exception you'll meet: Telegram long polling deliberately holds the request open for e.g. 30 seconds, so its request timeout must be *longer* than that.)

## Step 2: JSON into records

Printing raw JSON isn't useful. Jackson **maps JSON to Java types**. Describe the response shape with records:

```java
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;

@JsonIgnoreProperties(ignoreUnknown = true)
public record TgResponse<T>(boolean ok, T result, String description,
                            @JsonProperty("error_code") Integer errorCode) { }

@JsonIgnoreProperties(ignoreUnknown = true)
public record TgUser(long id,
                     @JsonProperty("is_bot") boolean isBot,
                     @JsonProperty("first_name") String firstName,
                     String username) { }
```

- `@JsonIgnoreProperties(ignoreUnknown = true)` — don't fail when Telegram adds fields you didn't model (lesson 01-03).
- `@JsonProperty("first_name")` — maps snake_case JSON to camelCase Java.
- `Integer errorCode` (not `int`) — it's absent on success, so it must be able to be `null`.

Now parse:

```java
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

JsonMapper json = JsonMapper.builder().build();      // create once, reuse (thread-safe)

TgResponse<TgUser> me = json.readValue(response.body(), new TypeReference<TgResponse<TgUser>>() {});
if (!me.ok()) {
    throw new IllegalStateException("Telegram error " + me.errorCode() + ": " + me.description());
}
System.out.println("I am @" + me.result().username());
```

The `TypeReference` is needed because of the generic `T` — at runtime Java forgets generic types ("type erasure"), so you hand Jackson the full type explicitly. For non-generic records, `json.readValue(body, TgUser.class)` is enough.

## Step 3: records into JSON (sending)

To send a message, build a record and let Jackson write it:

```java
public record SendMessage(@JsonProperty("chat_id") long chatId, String text) { }

String body = json.writeValueAsString(new SendMessage(987654321L, "Saved ✅ \"quotes\" are fine"));

HttpRequest send = HttpRequest.newBuilder()
        .uri(URI.create("https://api.telegram.org/bot" + token + "/sendMessage"))
        .timeout(Duration.ofSeconds(20))
        .header("Content-Type", "application/json")
        .POST(HttpRequest.BodyPublishers.ofString(body))
        .build();
```

Jackson escapes the quotes and the emoji correctly — exactly the problem the string-concatenation trap (lesson 01-03) would have caused.

## Exploring unknown JSON with the tree model

When you don't yet know the shape — the first time you look at a downloader's metadata file, say — read it as a **tree** instead of records:

```java
import tools.jackson.databind.JsonNode;

JsonNode root = json.readTree(Files.readString(Path.of("post.json")));
String caption = root.path("description").asString("");    // path() never returns null (Jackson 2: asText(""))
int likes = root.path("like_count").asInt(0);
for (JsonNode item : root.path("entries")) { … }             // iterate arrays
```

`path()` returns a "missing node" instead of `null` when a key is absent, so you can chain safely. Use the tree model to explore; switch to records once you know which fields you need.

## Step 4: errors, properly

Put it together in a small client class with real error handling:

```java
public class TelegramClient {
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final JsonMapper json = JsonMapper.builder().build();
    private final String baseUrl;

    public TelegramClient(String token) {
        this.baseUrl = "https://api.telegram.org/bot" + token + "/";
    }

    public <T> T call(String method, Object params, TypeReference<TgResponse<T>> type) {
        try {
            HttpRequest req = HttpRequest.newBuilder(URI.create(baseUrl + method))
                    .timeout(Duration.ofSeconds(40))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(params)))
                    .build();
            HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString());
            TgResponse<T> parsed = json.readValue(res.body(), type);
            if (!parsed.ok()) {
                // Note: the message names the method, never the URL — the URL contains the token
                throw new TelegramException(method, res.statusCode(), parsed.description());
            }
            return parsed.result();
        } catch (IOException e) {
            throw new TemporaryFailureException("Network error calling " + method, Duration.ofSeconds(5), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while calling " + method, e);
        }
    }
}
```

Notice:

- One `HttpClient` and one `JsonMapper` per client object, reused.
- Network failures become **temporary** errors (retry later); API-level errors carry Telegram's own `description`.
- The exception message never contains the URL, because the URL contains your token (lesson 01-04).

> [!bot] In your bot
> In Module 3 you'll replace this hand-written client with Spring's `RestClient`, which does the JSON conversion for you. But the *shape* stays the same: build request → send → check status → map body → classify errors. Every external service your bot calls follows this pattern.

## Try it

1. Create the Maven project with Jackson. Run `GetMe` with a fake token and look at the `404` response body.
2. Once you've created a real bot in Module 4 (or right now, if you're curious — BotFather takes 2 minutes), run `GetMe` with `TG_TOKEN` set and print your bot's username via the records.
3. Call `https://api.github.com/repos/yt-dlp/yt-dlp`, map only `full_name`, `stargazers_count` and `pushed_at` into a record (ignore everything else), and print them.
4. Use the tree model to print the `tag_name` of each release from `https://api.github.com/repos/yt-dlp/yt-dlp/releases?per_page=5`.
5. Point your client at a URL that never answers — `http://10.255.255.1` works on most networks — and confirm your timeouts fire. Note which exception you get.

## Check yourself

**Q:** Why should you create one `HttpClient` and reuse it instead of creating one per request?

**A:** The client manages a pool of open connections. Reusing it lets later requests skip DNS, TCP and TLS setup, and avoids leaking resources from many short-lived clients.

**Q:** What do `@JsonIgnoreProperties(ignoreUnknown = true)` and `@JsonProperty("first_name")` each do?

**A:** The first tells Jackson to skip JSON fields that have no matching Java property instead of failing — so API additions don't break you. The second maps a JSON key with a different name (snake_case) to a Java property.

**Q:** Why is `errorCode` declared as `Integer` instead of `int` in `TgResponse`?

**A:** It's missing in successful responses. An `Integer` can be `null` to represent "absent"; an `int` would silently become 0, which looks like a real value.

**Q:** Why must the request timeout for a Telegram long-poll call be longer than the poll's own `timeout` parameter?

**A:** In long polling, Telegram deliberately holds the request open for up to that many seconds when there are no messages. If your HTTP timeout were shorter, every quiet poll would be cut off and look like an error.

## Go deeper

- [HttpClient API docs](https://docs.oracle.com/en/java/javase/21/docs/api/java.net.http/java/net/http/HttpClient.html) — options, async sending, redirects.
- [Jackson 3 on GitHub](https://github.com/FasterXML/jackson) — the project hub, with links to the 3.0 changes.
- [Baeldung: Jackson annotations](https://www.baeldung.com/jackson-annotations) — every annotation with examples.
