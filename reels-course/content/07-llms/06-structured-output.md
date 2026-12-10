---
id: 07-06
title: "Structured output: JSON Schema, records and validation"
minutes: 45
summary: Make the model return data your code can trust — JSON mode vs schema-constrained output, writing the notes schema, how to request it from OpenAI-compatible APIs, Gemini and Ollama, mapping to records, validating, and a repair-retry loop.
keywords: structured output json schema json mode response_format json_schema strict additionalProperties required gemini responseJsonSchema ollama format records jackson bean validation jakarta notblank size custom validation retry repair fallback
---

Your Java code needs the LLM's answer as **data**: a title string, a list of ideas, each with three fields. Free text like "Sure! Here are the notes: …" is useless. **Structured output** is how you get machine-readable answers reliably — and validation is how you make sure they're actually usable.

## Three levels of "please return JSON"

1. **Ask in the prompt** — "Return only JSON." Works often; fails sometimes (extra text, a markdown code fence, a missing comma).
2. **JSON mode** — tell the API you want JSON (`"response_format": {"type": "json_object"}`). The output is guaranteed to *parse*, but its **shape** can still be anything.
3. **Schema-constrained output** — give the API a **JSON Schema**; the provider constrains generation so the output matches it. The strongest option, and the one to use.

Even with level 3, **validate in code**: schemas can't express everything ("evidence must appear in the source"), and providers support only parts of JSON Schema.

## The notes schema

```json
{
  "type": "object",
  "properties": {
    "title":   { "type": "string", "description": "Specific title for the source note, under 90 characters" },
    "summary": { "type": "string", "description": "2-4 sentence summary in plain English" },
    "ideas": {
      "type": "array",
      "description": "0 to 8 atomic ideas taught by the post",
      "items": {
        "type": "object",
        "properties": {
          "concept":     { "type": "string", "description": "Short reusable concept name, 2-6 words" },
          "explanation": { "type": "string", "description": "1-3 sentences explaining the idea" },
          "evidence":    { "type": "string", "description": "Slide numbers or a short exact quote from the source" }
        },
        "required": ["concept", "explanation", "evidence"],
        "additionalProperties": false
      }
    },
    "topics": { "type": "array", "items": { "type": "string" }, "description": "1-3 broad areas, e.g. Spring, Databases" },
    "tags":   { "type": "array", "items": { "type": "string" }, "description": "3-8 lowercase keywords" }
  },
  "required": ["title", "summary", "ideas", "topics", "tags"],
  "additionalProperties": false
}
```

- `required` + `additionalProperties: false` — every field present, nothing extra. Many providers' strict modes require exactly this style.
- `description` fields are **read by the model** — they're part of your prompt. Put guidance there.
- Limits like "under 90 characters" or "0 to 8 items" are written as descriptions *and* enforced in code, because not every provider supports `maxLength` or `maxItems` in constrained mode.

Save it as `src/main/resources/prompts/notes.schema.json`.

## Requesting it

### OpenAI-compatible APIs (Gemini compatibility, Groq, OpenRouter…)

```json
"response_format": {
  "type": "json_schema",
  "json_schema": { "name": "post_notes", "strict": true, "schema": { …the schema above… } }
}
```

Support for strict schemas varies by provider and model — if one rejects it, fall back to `{"type": "json_object"}` plus your validation.

### Gemini's native API

```json
"generationConfig": {
  "temperature": 0.2,
  "responseMimeType": "application/json",
  "responseJsonSchema": { …the schema above… }
}
```

### Ollama's native API

```json
{ "model": "qwen3:4b", "messages": [ … ], "format": { …the schema above… }, "stream": false }
```

In Java, load the schema once and pass it as the `responseFormat` object from lesson 07-04:

```java
JsonNode schema = json.readTree(new ClassPathResource("prompts/notes.schema.json").getInputStream());
Map<String, Object> responseFormat = Map.of(
        "type", "json_schema",
        "json_schema", Map.of("name", "post_notes", "strict", true, "schema", schema));
```

## From JSON to records

```java
@JsonIgnoreProperties(ignoreUnknown = true)
public record PostNotes(@NotBlank @Size(max = 120) String title,
                        @NotBlank String summary,
                        @NotNull @Size(max = 8) List<@Valid Idea> ideas,
                        @NotNull @Size(max = 5) List<@NotBlank String> topics,
                        @NotNull @Size(max = 12) List<@NotBlank String> tags) {

    public record Idea(@NotBlank @Size(max = 80) String concept,
                       @NotBlank String explanation,
                       String evidence) { }
}

PostNotes notes = json.readValue(content, PostNotes.class);
```

## Validate: three layers

