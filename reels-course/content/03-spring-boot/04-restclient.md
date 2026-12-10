---
id: 03-04
title: "Calling APIs the Spring way: RestClient"
minutes: 40
summary: Build a Telegram client with Spring's RestClient — base URLs, timeouts, automatic JSON mapping to records, generic responses, turning HTTP errors into your own exceptions, and testing without the network.
keywords: restclient spring http client baseurl requestfactory jdkclienthttprequestfactory timeout retrieve body parameterizedtypereference onstatus restclientresponseexception exchange http interface httpexchange mockrestserviceserver
---

In lesson 02-06 you wrote an HTTP client by hand: build the request, serialise JSON, send, check status, parse JSON, map errors. Spring's **`RestClient`** (Spring Framework 6.1+) does the plumbing and leaves you the interesting parts. It's the client you'll use for Telegram, the LLM, speech-to-text and Dropbox.

## Building a client

Create one `RestClient` per external service, configured once, as a bean:

```java
@Configuration
public class TelegramConfig {

    @Bean
    RestClient telegramRestClient(BotProperties props) {
        HttpClient jdk = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        var factory = new JdkClientHttpRequestFactory(jdk);
        factory.setReadTimeout(Duration.ofSeconds(60));   // must exceed the long-poll timeout (30s)

        return RestClient.builder()
                .requestFactory(factory)
                .baseUrl("https://api.telegram.org/bot" + props.telegram().token())
                .defaultHeader("User-Agent", "reelsbot/0.1")
                .build();
    }
}
```

- **`requestFactory`** — which HTTP library does the actual work. Here, the JDK `HttpClient` you already know, with explicit timeouts.
- **`baseUrl`** — prepended to every request's path, so calls only say `/sendMessage`.
- **`defaultHeader`** — sent with every request.

JSON conversion is automatic: Spring uses Jackson (found on the classpath) to turn records into request bodies and response bodies into records.

> [!info] Injected builder vs static builder
> Spring Boot can also inject a pre-configured `RestClient.Builder` that uses the same JSON settings as the rest of your app. If your project doesn't provide one (in Spring Boot 4 it comes with the `spring-boot-starter-restclient` module), `RestClient.builder()` as above works everywhere.

## Making calls

```java
@Component
public class TelegramClient {
    private final RestClient http;

    public TelegramClient(@Qualifier("telegramRestClient") RestClient http) {
        this.http = http;
    }

    public Message sendMessage(long chatId, String text) {
        TgResponse<Message> res = http.post()
                .uri("/sendMessage")
                .contentType(MediaType.APPLICATION_JSON)
                .body(new SendMessage(chatId, text))                       // record → JSON
                .retrieve()
                .body(new ParameterizedTypeReference<TgResponse<Message>>() {});   // JSON → record
        return unwrap("sendMessage", res);
    }

    public List<Update> getUpdates(long offset, int timeoutSeconds) {
        TgResponse<List<Update>> res = http.post()
                .uri("/getUpdates")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("offset", offset, "timeout", timeoutSeconds,
                             "allowed_updates", List.of("message", "callback_query")))
                .retrieve()
                .body(new ParameterizedTypeReference<TgResponse<List<Update>>>() {});
        return unwrap("getUpdates", res);
    }

    private static <T> T unwrap(String method, TgResponse<T> res) {
        if (res == null || !res.ok()) {
            throw new TelegramException(method, res == null ? -1 : res.errorCode(),
                                        res == null ? "empty response" : res.description());
        }
        return res.result();
    }
}
```

The fluent chain reads like the HTTP request: *POST → to this path → JSON → with this body → send and fetch → convert the body to this type*. `ParameterizedTypeReference` plays the same role as Jackson's `TypeReference` in lesson 02-06: it preserves the generic type (`TgResponse<List<Update>>`) at runtime.

## When the server says no: error handling

By default, `retrieve()` throws when the status is 4xx or 5xx:

- `HttpClientErrorException` for 4xx,
- `HttpServerErrorException` for 5xx,

both subclasses of **`RestClientResponseException`**, which gives you the status and the body. Network problems (timeouts, DNS) arrive as `ResourceAccessException`.

Translate them into your own temporary/permanent exceptions (lesson 02-03) in one place, using `onStatus`:

```java
.retrieve()
.onStatus(status -> status.value() == 429, (req, resp) -> {
    throw new TemporaryFailureException("Telegram rate limit", Duration.ofSeconds(30), null);
})
.onStatus(HttpStatusCode::is5xxServerError, (req, resp) -> {
    throw new TemporaryFailureException("Telegram server error " + resp.getStatusCode(), Duration.ofSeconds(10), null);
})
.onStatus(HttpStatusCode::is4xxClientError, (req, resp) -> {
    String body = new String(resp.getBody().readAllBytes(), StandardCharsets.UTF_8);
    throw new PermanentFailureException("Telegram rejected request: " + body, null);   // body has Telegram's description
})
.body(...)
```

And for network failures, wrap the call:

