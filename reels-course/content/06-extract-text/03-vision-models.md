---
id: 06-03
title: "Vision LLMs as smart OCR: when they beat Tesseract"
minutes: 40
summary: How multimodal models read images, what they're better and worse at than Tesseract, sending an image to Gemini's API and to a local model with Ollama, a transcription prompt that resists "helpful" rewriting, and a hybrid strategy.
keywords: vision language model multimodal gemini inline_data base64 generatecontent ollama vision model images transcription prompt hallucination privacy free tier hybrid fallback confidence cost latency
---

Large language models that accept **images** ("multimodal" or "vision" models) can look at a slide and read it — layout, stylised fonts, text over photos, even diagrams. For messy Instagram slides they often beat classic OCR. But they're not free, not instant, and they can invent text. This lesson shows how to use them well.

## How a vision model "reads"

A vision model splits the image into small patches, turns each patch into numbers (an **embedding**), and feeds those alongside your text prompt into the same kind of transformer that processes language. It doesn't recognise characters one by one like OCR; it *understands* the image the way it understands a sentence, then **generates** text describing what it sees — including the words.

That difference explains both its strength and its weakness:

| | Tesseract | Vision LLM |
|---|---|---|
| Plain text on plain background | Excellent | Excellent |
| Stylised fonts, gradients, text over photos | Struggles | Usually good |
| Reading order of a complex layout | Often jumbled | Usually sensible |
| Diagrams, arrows, icons | Ignores or garbles | Can describe them |
| Exactness | Reports what it sees, with confidence | May "correct", paraphrase or invent |
| Speed and cost | Local, free, fast | API call (quota) or heavy local model |
| Privacy | Stays on your machine | Image goes to the provider (for cloud models) |

## Sending an image to Gemini

Gemini's API accepts images **inline** as base64 next to your text:

```http
POST https://generativelanguage.googleapis.com/v1beta/models/MODEL_NAME:generateContent
x-goog-api-key: YOUR_KEY
Content-Type: application/json
```

```json
{
  "contents": [{
    "parts": [
      { "inline_data": { "mime_type": "image/png", "data": "iVBORw0KGgoAAAANSUhEUgAA…" } },
      { "text": "Transcribe all text in this image exactly…" }
    ]
  }],
  "generationConfig": { "temperature": 0 }
}
```

