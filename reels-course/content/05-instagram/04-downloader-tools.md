---
id: 05-04
title: "Downloader tools: gallery-dl, yt-dlp and instaloader"
minutes: 50
summary: What each tool is best at, giving them your session cookies safely, the exact commands for carousels and reels, reading their metadata JSON, calling them from Java, classifying their failures, and keeping them updated.
keywords: gallery-dl yt-dlp instaloader cookies cookies.txt netscape format cookies-from-browser firefox write-metadata write-info-json dump json -J output template impersonate curl_cffi pipx upgrade error classification login required rate limit 401 429 downloader interface fallback
---

This is where the bot touches Instagram. You'll use maintained open-source tools that already solve logins, sessions, rate limits and Instagram's changing internals. Your job is to call them well and interpret what they say.

## Which tool for what

| Tool | Best at | Language | Notes |
|---|---|---|---|
| **gallery-dl** | Image posts and **carousels**, with per-image metadata | Python | Downloads every slide; writes a JSON file with caption, author, date |
| **yt-dlp** | **Videos and reels** (and thousands of other sites) | Python | Rich metadata JSON; can extract audio; browser impersonation |
| **instaloader** | Instagram-specific: posts, profiles, saved collections | Python | Also scriptable as a Python library |

A sensible default: **gallery-dl for `/p/` links** (carousels are your most valuable content) and **yt-dlp for `/reel/` links**, each falling back to the other if it fails.

## Cookies: how the tools log in

These tools act as *you* (well — your secondary account) by reusing a **logged-in browser session**. Two ways to hand it over:

**Option A — read straight from a browser on the same machine** (great on your laptop):

```bash
gallery-dl --cookies-from-browser firefox "https://www.instagram.com/p/DAbc123XyZ/"
yt-dlp     --cookies-from-browser firefox "https://www.instagram.com/reel/DCxYz12AbCd/"
```

Firefox is the most reliable source; Chromium-based browsers increasingly encrypt cookies in ways tools can't read.

**Option B — a `cookies.txt` file** (needed on a server with no browser): log in to instagram.com in a browser with the secondary account, export cookies for `instagram.com` in **Netscape cookies.txt format** (with a reputable "cookies.txt" browser extension that runs locally), and copy the file to the bot's machine:

```bash
chmod 600 ~/reelsbot/instagram.cookies.txt      # readable only by you
gallery-dl --cookies ~/reelsbot/instagram.cookies.txt "https://www.instagram.com/p/DAbc123XyZ/"
```

> [!warning] A cookies file is a password
> Anyone with it can use that Instagram account until the session expires. Keep it out of Git (your `.gitignore` already ignores `*.cookies.txt`), store it with `600` permissions, never paste it anywhere, and log out of that browser session to invalidate it if it ever leaks.

Sessions expire (weeks to months) or get invalidated by Instagram. Recent yt-dlp versions detect invalidated cookies and say so — your bot must turn that into a clear "please refresh cookies" message.

## Carousels with gallery-dl

```bash
mkdir -p /tmp/job-DAbc123XyZ
gallery-dl \
  --cookies ~/reelsbot/instagram.cookies.txt \
  --write-metadata \
  -D /tmp/job-DAbc123XyZ \
  -f "{num:>02}.{extension}" \
  "https://www.instagram.com/p/DAbc123XyZ/"
```

- `-D` — download straight into this folder (no nested `gallery-dl/instagram/…` tree).
- `-f "{num:>02}.{extension}"` — name files `01.jpg`, `02.jpg`… so they sort in slide order.
- `--write-metadata` — write a `.json` file next to each image.

Result:

```text
/tmp/job-DAbc123XyZ/
├── 01.jpg   01.jpg.json
├── 02.jpg   02.jpg.json
└── 03.webp  03.webp.json
```

Open one of the JSON files with `jq` and explore. You'll find fields such as the caption (`description`), the author (`username`, `fullname`), the post date, the shortcode and the slide number — exact key names can differ between versions, so **look at the real file** before writing code against it.

## Reels with yt-dlp

```bash
yt-dlp \
  --cookies ~/reelsbot/instagram.cookies.txt \
  --write-info-json \
  -o "/tmp/job-DCxYz12AbCd/video.%(ext)s" \
  "https://www.instagram.com/reel/DCxYz12AbCd/"
```

- `-o` is an **output template**: `%(ext)s` becomes `mp4`, `%(id)s` the post ID, etc.
- `--write-info-json` writes `video.info.json` with `description` (the caption), `uploader`, `channel`, `timestamp`, `duration` and much more.
- `-J` instead prints that JSON **without downloading** — handy to inspect quickly: `yt-dlp -J --cookies … URL | jq '.description, .duration'`.
- `--impersonate chrome` makes requests look like Chrome (needs the `curl-cffi` extra you installed in lesson 00-02). Try it when downloads fail with blocks that browsers don't get.

## instaloader, briefly

```bash
instaloader --login your_secondary_account          # once; stores a session file
instaloader --no-compress-json -- -DAbc123XyZ       # download one post by shortcode (note the "-- -")
```

It writes images, a `.txt` caption and a JSON metadata file (compressed as `.json.xz` unless you pass `--no-compress-json`). Useful as a third fallback, and handy for exploring Instagram data from Python.

## Calling them from Java

Hide the tools behind an interface so the pipeline doesn't care which one ran:

```java
public interface Downloader {
    boolean supports(InstagramPost post);
    DownloadedPost download(InstagramPost post, Path workDir);
}

public record DownloadedPost(String shortcode, List<Path> images, Optional<Path> video,
                             String caption, String author, Instant postedAt) {
    public DownloadedPost { images = List.copyOf(images); }
}
```