```java
try {
    return client.sendMessage(chatId, text);
} catch (ResourceAccessException e) {        // timeout, connection refused, DNS…
    throw new TemporaryFailureException("Network problem talking to Telegram", Duration.ofSeconds(10), e);
}
```

> [!warning] Telegram's URL contains your token
> Spring's exception messages and debug logs can include the request URL — and your `baseUrl` contains the token. Don't enable DEBUG logging for `org.springframework.web.client` in production, and when you log failures, log your own message plus the status and body, not the exception's URL.

## Full control: exchange

When you need headers and status as well as the body — for example, reading `Retry-After` — use `exchange`:

```java
String answer = http.get()
        .uri("https://example.com/maybe-limited")
        .exchange((req, resp) -> {
            if (resp.getStatusCode().value() == 429) {
                String wait = resp.getHeaders().getFirst("Retry-After");
                throw new TemporaryFailureException("Limited", Duration.ofSeconds(wait == null ? 30 : Long.parseLong(wait)), null);
            }
            return new String(resp.getBody().readAllBytes(), StandardCharsets.UTF_8);
        });
```

## Downloading files

For binary content, ask for a `byte[]` (small files) or stream it to disk (large files):

```java
byte[] small = http.get().uri(url).retrieve().body(byte[].class);

http.get().uri(url).exchange((req, resp) -> {
    try (InputStream in = resp.getBody()) {
        Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
    }
    return null;
});
```

Streaming matters for video: a 90 MB reel loaded into a `byte[]` would eat 90 MB of a small server's memory.

## A glimpse of HTTP interfaces

Spring can also generate a client from an annotated interface:

```java
public interface TelegramApi {
    @PostExchange("/sendMessage")
    TgResponse<Message> sendMessage(@RequestBody SendMessage body);
}
```

It's neat for big APIs with many endpoints. For a handful of Telegram and LLM calls, a small hand-written client class like the one above is easier to understand and debug. Know this exists; start with `RestClient`.

## Testing without the network

`MockRestServiceServer` lets you test a `RestClient`-based class by scripting fake responses:

```java
var builder = RestClient.builder().baseUrl("https://api.telegram.org/botTEST");
var server = MockRestServiceServer.bindTo(builder).build();
var client = new TelegramClient(builder.build());

server.expect(requestTo("https://api.telegram.org/botTEST/sendMessage"))
      .andRespond(withSuccess("""
          {"ok":true,"result":{"message_id":1,"chat":{"id":5,"type":"private"},"date":0,"text":"hi"}}
          """, MediaType.APPLICATION_JSON));

Message m = client.sendMessage(5, "hi");
assertEquals(1, m.messageId());
server.verify();
```

You'll use this pattern heavily in Module 11.

## Try it

1. Create the `telegramRestClient` bean and the `TelegramClient` class with `getMe()` and `sendMessage()`. Call `getMe()` from a `CommandLineRunner` and log your bot's username. (Create your bot with BotFather first if you haven't — lesson 04-01 explains, it takes two minutes.)
2. Send yourself a message: find your chat ID by messaging your bot and calling `getUpdates` once with curl (`curl -s "https://api.telegram.org/bot$TG_TOKEN/getUpdates" | jq '.result[0].message.chat.id'`).
3. Trigger a 400 on purpose by sending an empty `text`, and confirm your `onStatus` handler turns it into `PermanentFailureException` containing Telegram's description.
4. Set the read timeout to 5 seconds and call `getUpdates` with `timeout: 30`. Observe the failure, then explain it in your notes and set the timeouts correctly.
5. Write one `MockRestServiceServer` test for `sendMessage`.

## Check yourself

**Q:** What does `ParameterizedTypeReference` solve?

**A:** Java erases generic type arguments at runtime, so `TgResponse<List<Update>>.class` doesn't exist. `ParameterizedTypeReference` captures the full generic type so the JSON can be mapped into the right nested types.

**Q:** Which exceptions does `RestClient` throw for a 404, a 503, and a timeout?

**A:** A 404 throws `HttpClientErrorException` (4xx), a 503 throws `HttpServerErrorException` (5xx) — both are `RestClientResponseException`s carrying status and body — and a timeout throws `ResourceAccessException`.

**Q:** Why stream a large download to a file instead of reading it into a `byte[]`?

**A:** A `byte[]` holds the whole file in memory. A reel can be tens of megabytes, which wastes or exhausts a small server's memory. Streaming copies it to disk in small chunks.

**Q:** Why must the Telegram client's read timeout be larger than the `getUpdates` timeout?

**A:** With long polling, Telegram intentionally waits up to `timeout` seconds before answering when there are no new messages. A shorter read timeout would abort every quiet poll as if it were an error.

## Go deeper

- [Spring Framework reference: REST clients](https://docs.spring.io/spring-framework/reference/integration/rest-clients.html) — RestClient, HTTP interfaces and more.
- [Spring Framework reference: MockRestServiceServer](https://docs.spring.io/spring-framework/reference/testing/spring-mvc-test-client.html) — testing client code.