The answer comes back in `candidates[0].content.parts[0].text`. (Google's docs now also present a newer **Interactions API** and label `generateContent` as the older interface; `generateContent` keeps working, and the OpenAI-compatible endpoint in lesson 07-04 accepts images too. Check the current docs when you build.) Pick a current **Flash** or **Flash-Lite** model in Google AI Studio for this — they're fast and included in the free tier — and copy its exact model ID from there, because model names change every few months.

In Java with `RestClient` (lesson 03-04):

```java
String b64 = Base64.getEncoder().encodeToString(Files.readAllBytes(slidePng));
Map<String, Object> body = Map.of(
    "contents", List.of(Map.of("parts", List.of(
        Map.of("inline_data", Map.of("mime_type", "image/png", "data", b64)),
        Map.of("text", TRANSCRIBE_PROMPT)))),
    "generationConfig", Map.of("temperature", 0));

JsonNode res = gemini.post()
        .uri("/v1beta/models/{model}:generateContent", props.llm().visionModel())
        .header("x-goog-api-key", props.llm().geminiKey())
        .contentType(MediaType.APPLICATION_JSON)
        .body(body)
        .retrieve()
        .body(JsonNode.class);
String text = res.path("candidates").path(0).path("content").path("parts").path(0).path("text").asString("");
```

## Or locally with Ollama

**Ollama** runs open models on your own machine. Some models in its library accept images — search the library for "vision". Send the image as base64 in the message's `images` array:

```bash
ollama pull <a-vision-model>
curl -s http://localhost:11434/api/chat -d "{
  \"model\": \"<a-vision-model>\",
  \"stream\": false,
  \"messages\": [{ \"role\": \"user\", \"content\": \"Transcribe all text in this image exactly.\",
                   \"images\": [\"$(base64 -w0 slide.png)\"] }]
}" | jq -r .message.content
```

Local vision models need a lot of memory (several GB of RAM for small ones) and are slow on a CPU-only server. They're private and quota-free, though — a good option on a strong home machine.

## A prompt that resists "helpful" rewriting

LLMs like to tidy text. For transcription you want the *opposite*: faithful copying. Be explicit:

```text
Transcribe ALL visible text in this image exactly as written.
Rules:
- Keep the original wording, spelling, capitalisation, numbers and symbols, including code.
- Keep the reading order a person would use; put each line of text on its own line.
- Mark headings by putting "# " in front of them.
- If a word is unreadable, write [?] instead of guessing.
- Do not summarise, explain, translate or add anything that is not in the image.
- If there is no text, reply with exactly: NO_TEXT
```

The "[?] instead of guessing" and "do not add" rules matter most: they reduce **hallucination** — confidently produced text that isn't actually in the image. Setting `temperature` to 0 (lesson 07-02) also makes the output more literal and repeatable.

> [!warning] Privacy on free tiers
> On free tiers, providers may use what you send to improve their products. For public Instagram slides that's usually acceptable. Don't send private documents, screenshots with personal data, or anything you wouldn't post publicly through a free cloud model.

## The hybrid strategy

Use each tool where it's strongest:

```flow
Slide -> Tesseract | best of several tries -> Good confidence? -> Yes → use OCR text | No → vision model -> Keep both | in the source note
```

```java
OcrResult ocr = bestTesseract(slide);
String text = ocr.meanConfidence() >= 70 && ocr.words() >= 5
        ? ocr.text()
        : vision.transcribe(slide).orElse(ocr.text());   // fall back to OCR text if the API fails
```

Why not send every slide to the vision model? Free-tier quotas (a 10-slide carousel is 10 requests), speed, and privacy. With the hybrid, clean slides cost nothing and only the hard ones use quota. If your quota is generous and you value quality over everything, switching the default is a one-line config change thanks to the `OcrEngine` interface (lesson 03-02).

> [!tip] One call for a whole carousel
> Many vision APIs accept several images in one request. Sending all slides at once — "transcribe each image; start each with `--- Slide N ---`" — uses one request instead of ten. The trade-off: one bad response affects every slide, and very long carousels can hit size limits.

## Try it

1. Create a free Gemini API key in Google AI Studio, and pick a current Flash or Flash-Lite model there. Store the key in `.env`.
2. Send the worst slide from your golden set (lesson 06-02) to Gemini with the transcription prompt using curl. Compute its CER against your golden text and compare with Tesseract's.
3. Remove the "do not add" and "[?]" rules from the prompt and run it again on a blurry slide. Did it invent anything?
4. If you have a machine with enough RAM, try the same slide with a local vision model in Ollama and time it.
5. Implement the hybrid in Java behind your `OcrEngine` interface and log, per slide, which path was used.

## Check yourself

**Q:** Why can a vision model misreport text in a way Tesseract usually doesn't?

**A:** It generates text based on its understanding of the image rather than recognising characters directly, so it can "correct", paraphrase or invent plausible words. Tesseract reports what it sees, with a confidence score.

**Q:** What two prompt rules most reduce hallucinated transcriptions?

**A:** Telling it to mark unreadable words as `[?]` instead of guessing, and forbidding it to summarise, explain, translate or add anything not in the image (plus a fixed reply when there's no text).

**Q:** Why use a hybrid instead of sending every slide to the vision model?

**A:** Clean slides are read perfectly by free, fast, private Tesseract. Sending only low-confidence slides to the vision model saves quota and time and keeps most data on your machine, while still handling the hard cases well.

**Q:** When should you avoid sending an image to a free cloud model?

**A:** When it contains private or personal information, because free tiers may use submitted content to improve the provider's products.

## Go deeper

- [Gemini API: Image understanding](https://ai.google.dev/gemini-api/docs/image-understanding) — sending images, limits and examples.
- [Ollama](https://ollama.com) — run open models locally; browse the library for vision models.
