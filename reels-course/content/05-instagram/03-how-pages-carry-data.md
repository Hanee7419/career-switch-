---
id: 05-03
title: "How web pages carry data: HTML, meta tags, JSON and sessions"
minutes: 35
summary: What's inside a web page beyond what you see — the HTML tree, Open Graph meta tags, JSON-LD, data embedded in scripts, pages built by JavaScript, and why curl often sees something different from your browser. With Jsoup to read it.
keywords: html dom head meta open graph og:title og:description og:image json-ld script embedded json client side rendering javascript user agent cookies session login wall devtools network tab graphql jsoup css selector
---

Downloader tools seem magical until you know what they do: they read web pages and the requests those pages make, the same way your browser does. This lesson teaches that skill. You'll use it directly for creators' resource links (lesson 05-06) and for understanding why Instagram downloads break.

## A web page is a tree

HTML is nested elements, and the browser turns it into a tree called the **DOM**:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <title>7 Spring Boot annotations you misuse</title>
  <meta property="og:title" content="7 Spring Boot annotations you misuse">
  <meta property="og:description" content="Slide-by-slide guide to @Transactional, @Async…">
  <meta property="og:image" content="https://cdn.example.com/cover.jpg">
  <script type="application/ld+json">{"@type": "Article", "author": {"name": "Dev Notes"}}</script>
</head>
<body>
  <article>
    <h1>7 Spring Boot annotations you misuse</h1>
    <p>Most people put <code>@Transactional</code> on private methods…</p>
  </article>
</body>
</html>
```

- `<head>` holds **metadata** — not shown on the page, but read by browsers, search engines and link previews.
- `<body>` holds the visible content.

## Meta tags: the page's business card

When you paste a link into Telegram and it shows a preview card with a title, description and image, Telegram read the **Open Graph** meta tags:

| Tag | Holds |
|---|---|
| `og:title` | Title |
| `og:description` | Short description — for social posts often the start of the **caption** |
| `og:image` | Preview image URL |
| `og:video` | Video URL (sometimes) |
| `og:type`, `og:url` | Kind of object, canonical URL |

Twitter-style `twitter:*` tags and the plain `<meta name="description">` carry similar information. For many pages, meta tags alone give you a usable title and summary.

## JSON-LD: structured data for machines

Many sites include a `<script type="application/ld+json">` block describing the page as structured JSON (schema.org vocabulary): article headline, author, publish date, sometimes the full text. When present, it's the most reliable machine-readable source on the page.

## Data hidden in scripts

Modern sites often embed their data as JSON inside a `<script>` tag, which JavaScript then uses to render the page. Tools find these blobs and parse them. They're **undocumented** and change whenever the site's developers change their code — one big reason scrapers break.

## Server-rendered vs JavaScript-rendered pages

- **Server-rendered**: the HTML already contains the content. `curl` sees the same text you see. Easy.
- **Client-rendered**: the HTML is a near-empty shell plus JavaScript; the browser runs the script, which *fetches* the data and builds the page. `curl` sees the empty shell. Notion pages and many modern apps work this way.

For client-rendered pages, you either call the same data API the page calls (if you can find it and it's allowed), or run a real browser engine in "headless" mode (Playwright, Selenium) and read the page after scripts run — heavier, but sometimes the only way.

## Why curl sees something different

Ask for an Instagram post with plain curl and you may get a login redirect or a minimal page. The browser and curl differ in ways sites look at:

- **Cookies** — your browser is logged in; curl isn't (lesson 01-02).
- **User-Agent** — sites treat unknown clients with suspicion.
- **JavaScript** — curl doesn't run it.
- **Request fingerprint** — header order, TLS details and HTTP/2 behaviour reveal "this isn't a real browser". That's what `yt-dlp`'s **impersonation** option (via `curl_cffi`) addresses.

## Watching what a page really does: DevTools

Open any page in Chrome or Firefox, press `F12` → **Network** tab, then reload. You'll see every request the page makes: HTML, scripts, images and **XHR/fetch** calls returning JSON. Click one to see its headers, cookies and response. This is how tool authors discover the hidden APIs a site uses — and how you can debug "why does my fetcher get different data than my browser?".

> [!tip] Copy as cURL
> In the Network tab, right-click a request → **Copy → Copy as cURL**. Paste it into a terminal and you've reproduced exactly what the browser sent, cookies and all. Then remove headers one by one to learn which ones matter. (Be careful: the copied command contains your session cookies — don't share it.)

## Reading HTML in Java with Jsoup

**Jsoup** parses HTML (even messy HTML) and lets you query it with **CSS selectors**:

```xml
<dependency>
    <groupId>org.jsoup</groupId>
    <artifactId>jsoup</artifactId>
    <version><!-- latest from Maven Central --></version>