A gallery-dl implementation, using the `ProcessRunner` from lesson 02-07:

```java
@Component
public class GalleryDlDownloader implements Downloader {
    private final ProcessRunner runner;
    private final BotProperties props;
    private final JsonMapper json = JsonMapper.builder().build();

    public GalleryDlDownloader(ProcessRunner runner, BotProperties props) {
        this.runner = runner;
        this.props = props;
    }

    @Override public boolean supports(InstagramPost p) { return p.kind() == PostKind.POST; }

    @Override
    public DownloadedPost download(InstagramPost post, Path workDir) {
        ProcessResult r = runner.run(List.of(
                props.tools().galleryDl(),
                "--cookies", props.instagram().cookiesFile().toString(),
                "--write-metadata",
                "-D", workDir.toString(),
                "-f", "{num:>02}.{extension}",
                post.canonicalUrl()), workDir, Duration.ofMinutes(3));

        if (!r.ok()) throw classify(r);

        List<Path> images = listMedia(workDir, "jpg", "jpeg", "png", "webp");
        if (images.isEmpty()) throw new PermanentFailureException("No images found for " + post.shortcode(), null);
        JsonNode meta = readJson(images.getFirst().resolveSibling(images.getFirst().getFileName() + ".json"));
        return new DownloadedPost(post.shortcode(), images, Optional.empty(),
                meta.path("description").asString(""),
                meta.path("username").asString(""),
                parseDate(meta.path("date").asString("")));
    }

    static RuntimeException classify(ProcessResult r) {
        String out = r.output().toLowerCase(Locale.ROOT);
        if (r.timedOut())                                         return new TemporaryFailureException("Download timed out", Duration.ofMinutes(10), null);
        if (out.contains("429") || out.contains("rate limit")
                || out.contains("please wait"))                   return new TemporaryFailureException("Instagram rate limit", Duration.ofMinutes(30), null);
        if (out.contains("401") || out.contains("login")
                || out.contains("cookies"))                       return new PermanentFailureException("Instagram login needed — refresh the cookies file", null);
        if (out.contains("404") || out.contains("not found")
                || out.contains("not available"))                 return new PermanentFailureException("Post not found or private", null);
        return new TemporaryFailureException("gallery-dl failed: " + lastLine(r.output()), Duration.ofMinutes(5), null);
    }
    // listMedia, readJson, parseDate, lastLine: small helpers — write them in the Try it section
}
```

The `classify` method is the heart of it: it converts a tool's messy output into the **temporary vs permanent** language your job runner understands (lesson 02-03). The exact phrases tools print change over time — collect real failure outputs in your lab log and grow the patterns from evidence.

A `YtDlpDownloader` looks the same, with the yt-dlp command and `video.info.json`. A `FallbackDownloader` can try each supporting downloader in order and only fail if all do.

## Keeping the tools alive

Instagram changes; tools release fixes, sometimes within days. Updating is part of operating this bot:

```bash
pipx upgrade gallery-dl
pipx upgrade yt-dlp
yt-dlp --version
```

Automate it: a nightly scheduled job (lesson 03-06) or a system timer that runs the upgrades, then a quick **self-test** that downloads one known public post. If the self-test fails, the bot messages you before your real shares start failing.

## Try it

1. Log in to instagram.com in Firefox with your secondary account. Download one carousel with gallery-dl using `--cookies-from-browser firefox`, with `--write-metadata`, `-D` and `-f` as above. List the folder.
2. Open a metadata JSON with `jq` and write down the exact keys holding caption, username and date in *your* version.
3. Inspect a reel without downloading: `yt-dlp -J --cookies-from-browser firefox URL | jq '{description, uploader, duration, timestamp}'`. Then download it with `--write-info-json`.
4. Export a `cookies.txt` for instagram.com, `chmod 600` it, and repeat step 1 with `--cookies`. Then deliberately use an empty cookies file and save the failure output — it's a test fixture for `classify`.
5. Implement `GalleryDlDownloader` with the helpers, plus a unit test for `classify` using your saved real outputs.

## Check yourself

**Q:** Why prefer gallery-dl for `/p/` links and yt-dlp for `/reel/` links?

**A:** gallery-dl is built around image galleries and reliably downloads every carousel slide with per-image metadata; yt-dlp specialises in video, with rich metadata and audio extraction. Each can act as the other's fallback.

**Q:** Why should the bot use a cookies file rather than your browser on the server?

**A:** The server has no logged-in browser to read cookies from. A Netscape-format cookies file exported from a browser session gives the tools the same login, and it can be locked down with file permissions.

**Q:** What does the `classify` method do and why is it important?

**A:** It turns a tool's exit code and output into the bot's own failure types — temporary (retry later, e.g. rate limits, timeouts) or permanent (needs action, e.g. expired cookies, deleted post). The job runner relies on that distinction to retry, alert you, or give up.

**Q:** Why schedule tool upgrades and a self-test?

**A:** Instagram changes break tools, and fixes ship in new versions. Upgrading regularly and testing a known post detects breakage early and tells you before your own shares start failing.

## Go deeper

- [gallery-dl on GitHub](https://github.com/mikf/gallery-dl) — options and configuration (see `docs/options.md`).
- [yt-dlp on GitHub](https://github.com/yt-dlp/yt-dlp) — README sections on output templates, cookies and impersonation.
- [Instaloader documentation](https://instaloader.github.io/) — command-line and Python usage.
