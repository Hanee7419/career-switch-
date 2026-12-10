---
id: 07-04
title: Calling an LLM API from Java
minutes: 45
summary: The chat-completions request and response in detail, one OpenAI-compatible client that works with Gemini, Groq, OpenRouter and Ollama by changing config, handling finish reasons, usage, timeouts and rate limits, and a fallback chain.
keywords: chat completions openai compatible api messages role content model temperature max_tokens choices message content finish_reason usage prompt_tokens completion_tokens gemini openai compatibility groq ollama v1 openrouter restclient records timeout retry fallback spring ai
---

Time to call a model from your bot. You'll build **one small client** that speaks the most widely copied LLM API format — "OpenAI-compatible chat completions" — so that switching between Gemini, Groq, OpenRouter or a local Ollama model is purely a configuration change.

## The request

```http
POST {base-url}/chat/completions
Authorization: Bearer {api-key}
Content-Type: application/json
```

```json
{
  "model": "your-model-id",
  "messages": [
    { "role": "system", "content": "You turn social media posts into study notes. …rules…" },
    { "role": "user", "content": "<source>\n…cleaned source text…\n</source>" }
  ],
  "temperature": 0.2,
  "max_tokens": 2000
}
```

## The response

```json
{
  "id": "chatcmpl-123",
  "model": "your-model-id",
  "choices": [
    {
      "index": 0,
      "message": { "role": "assistant", "content": "{\"title\": \"Spring @Transactional pitfalls\", …}" },
      "finish_reason": "stop"
    }
  ],
  "usage": { "prompt_tokens": 2311, "completion_tokens": 640, "total_tokens": 2951 }
}
```

- `choices[0].message.content` — the answer text (for you: JSON, as a string).
- `finish_reason` — `stop` is good; `length` means truncated (lesson 07-02).
- `usage` — tokens consumed. **Log it**; it's how you'll notice prompts growing or quotas approaching.

## One client, many providers

These all accept that same request shape at `{base-url}/chat/completions`:

| Provider | Base URL | Key |
|---|---|---|
| Google Gemini (OpenAI compatibility) | `https://generativelanguage.googleapis.com/v1beta/openai` | Gemini API key |
| Groq | `https://api.groq.com/openai/v1` | Groq API key |
| OpenRouter | `https://openrouter.ai/api/v1` | OpenRouter key |
| Ollama (local) | `http://localhost:11434/v1` | any non-empty string (ignored) |

Provider-specific features may need a provider's **native** API (Google, for instance, now promotes its newer Interactions API alongside the older `generateContent`), but plain chat with text works everywhere through this one shape — which is exactly why the bot uses it.

## The records

```java
public record ChatMessage(String role, String content) {
    public static ChatMessage system(String c) { return new ChatMessage("system", c); }
    public static ChatMessage user(String c)   { return new ChatMessage("user", c); }
}

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ChatRequest(String model, List<ChatMessage> messages, Double temperature,
                          @JsonProperty("max_tokens") Integer maxTokens,
                          @JsonProperty("response_format") Object responseFormat) { }

@JsonIgnoreProperties(ignoreUnknown = true)
public record ChatResponse(List<Choice> choices, Usage usage) {
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Choice(ChatMessage message, @JsonProperty("finish_reason") String finishReason) { }
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Usage(@JsonProperty("prompt_tokens") int promptTokens,
                        @JsonProperty("completion_tokens") int completionTokens) { }
}
```

`responseFormat` is `Object` for now; lesson 07-06 fills it with a JSON schema.

## The client