```java
public List<String> problems(PostNotes n, String source) {
    List<String> p = new ArrayList<>();

    // 1. Bean Validation annotations (lengths, required fields)
    validator.validate(n).forEach(v -> p.add(v.getPropertyPath() + " " + v.getMessage()));

    // 2. Rules a schema can't express
    Set<String> seen = new HashSet<>();
    for (PostNotes.Idea i : n.ideas()) {
        String key = i.concept().toLowerCase(Locale.ROOT).strip();
        if (!seen.add(key)) p.add("duplicate concept: " + i.concept());
        if (i.concept().matches(".*(https?://|www\\.|[#\\[\\]|^]).*")) p.add("concept contains a link or forbidden character: " + i.concept());
        if (i.concept().split("\\s+").length > 8) p.add("concept too long: " + i.concept());
    }

    // 3. Faithfulness: quoted evidence must exist in the source (lesson 07-02)
    for (PostNotes.Idea i : n.ideas()) {
        String ev = i.evidence() == null ? "" : i.evidence().strip();
        boolean slideRef = ev.toLowerCase(Locale.ROOT).startsWith("slide");
        if (!ev.isEmpty() && !slideRef && !normalise(source).contains(normalise(ev))) {
            p.add("evidence not found in source: \"" + ev + "\"");
        }
    }
    return p;
}
```

(`validator` is the `jakarta.validation.Validator` bean that Spring Boot provides when the Validation starter is on the classpath.)

## When validation fails: repair, then degrade

Models usually fix their own mistakes when told exactly what was wrong. Retry **once** with the problems listed, then give up gracefully:

```java
public PostNotes extract(String source, List<String> existingConcepts) {
    List<ChatMessage> messages = new ArrayList<>(List.of(
            ChatMessage.system(prompt(existingConcepts)), ChatMessage.user(wrap(source))));

    for (int attempt = 1; attempt <= 2; attempt++) {
        String content = llm.complete(messages, 0.2, 2000, responseFormat);
        try {
            PostNotes notes = json.readValue(content, PostNotes.class);
            List<String> problems = problems(notes, source);
            if (problems.isEmpty()) return notes;
            messages.add(new ChatMessage("assistant", content));
            messages.add(ChatMessage.user("Your JSON had these problems:\n- " + String.join("\n- ", problems)
                    + "\nReturn corrected JSON only."));
        } catch (JacksonException e) {          // Jackson 3; in Jackson 2 catch JsonProcessingException
            messages.add(new ChatMessage("assistant", content));
            messages.add(ChatMessage.user("That was not valid JSON for the schema (" + e.getOriginalMessage() + "). Return only valid JSON."));
        }
    }
    throw new PermanentFailureException("LLM output failed validation twice", null);
}
```

And when it still fails, **degrade**, don't drop: the pipeline writes a **source note with the raw text and no concept notes**, tagged `#needs-review`, and tells you on Telegram. You lose nothing; you just do that one by hand.

## Try it

1. Save the schema file. Validate it with any online JSON Schema validator against the example output in lesson 07-05.
2. Call your model with the schema via `response_format` and print the parsed `PostNotes`. If the provider rejects strict schemas, switch to JSON mode and note the difference.
3. Implement `problems()` and write unit tests: duplicate concepts, a concept with `#` in it, and invented evidence.
4. Implement the repair loop. Test it by feeding a deliberately broken JSON string as if it came from the model (mock `LlmClient`).
5. Implement the degrade path in your design notes: what exactly does the "needs review" source note contain?

## Check yourself

**Q:** What's the difference between JSON mode and schema-constrained output?

**A:** JSON mode guarantees syntactically valid JSON but says nothing about its fields and structure. Schema-constrained output makes the model's answer conform to a given JSON Schema (required fields, types, no extra properties).

**Q:** Why validate in code even when the provider enforces a schema?

**A:** Schemas can't express every rule (no duplicates, evidence must appear in the source, safe concept names), providers support only parts of JSON Schema, and model output is untrusted input.

**Q:** Why include the specific problems when asking the model to retry?

**A:** Models are good at fixing concrete, named errors. Telling it exactly what failed makes the second attempt much more likely to succeed than simply asking again.

**Q:** What does the bot do if output fails validation twice?

**A:** It degrades gracefully: saves a source note with the raw extracted text, tagged for review, creates no concept notes, and notifies you — so nothing is lost.

## Go deeper

- [JSON Schema: Understanding JSON Schema](https://json-schema.org/understanding-json-schema) — the reference book.
- [Gemini API: Structured output](https://ai.google.dev/gemini-api/docs/structured-output) — schemas with Gemini.
- [Ollama: Structured outputs](https://ollama.com/blog/structured-outputs) — schemas with local models.
