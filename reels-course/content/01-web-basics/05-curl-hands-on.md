---
id: 01-05
title: "Hands-on with curl: calling APIs by hand"
minutes: 40
summary: Become fluent with curl — see raw requests with a fake server, send JSON, form data and files, follow redirects, handle errors and pipe results into jq.
keywords: curl netcat nc raw request -v -i -X -H -d --data-urlencode -F multipart -L --fail-with-body --max-time jq bruno postman
---

Before writing a single line of Java for an API, you should call it by hand. When you can make an API do what you want with `curl`, writing the Java version is just translation — and when your Java version breaks, `curl` tells you whether the bug is in your code or in the request.

## See exactly what curl sends

The best way to understand HTTP is to watch a raw request arrive. **netcat** (`nc`) can pretend to be a server that just prints whatever it receives.

Open **two terminals**.

Terminal 1 — start a fake server on port 8080:

```bash
nc -l 8080          # on some systems: nc -l -p 8080
```

Terminal 2 — send it a request:

```bash
curl -X POST http://localhost:8080/notes \
  -H "Content-Type: application/json" \
  -d '{"title": "Spring @Transactional", "tags": ["spring", "db"]}'
```

Terminal 1 now shows the raw request — request line, headers, blank line, body — exactly as in lesson 01-02. (curl will hang waiting for a reply; press `Ctrl+C` in both.) Try again with different flags and watch what changes. This little trick will settle every "what am I actually sending?" question you'll ever have.

## The flags you'll use 90% of the time

| Flag | What it does |
|---|---|
| `-X POST` | Set the method (curl uses `GET` by default, or `POST` if you send data) |
| `-H "Name: value"` | Add a header |
| `-d '…'` | Send a body (raw) |
| `--data-urlencode "text=a & b"` | Send a form field, correctly percent-encoded |
| `-F "file=@audio.mp3"` | Multipart upload of a file (the `@` means "read from this file") |
| `-i` | Show response headers with the body |
| `-I` | Ask for headers only (a `HEAD` request) |
| `-v` | Verbose: show everything, including the TLS handshake |
| `-s` | Silent: hide the progress bar (use when piping to `jq`) |
| `-L` | Follow redirects |
| `-o file` | Save the body to a file |
| `--max-time 10` | Give up after 10 seconds total |
| `--fail-with-body` | Exit with an error code on HTTP 4xx/5xx, but still print the body |

## Sending different kinds of bodies

### JSON

```bash
curl -s -X POST https://postman-echo.com/post \
  -H "Content-Type: application/json" \
  -d '{"chat_id": 1, "text": "Saved ✅"}' | jq .
```

