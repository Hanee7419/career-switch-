---
id: 05-06
title: "Links from creators' DMs: fetching pages, PDFs and docs safely"
minutes: 45
summary: Handle the "comment GUIDE and I'll DM you the link" resources — follow redirects, detect what you got, extract text from HTML, PDFs, Google Docs and Drive files, know when a page needs a real browser, and lock the fetcher down against SSRF.
keywords: comment to get link automated dm manychat linktree notion google docs export google drive pdf pdfbox tika jsoup redirects content-type size limit ssrf private ip metadata 169.254.169.254 safe fetcher allowlist
---

A common Instagram pattern: *"Comment **GUIDE** and I'll send you the free PDF."* You comment, an automation sends you a DM with a link, and the real knowledge lives behind that link — a PDF, a Notion page, a Google Doc, a Linktree, a blog post. Your bot should handle these too: you copy the link from the DM and share it to the bot like any other.

That means fetching **arbitrary web links** — which is powerful and, done carelessly, dangerous. This lesson covers both halves.

## What you'll be sent

| Link looks like | What's behind it | How to get text |
|---|---|---|
| `bit.ly/…`, `linktr.ee/…`, `l.instagram.com/?u=…` | Redirects / link hubs | Follow redirects; for hubs, pick the right link |
| `docs.google.com/document/d/<ID>/…` | Google Doc | Export as text (below) |
| `drive.google.com/file/d/<ID>/…` | A file in Drive (often a PDF) | Direct download (below) |
| `….notion.site/…` | Notion page | Rendered by JavaScript — harder |
| `….pdf` or `Content-Type: application/pdf` | PDF | PDF text extraction |
| Anything else HTML | Blog post, landing page | Jsoup main-text extraction (lesson 05-03) |

## Step 1: follow redirects, carefully

Short links redirect, sometimes several times. Follow them **one hop at a time** (so you can check each destination — see the safety section) with a limit:

```java
URI current = URI.create(link);
for (int hop = 0; hop < 5; hop++) {
    guard.check(current);                               // SSRF check on every hop (below)
    HttpResponse<Void> head = http.send(
            HttpRequest.newBuilder(current).method("GET", BodyPublishers.noBody())
                       .timeout(Duration.ofSeconds(15)).build(),
            BodyHandlers.discarding());
    if (head.statusCode() / 100 == 3) {
        current = current.resolve(head.headers().firstValue("Location").orElseThrow());
        continue;
    }
    break;                                              // not a redirect: we've arrived
}
```