</dependency>
```

```java
Document doc = Jsoup.connect(url)
        .userAgent("Mozilla/5.0 (X11; Linux x86_64) reelsbot/0.1")
        .timeout(15_000)
        .maxBodySize(5 * 1024 * 1024)       // don't load huge pages into memory
        .followRedirects(true)
        .get();

String title = doc.select("meta[property=og:title]").attr("content");
if (title.isBlank()) title = doc.title();
String description = doc.select("meta[property=og:description]").attr("content");

doc.select("script, style, nav, footer, header, aside").remove();   // drop boilerplate
String text = doc.body().text();                                     // visible text, whitespace collapsed
```

CSS selectors you'll use:

| Selector | Matches |
|---|---|
| `meta[property=og:title]` | `<meta>` with that attribute value |
| `article p` | `<p>` inside `<article>` |
| `h1, h2, h3` | any of these |
| `script[type=application/ld+json]` | JSON-LD blocks |
| `a[href]` | links with an `href` |

Get JSON-LD like this, then parse it with Jackson:

```java
for (Element s : doc.select("script[type=application/ld+json]")) {
    JsonNode ld = json.readTree(s.data());    // .data() = raw script content
}
```

> [!warning] Jsoup is for pages you're allowed to read
> Use it freely for creators' public resource pages and articles (lesson 05-06). For Instagram itself, use the dedicated tools in the next lesson — they handle sessions, rate limits and Instagram's changing internals far better than hand-written scraping.

## Try it

1. Open any article page, press `F12`, and in the **Elements** tab find its `og:title`, `og:description` and `og:image`. Find whether it has a JSON-LD block.
2. In the **Network** tab, reload the page and find one request returning JSON. Look at its response.
3. Run `curl -s https://github.com/yt-dlp/yt-dlp | grep -i 'og:'` and compare the tags with what GitHub shows in a link preview.
4. In Java, use Jsoup to print the title, `og:description` and the first 500 characters of body text for three article URLs of your choice.
5. Find a page that's client-rendered (a Notion public page works well): compare what Jsoup's `body().text()` returns with what you see in the browser. Write in your notes why they differ.

## Check yourself

**Q:** What are Open Graph tags and why are they useful to the bot?

**A:** They're `<meta property="og:…">` tags in a page's `<head>` that describe it for previews: title, description, image, URL. They give a quick, fairly reliable title and summary without parsing the whole page.

**Q:** Why might `curl` receive a different page than your browser for the same URL?

**A:** The browser sends login cookies, a normal User-Agent and a browser-like request fingerprint, and it runs JavaScript that loads content. curl does none of these, so sites may redirect it to login, serve less content, or return only an empty JavaScript shell.

**Q:** What's the difference between a server-rendered and a client-rendered page, for scraping?

**A:** A server-rendered page's HTML already contains the content, so a simple HTTP fetch works. A client-rendered page builds its content with JavaScript after loading, so you need its data API or a headless browser to see the content.

**Q:** Why should you be careful with "Copy as cURL" commands?

**A:** They include your session cookies and other headers, which can grant access to your account. Treat them like passwords and never share them.

## Go deeper

- [MDN: What's in the head?](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content/Webpage_metadata) — metadata and meta tags.
- [The Open Graph protocol](https://ogp.me) — every `og:` property.
- [Jsoup cookbook](https://jsoup.org/cookbook/) — parsing, selectors and extraction recipes.