```java
public class OpenAiCompatibleClient implements LlmClient {
    private static final Logger log = LoggerFactory.getLogger(OpenAiCompatibleClient.class);
    private final RestClient http;
    private final String model;

    public OpenAiCompatibleClient(String baseUrl, String apiKey, String model) {
        var jdk = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
        var factory = new JdkClientHttpRequestFactory(jdk);
        factory.setReadTimeout(Duration.ofSeconds(120));     // LLM answers can take a while
        this.http = RestClient.builder()
                .requestFactory(factory)
                .baseUrl(baseUrl)
                .defaultHeader("Authorization", "Bearer " + apiKey)
                .build();
        this.model = model;
    }

    @Override
    public String complete(List<ChatMessage> messages, double temperature, int maxTokens, Object responseFormat) {
        long t0 = System.nanoTime();
        ChatResponse res;
        try {
            res = http.post().uri("/chat/completions")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new ChatRequest(model, messages, temperature, maxTokens, responseFormat))
                    .retrieve()
                    .onStatus(s -> s.value() == 429, (rq, rs) -> {
                        throw new TemporaryFailureException("LLM rate limited", retryAfter(rs), null);
                    })
                    .onStatus(HttpStatusCode::is5xxServerError, (rq, rs) -> {
                        throw new TemporaryFailureException("LLM server error " + rs.getStatusCode(), Duration.ofSeconds(30), null);
                    })
                    .body(ChatResponse.class);
        } catch (ResourceAccessException e) {
            throw new TemporaryFailureException("LLM unreachable: " + e.getMessage(), Duration.ofSeconds(30), e);
        }

        if (res == null || res.choices() == null || res.choices().isEmpty())
            throw new TemporaryFailureException("LLM returned no choices", Duration.ofSeconds(30), null);
        ChatResponse.Choice c = res.choices().getFirst();
        if ("length".equals(c.finishReason()))
            throw new PermanentFailureException("LLM output was cut off (max_tokens too low or input too long)", null);

        log.info("LLM {} done in {} ms, tokens in/out {}/{}", model,
                (System.nanoTime() - t0) / 1_000_000,
                res.usage() == null ? -1 : res.usage().promptTokens(),
                res.usage() == null ? -1 : res.usage().completionTokens());
        return c.message().content();
    }

    private static Duration retryAfter(ClientHttpResponse rs) {
        String h = rs.getHeaders().getFirst("Retry-After");
        try { return Duration.ofSeconds(h == null ? 60 : Long.parseLong(h.trim())); }
        catch (NumberFormatException e) { return Duration.ofSeconds(60); }
    }
}
```

What's worth noticing:

- **Read timeout of 120 s.** Generating hundreds of tokens takes time, especially on local models.
- **Rate limits and server errors become `TemporaryFailureException`**, so the job runner retries later (Module 11).
- **`finish_reason: length` becomes a failure**, so truncated JSON is never saved.
- **Usage is logged** per call.
- The API key lives only in a header — and the log line never prints it.

## Wiring it with config

```java
@Configuration
public class LlmConfig {
    @Bean
    LlmClient llmClient(BotProperties p) {
        var primary  = new OpenAiCompatibleClient(p.llm().baseUrl(), p.llm().apiKey(), p.llm().model());
        var fallback = new OpenAiCompatibleClient(p.llm().fallback().baseUrl(), "ollama", p.llm().fallback().model());
        return new FallbackLlmClient(primary, fallback);
    }
}
```

`FallbackLlmClient` tries the primary and, on a `TemporaryFailureException`, the fallback — the same pattern as the transcriber in lesson 06-05. Now an outage or a quota hit on the free tier slows the bot down instead of stopping it.

> [!info] What about Spring AI?
> **Spring AI** is a Spring project that wraps many LLM providers behind common interfaces (chat clients, structured output, embeddings). It's worth knowing for work and interviews. For learning, building this small client yourself first means you'll understand exactly what Spring AI does for you if you switch later.

## Try it

1. Call each provider you have keys for with curl using the OpenAI-compatible URL, plus your local Ollama. Use the same tiny prompt; confirm the response shape is the same.
2. Implement the records and `OpenAiCompatibleClient`. Call it from a `CommandLineRunner` with a summarisation prompt and print the content and usage.
3. Switch provider purely by changing `application.yml`, restart, and run again.
4. Force each failure path: a wrong API key (401 — make sure it's a clear permanent error), `max_tokens: 20` (truncation), and Ollama stopped (fallback or unreachable).
5. Log usage for ten calls on real source texts and compute your average tokens in/out per post. Update your estimate from lesson 07-03.

## Check yourself

**Q:** Where is the answer in a chat-completions response, and what else should you read?

**A:** In `choices[0].message.content`. Also read `finish_reason` (to detect truncation) and `usage` (to track tokens).

**Q:** How can one client talk to Gemini, Groq, OpenRouter and Ollama?

**A:** They all offer an OpenAI-compatible chat-completions endpoint that accepts the same request and returns the same response shape, so only the base URL, API key and model name differ — all configuration.

**Q:** Why is the LLM client's read timeout much longer than the Telegram client's?

**A:** Generating a long answer can take tens of seconds or more (minutes on local CPU models). A short timeout would cut off healthy but slow responses.

**Q:** Why treat `finish_reason: "length"` as an error rather than parsing what came back?

**A:** The output was cut off at the token limit, so the JSON is incomplete. Parsing it would fail or, worse, save a partial note.

## Go deeper

- [Gemini API: OpenAI compatibility](https://ai.google.dev/gemini-api/docs/openai) — base URL and supported features.
- [Groq: OpenAI compatibility](https://console.groq.com/docs/openai) — what's supported.
- [Ollama: OpenAI compatibility](https://ollama.com/blog/openai-compatibility) — the local `/v1` endpoints, announced with examples.