[Postman Echo](https://postman-echo.com) is a public test service that sends your request back to you as JSON — handy for checking what you sent. (If it's ever down, use the netcat trick instead.)

When the JSON is long, keep it in a file:

```bash
curl -s -X POST https://postman-echo.com/post \
  -H "Content-Type: application/json" \
  --data @message.json | jq .json
```

### Form fields

```bash
curl -s https://postman-echo.com/post \
  --data-urlencode "text=5 \"must-know\" tips & tricks" \
  --data-urlencode "chat_id=1" | jq .form
```

Notice how `&` and quotes survive because `--data-urlencode` encodes them.

### A file upload (multipart)

```bash
echo "pretend this is audio" > sample.txt
curl -s https://postman-echo.com/post \
  -F "model=whisper-large-v3-turbo" \
  -F "file=@sample.txt" | jq '.files, .form'
```

This is exactly the shape of a speech-to-text request in Module 6: text fields plus a file in one multipart body.

## Errors: making curl tell the truth

By default curl exits "successfully" even when the server says `404` — it did its job of fetching *a* response. In scripts, that hides failures. Compare:

```bash
curl -s https://api.github.com/repos/nope-xyz/nope ; echo "exit code: $?"
curl -s --fail-with-body https://api.github.com/repos/nope-xyz/nope ; echo "exit code: $?"
```

The second prints the error body *and* exits with code 22, so a script can react. Pair it with `--max-time` so a hung server can't freeze your script:

```bash
curl -s --fail-with-body --max-time 15 https://api.github.com/repos/yt-dlp/yt-dlp | jq .full_name
```

## Redirects and headers

```bash
curl -sI https://instagram.com | grep -i -E "^HTTP|^location"   # where does it send you?
curl -sIL https://instagram.com | grep -i -E "^HTTP|^location"  # follow every hop
```

`-L` is essential for "link in bio" pages and short links, which usually redirect two or three times.

## Variables and secrets in the shell

You'll call APIs that need secrets. Keep them out of your shell history by putting them in environment variables:

```bash
read -s TG_TOKEN        # type or paste the token; -s hides it; press Enter
export TG_TOKEN
curl -s "https://api.telegram.org/bot${TG_TOKEN}/getMe" | jq .
```

You'll create a real bot token in Module 4 — when you do, come back and run that last line. You should see your bot's name come back in JSON. It's a great moment: your first real API call to the service your project is built on.

> [!tip] Reading your shell history
> Anything you type directly as an argument (`curl …/bot123:ABC…/getMe`) lands in `~/.bash_history`. Using a variable filled by `read -s` keeps the secret out of it.

## From curl to code

Every curl command maps directly onto Java code you'll write in Module 2:

| curl | Java `HttpClient` |
|---|---|
| URL | `URI.create("https://…")` |
| `-X POST` | `.POST(...)` |
| `-H "Content-Type: application/json"` | `.header("Content-Type", "application/json")` |
| `-d '{…}'` | `HttpRequest.BodyPublishers.ofString(json)` |
| `--max-time 15` | `.timeout(Duration.ofSeconds(15))` |
| `-L` | `HttpClient.newBuilder().followRedirects(Redirect.NORMAL)` |
| reading the body | `client.send(request, BodyHandlers.ofString()).body()` |

When a Java call fails mysteriously, rebuild it in curl. If curl works and Java doesn't, the difference between them *is* the bug.

## Graphical alternatives

If you prefer clicking, **Bruno** (open-source, stores requests as plain files you can commit) and **Postman** do the same job with a UI. They're great for keeping a collection of requests per API. But learn curl first: it's on every server, including the cloud VM where your bot will run and where there's no screen.

## Try it

1. Do the netcat exercise. Send three different requests (a `GET` with a query string, a JSON `POST`, a `-F` upload) and copy the raw requests into your notes. Label the parts.
2. Send a JSON body containing a Hindi word and an emoji to Postman Echo and confirm they come back intact.
3. Use `--data-urlencode` to send a text with `&`, `=` and `#` in it, and confirm it arrives as one field.
4. Write a tiny script `check.sh` that fetches `https://api.github.com/repos/yt-dlp/yt-dlp` with `--fail-with-body --max-time 10`, prints the latest `pushed_at` with `jq`, and prints "FAILED" if curl's exit code isn't 0.
5. Follow `https://instagram.com` with `-sIL` and write down every hop.

## Check yourself

**Q:** Why does `curl https://example.com/missing` "succeed" (exit code 0) even when the server returns 404?

**A:** By default curl only reports transport failures (DNS, connection, timeout). An HTTP 404 is a valid response that it fetched successfully. Use `--fail-with-body` (or `-f`) to make HTTP error codes produce a non-zero exit code.

**Q:** When would you use `-F` instead of `-d`?

**A:** When uploading files, or mixing files and fields. `-F` builds a `multipart/form-data` body; `-d` sends a single raw or URL-encoded body.

**Q:** Your Java code gets `400 Bad Request` from an API, but you're sure the request is right. What's the fastest way to find the bug?

**A:** Rebuild the same request with curl. If curl works, compare what Java sends with what curl sends (headers, body, encoding) — for example by pointing both at a netcat listener. The difference is the bug.

**Q:** Why put a token into a variable with `read -s` instead of typing it into the command?

**A:** Typed arguments are saved in your shell history file (and can show up in process listings). `read -s` reads it without echoing and without recording it in history.

## Go deeper

- [Everything curl](https://everything.curl.dev) — the free book by curl's author.
- [curl man page](https://curl.se/docs/manpage.html) — every flag explained.
- [Bruno](https://www.usebruno.com) — an open-source API client that saves requests as files.
