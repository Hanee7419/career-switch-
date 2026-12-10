---
id: 12-08
title: "Milestone 7: resource links from creators' DMs"
minutes: 100
summary: Accept any web link, not just Instagram — a safe fetcher that guards every redirect hop, extractors for HTML pages, PDFs, Google Docs and Drive files, a "web source" note type, and the same LLM and linking pipeline as posts.
keywords: milestone web links dm resources safe fetcher urlguard ssrf redirects content-type size limit jsoup pdfbox google docs export drive download notion web source note pipeline reuse
---

"Comment GUIDE and I'll DM you the link" posts often hide their best material behind a link. In this milestone you copy that link from your DMs, share it to the bot, and it becomes a source note with linked ideas — exactly like a post. Most of the pipeline is reused; the new parts are a **safe fetcher** and a few **extractors**.

## What you'll build

```flow
Non-Instagram link -> UrlGuard | every hop -> SafeFetcher | redirects, size and time limits -> Detect | Content-Type -> Extract | HTML, PDF, Doc, Drive -> SourceText -> LLM + notes | as before
```

## Acceptance criteria

- [ ] A link to a blog post produces a source note with the article's title, author/site, a summary and linked ideas.
- [ ] A PDF link (directly, or via a short link) produces notes from the PDF text.
- [ ] A public Google Doc link produces notes from its text; a private one gets "this document isn't public".
- [ ] Links that resolve to private addresses (`169.254.169.254`, `localhost`, `10.x`) are **refused**, including via redirects.
- [ ] A very large or slow download stops at your limits with a clear message.
- [ ] A Notion or other JavaScript-only page gets a graceful result (its title and description, plus a suggestion to send a PDF export).
- [ ] The same URL shared twice creates one job.

## Build steps

### 1. Accept web links in the handler

If a URL isn't Instagram but is `http(s)`, create a job with `kind: WEB` and an identity key: the **normalised URL** (lowercase host, no fragment, tracking parameters like `utm_*` and `igsh` removed). Store a hash of it in the `shortcode` column (e.g. `web-` + first 16 hex chars of its SHA-256) so the `UNIQUE` constraint still guarantees one job per link.

Unwrap Instagram's link wrapper first: `l.instagram.com/?u=<encoded>` → decode `u`.

### 2. UrlGuard and SafeFetcher (lesson 05-06)

- `UrlGuard.check(URI)`: http/https only, ports 80/443, resolve DNS and reject loopback, link-local, site-local, unique-local IPv6, any-local and multicast.
- `SafeFetcher.fetch(URI)`: `HttpClient` with `Redirect.NEVER`; follow up to 5 redirects yourself, checking each hop; overall timeout; stream the body with a **size cap** (stop reading after e.g. 15 MB); return `(finalUri, contentType, bytes)`.

### 3. Extractors

An interface and a chain:

```java
public interface WebExtractor {
    boolean supports(FetchedResource r);
    SourceText extract(FetchedResource r);
}
```

| Extractor | Supports | Does |
|---|---|---|
| `GoogleDocsExtractor` | `docs.google.com/document/d/<ID>` | Re-fetch `…/export?format=txt` |
| `GoogleDriveExtractor` | `drive.google.com/file/d/<ID>` | Re-fetch `uc?export=download&id=<ID>`, then hand the bytes to the PDF/HTML extractor |
| `PdfExtractor` | `application/pdf` | PDFBox text; if almost empty → "scanned PDF" path (render pages and OCR — optional stretch goal) |
| `HtmlExtractor` | `text/html` | Jsoup: title / `og:` tags, main content (`article`/`main`), headings and paragraphs as lines |

Rewritten URLs (Docs export, Drive download) go back through `UrlGuard` + `SafeFetcher` like any other.

### 4. Web source notes

Same template as posts, with `platform: web` (or `pdf`), `site`, `url`, and the extracted text in a collapsed callout. Long documents go through chunking + map-reduce (lesson 07-07) automatically, because `KnowledgeService` already checks the token estimate.

### 5. Tests

- `UrlGuard`: the refuse/allow table from lesson 05-06.
- `SafeFetcher` against a local test server (e.g. JDK's `com.sun.net.httpserver.HttpServer` in the test) that redirects to `http://127.0.0.1/…` → refused; that streams 50 MB → stopped at the cap.
- URL normalisation: tracking parameters removed, same link → same key.
- Extractors on saved fixtures: an HTML article, a small PDF, a Google Docs export text.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Google Doc returns a login page | Not shared publicly | Tell the user; nothing to fix in code |
| HTML text full of menus and cookie banners | Extracting `body` instead of main content | Prefer `article`/`main`; remove `nav`, `header`, `footer`, `aside` |
| PDF text has broken words | Columns or hyphenation in the PDF | Run the text cleaner (06-06); the LLM tolerates some noise |
| Fetch hangs | No overall timeout, slow-drip server | Request timeout + total time budget |
| Same resource saved twice | Different tracking parameters | Normalise before hashing |

## Try it

1. Build steps 1–5.
2. Process the three real DM resources you collected in lesson 05-06, plus one blog post.
3. Prove the guard: share a short link you control (or test with a local server) that redirects to `http://169.254.169.254/` and confirm it's refused.
4. Share the same article twice, once with `?utm_source=x`, and confirm one job.
5. Lab log + tag `m7`.

## Check yourself

**Q:** Why give web links a hashed key in the `shortcode` column?

**A:** The jobs table's `UNIQUE(shortcode)` constraint is what makes enqueueing idempotent. A hash of the normalised URL gives web links a stable, unique identity that fits the same mechanism.

**Q:** Why must rewritten URLs (like Google Docs export links) also pass through `UrlGuard`?

**A:** Every request the bot makes must be checked; skipping the guard for "internal" rewrites would create a path around the SSRF protection.

**Q:** Why stream with a size cap instead of reading the whole response?

**A:** A server could send an enormous or endless body. Streaming with a cap stops after a fixed amount, protecting memory and disk.

**Q:** How does a 60-page PDF get processed without special code in this milestone?

**A:** `KnowledgeService` estimates tokens and automatically switches to chunking and map-reduce for long inputs, so a long PDF flows through the same pipeline.

## Go deeper

- [OWASP: SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) — check your guard against it.
- [Apache PDFBox: Getting started](https://pdfbox.apache.org/3.0/getting-started.html) — the 3.x API.