Build this `HttpClient` with `followRedirects(Redirect.NEVER)` so *your* loop controls every hop. (`l.instagram.com/?u=<encoded-url>` is Instagram's own link wrapper: you can decode the `u` parameter directly instead of fetching it.)

## Step 2: what did we get?

Check the **`Content-Type`** header of the final response, not the URL's ending:

```java
String type = response.headers().firstValue("Content-Type").orElse("").toLowerCase(Locale.ROOT);
if (type.startsWith("application/pdf"))      → extract PDF
else if (type.startsWith("text/html"))       → extract HTML
else if (type.startsWith("text/plain"))      → use as is
else                                         → "I can't read this kind of file yet"
```

Download with a **size limit** (stop reading after, say, 15 MB) and a timeout. Never trust a server to send a reasonable amount of data.

## Step 3: extract text

### HTML pages

Use Jsoup from lesson 05-03: take `og:title`/`<title>`, remove `script, style, nav, header, footer, aside`, and prefer the text of `<article>` or `<main>` if present:

```java
Element main = Optional.ofNullable(doc.selectFirst("article"))
        .or(() -> Optional.ofNullable(doc.selectFirst("main")))
        .orElse(doc.body());
String text = main.text();
```

For better structure, walk the headings and paragraphs (`main.select("h1,h2,h3,p,li")`) and keep each as its own line, so the LLM later sees the document's shape.

### PDFs

**Apache PDFBox** extracts text from PDFs in pure Java:

```java
try (PDDocument pdf = Loader.loadPDF(file.toFile())) {          // PDFBox 3.x API
    String text = new PDFTextStripper().getText(pdf);
}
```

If a PDF contains only scanned images (no text layer), `getText` returns almost nothing — then render pages to images and OCR them (Module 6). **Apache Tika** is an alternative that detects and extracts text from hundreds of formats (PDF, Word, PowerPoint…) behind one call, at the cost of a much larger dependency.

### Google Docs and Drive

For a Doc shared as "anyone with the link":

```text
https://docs.google.com/document/d/<ID>/edit        → open in browser
https://docs.google.com/document/d/<ID>/export?format=txt   → plain text download
```

For a Drive file (often a PDF):

```text
https://drive.google.com/file/d/<ID>/view           → viewer page
https://drive.google.com/uc?export=download&id=<ID> → direct download (small files)
```

Extract the `<ID>` with a regex and rewrite the URL. If the file isn't shared publicly, you'll get a login page — classify as permanent ("this file isn't public").

### Notion and other JavaScript-rendered pages

Public Notion pages build their content with JavaScript, so Jsoup sees almost nothing (you saw this in lesson 05-03). Options, simplest first: use the page's Open Graph description as a short summary; ask yourself to "Export → PDF" from Notion and send the PDF; or, as an advanced extension, render the page with a headless browser (Playwright for Java). Start with the simple options.

## Safety: server-side request forgery (SSRF)

Here's the danger. Your bot fetches **any URL it is sent**, from inside your server. If someone (or a malicious redirect) points it at an address that's only reachable *from inside*, your bot becomes their proxy:

- `http://169.254.169.254/…` — the cloud **metadata service** (lesson 01-01), which can expose details about your VM and, on some clouds, credentials.
- `http://localhost:8081/actuator/…` — your own admin endpoints.
- `http://192.168.1.1/` — your home router, if running at home.

This attack is called **SSRF** (server-side request forgery), and it's a top real-world web vulnerability. Even though only *you* use the bot, a creator's link could redirect anywhere. Guard every hop:

```java
@Component
public class UrlGuard {
    public void check(URI uri) {
        String scheme = String.valueOf(uri.getScheme()).toLowerCase(Locale.ROOT);
        if (!scheme.equals("http") && !scheme.equals("https"))
            throw new PermanentFailureException("Only http(s) links are allowed", null);
        if (uri.getPort() != -1 && uri.getPort() != 80 && uri.getPort() != 443)
            throw new PermanentFailureException("Unusual port refused: " + uri.getPort(), null);
        try {
            for (InetAddress a : InetAddress.getAllByName(uri.getHost())) {
                if (a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress()
                        || a.isSiteLocalAddress() || a.isMulticastAddress() || isUniqueLocalV6(a)) {
                    throw new PermanentFailureException("Refusing to fetch a private address", null);
                }
            }
        } catch (UnknownHostException e) {
            throw new PermanentFailureException("Unknown host " + uri.getHost(), e);
        }
    }

    private static boolean isUniqueLocalV6(InetAddress a) {          // fc00::/7
        return a instanceof Inet6Address && (a.getAddress()[0] & 0xFE) == 0xFC;
    }
}
```

- `isLinkLocalAddress` covers `169.254.x.x` — the metadata service.
- `isSiteLocalAddress` covers `10/8`, `172.16/12` and `192.168/16`.
- Checking **every redirect hop** matters: a harmless-looking public link can redirect to `http://169.254.169.254/`.

Other habits for the fetcher: never send your cookies or tokens with these requests; cap size and time; and run the bot as an unprivileged user (Module 10) so even a mistake can't touch much.

> [!info] A known gap: DNS rebinding
> A sneaky server can answer the DNS lookup in your check with a public IP and the real connection with a private one. Fully closing that gap means connecting to the exact IP you checked (or routing fetches through a filtering proxy). For a personal bot that only fetches links you chose to send, the checks above are a solid, proportionate defence — but know the gap exists; it's a great interview detail.

## Putting it together

```flow
Link -> Unwrap l.instagram.com -> Follow redirects | guard every hop -> Content-Type? -> HTML → Jsoup | PDF → PDFBox | Doc → export -> Clean text -> LLM | same as captions and slides
```

The output is the same as for posts: a title, an author/source, and a block of text for the LLM stage. One pipeline, several inputs.

## Try it

1. Collect three real "comment for the link" resources from your DMs (or find public equivalents): one PDF, one Google Doc or Drive file, one web page. Note what each link redirects through with `curl -sIL`.
2. Implement the redirect loop with `Redirect.NEVER` and print every hop for a `bit.ly` link.
3. Extract text from a PDF with PDFBox and from a web page with Jsoup; compare the quality.
4. Convert a public Google Doc link to its `export?format=txt` form and download it.
5. Implement `UrlGuard` and test that it refuses `http://169.254.169.254/latest/`, `http://localhost:8081/`, `http://10.0.0.5/`, `ftp://example.com/` and `http://example.com:22/`, but allows `https://example.com/`.

## Check yourself

**Q:** Why check `Content-Type` rather than the URL's ending to decide how to extract text?

**A:** URLs often don't end in a file extension (redirects, viewers, export links), and endings can lie. The response's `Content-Type` header says what the server actually sent.

**Q:** What is SSRF, and why does it matter even for a personal bot?

**A:** Server-side request forgery is tricking a server into fetching URLs on an attacker's behalf, reaching internal-only addresses like the cloud metadata service or local admin endpoints. Your bot fetches links from the internet, and any link could redirect to such an address, so it must refuse private destinations.

**Q:** Why must the SSRF check run on every redirect hop, not just the first URL?

**A:** A public, harmless-looking URL can redirect to a private address. Checking only the first URL would let the redirect smuggle the request inside.

**Q:** A creator's PDF yields almost no text with PDFBox. What's likely going on, and what do you do?

**A:** It's probably a scanned or image-only PDF with no text layer. Render its pages to images and run OCR on them instead.

## Go deeper

- [OWASP: SSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html) — the defences in depth.
- [Apache PDFBox](https://pdfbox.apache.org) — PDF text extraction in Java.
- [Apache Tika](https://tika.apache.org) — one API for text from many formats.
