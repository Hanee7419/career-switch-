---
id: 09-03
title: "When the bot lives on a server: writing straight to Dropbox"
minutes: 50
summary: Without Obsidian on the server, the bot must talk to Dropbox itself. Compare rclone and the Dropbox API, set up an app with a refresh token, download and upload files, use revision numbers so you never overwrite your own phone edits, and keep the bot's index in step.
keywords: headless server dropbox api oauth app full dropbox access refresh token access token files download upload dropbox-api-arg rev mode update optimistic concurrency conflict list_folder recursive rclone bisync remotely save case insensitive
---

On a cloud VM there's no Obsidian app, so Remotely Save can't run there. Yet your phone still expects notes to appear in `/Apps/remotely-save/<vault>/` in Dropbox. The bot must put them there **itself** — and must never overwrite edits you made on your phone. This lesson solves both.

## Two approaches

```flow
A: rclone | sync a local vault folder with Dropbox on a timer
B: Dropbox API | the bot reads and writes each note directly, with revision checks
```

### A. rclone: sync a folder

**rclone** is a command-line tool that syncs folders with dozens of cloud services. You'd keep a local copy of the vault on the server and run, every few minutes:

```bash
rclone bisync /var/lib/reelsbot/vault dropbox:Apps/remotely-save/Vault --resilient
```

`bisync` is two-way: your phone's edits (uploaded by Remotely Save) come down, the bot's new notes go up. It's simple to set up and works with the bot's existing file-writing code unchanged. The catch is timing: if you edit a note on your phone and the bot updates the same note *before* the next bisync pulls your edit, the bot works on a stale copy and the next sync has a conflict to resolve. With a short interval and small bot edits, that's rare — but possible.

### B. The Dropbox API: read-modify-write with revisions

The bot downloads the current note from Dropbox right before changing it, edits it in memory (lesson 08-06), and uploads it **only if nobody changed it in between**. Dropbox supports exactly that check with file **revisions**. More code, but correct by design. The rest of this lesson builds it.

## Step 1: a Dropbox app and a refresh token

1. Go to the Dropbox App Console and **create an app**: *Scoped access*, **Full Dropbox** (it must reach `/Apps/remotely-save/`, which belongs to a different app), a unique name.
2. In **Permissions**, enable `files.content.read`, `files.content.write` and `files.metadata.read`, and save.
3. Get a **refresh token** once, using the OAuth flow from lesson 01-04 with `token_access_type=offline`. Open in a browser:

```text
https://www.dropbox.com/oauth2/authorize?client_id=APP_KEY&response_type=code&token_access_type=offline
```

Approve, copy the code shown, then exchange it:

```bash
curl -s https://api.dropboxapi.com/oauth2/token \
  -d code=THE_CODE -d grant_type=authorization_code \
  -u APP_KEY:APP_SECRET | jq '{refresh_token, expires_in}'
```

Store `refresh_token`, `APP_KEY` and `APP_SECRET` in the server's environment file (lesson 03-03). Access tokens last a few hours; the refresh token keeps working until revoked.

## Step 2: getting an access token in Java

```java
@Component
public class DropboxAuth {
    private final RestClient http = RestClient.create("https://api.dropboxapi.com");
    private final BotProperties.Dropbox cfg;
    private String accessToken;
    private Instant expiresAt = Instant.EPOCH;

    public DropboxAuth(BotProperties props) { this.cfg = props.dropbox(); }

    public synchronized String token() {
        if (Instant.now().isAfter(expiresAt.minusSeconds(120))) {      // refresh a little early
            MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
            form.add("grant_type", "refresh_token");
            form.add("refresh_token", cfg.refreshToken());
            form.add("client_id", cfg.appKey());
            form.add("client_secret", cfg.appSecret());
            JsonNode res = http.post().uri("/oauth2/token")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form).retrieve().body(JsonNode.class);
            accessToken = res.path("access_token").asString();
            expiresAt = Instant.now().plusSeconds(res.path("expires_in").asLong(14_400));
        }
        return accessToken;
    }
}
```

## Step 3: download and upload

Dropbox's file endpoints put their JSON arguments in a **header** called `Dropbox-API-Arg`, and the file content in the body:

```java
public record RemoteFile(String content, String rev) { }

public Optional<RemoteFile> download(String path) {
    return http.post().uri("https://content.dropboxapi.com/2/files/download")
            .header("Authorization", "Bearer " + auth.token())
            .header("Dropbox-API-Arg", json.writeValueAsString(Map.of("path", path)))
            .exchange((req, res) -> {
                if (res.getStatusCode().value() == 409) return Optional.<RemoteFile>empty();   // path not found
                if (!res.getStatusCode().is2xxSuccessful()) throw new TemporaryFailureException("Dropbox download " + res.getStatusCode(), Duration.ofSeconds(30), null);
                JsonNode meta = json.readTree(res.getHeaders().getFirst("Dropbox-API-Result"));   // metadata, incl. "rev"
                String body = new String(res.getBody().readAllBytes(), StandardCharsets.UTF_8);
                return Optional.of(new RemoteFile(body, meta.path("rev").asString()));
            });
}
```

(`409` from Dropbox means "this operation conflicts with the current state" — for a download, usually that the file doesn't exist.)

To upload, choose a **write mode**:

| Mode | Meaning |
|---|---|
| `{".tag": "add"}` | Create; if the path exists, fail (or auto-rename) |
| `{".tag": "overwrite"}` | Replace whatever is there — **dangerous for notes you edit** |
| `{".tag": "update", "update": "<rev>"}` | Replace **only if** the current revision is still `<rev>` |

```java
public String upload(String path, String content, String expectedRev) {     // expectedRev == null → new file
    Map<String, Object> mode = expectedRev == null
            ? Map.of(".tag", "add")
            : Map.of(".tag", "update", "update", expectedRev);
    Map<String, Object> arg = Map.of("path", path, "mode", mode, "autorename", false, "mute", true);
    return http.post().uri("https://content.dropboxapi.com/2/files/upload")
            .header("Authorization", "Bearer " + auth.token())
            .header("Dropbox-API-Arg", asciiJson(arg))
            .contentType(MediaType.APPLICATION_OCTET_STREAM)
            .body(content.getBytes(StandardCharsets.UTF_8))
            .exchange((req, res) -> {
                if (res.getStatusCode().value() == 409) throw new ConflictException(path);   // someone changed it
                if (!res.getStatusCode().is2xxSuccessful()) throw new TemporaryFailureException("Dropbox upload " + res.getStatusCode(), Duration.ofSeconds(30), null);
                return json.readTree(res.getBody()).path("rev").asString();
            });
}
```

> [!warning] Non-ASCII in the header
> HTTP headers must be ASCII, but note names can contain Hindi letters or "—". Dropbox requires such characters in `Dropbox-API-Arg` to be escaped as `\uXXXX`. Make `asciiJson()` serialise the map and then replace every character above U+007F with its `\uXXXX` escape (for characters outside the Basic Multilingual Plane, escape both surrogate halves).

## Step 4: optimistic concurrency — never clobber your edits

```flow
Download note | text + rev 7 -> Edit in memory | ensureLine -> Upload with "update: rev 7" -> 200 → done | 409 → someone changed it → start again
```

```java
public void ensureLineRemote(String path, Function<String, String> edit, Supplier<String> newNote) {
    for (int attempt = 0; attempt < 3; attempt++) {
        Optional<RemoteFile> cur = dropbox.download(path);
        String before = cur.map(RemoteFile::content).orElseGet(newNote);
        String after = edit.apply(before);
        if (after.equals(before) && cur.isPresent()) return;                 // nothing to do (idempotent)
        try {
            dropbox.upload(path, after, cur.map(RemoteFile::rev).orElse(null));
            return;
        } catch (ConflictException e) {
            // Your phone uploaded a change between our download and upload: retry on the fresh copy
        }
    }
    throw new TemporaryFailureException("Kept conflicting on " + path, Duration.ofMinutes(5), null);
}
```

This pattern is **optimistic concurrency control**: assume no one else is editing, but *verify* at write time, and redo the work if you were wrong. Databases, Git and Google Docs all use variations of it. Combined with the bot only touching its marker sections, your phone edits are never lost — at worst, the bot's change waits a few seconds.

> [!bot] In your bot
> Hide this behind the same interface as local writing — e.g. `VaultStore` with `LocalVaultStore` (desktop, Remotely Save uploads) and `DropboxVaultStore` (server). The NoteWriter's `plan()` and `ensureLine` logic doesn't change at all; only *where* text is read and written does.

## Step 5: knowing what exists

Linking (lesson 07-08) needs the list of existing concept titles. On the server, the truth is in Dropbox. Use `files/list_folder` with `"recursive": true` (and `list_folder/continue` for more pages) to list all `.md` paths under the vault, and refresh your local index from it — on startup, and periodically. Remember: Dropbox paths are **case-insensitive**, so compare names lower-cased.

## Which approach?

| | rclone bisync | Dropbox API |
|---|---|---|
| Code changes | None — bot writes local files | A `DropboxVaultStore` implementation |
| Correctness with phone edits | Usually fine; small race window | Guaranteed by revision checks |
| Moving parts | rclone + a timer | Your code + OAuth app |
| Learning value | Ops | Real concurrency control — great interview material |

A reasonable path: start with **rclone bisync** to get running quickly, then move to the **API** approach once everything else works.

## Try it

1. Create the Dropbox app with Full Dropbox access and the three permissions, and get a refresh token with the curl flow above.
2. With curl, upload a test note to `/Apps/remotely-save/<vault>/Inbox test.md` (mode `add`). Open Obsidian on your phone, sync, and find it.
3. Download it with curl and note its `rev` in the `Dropbox-API-Result` header. Edit it on your phone and sync. Now try uploading with mode `update` and the **old** rev — observe the 409 conflict.
4. Implement `DropboxAuth`, `download`, `upload` (with `asciiJson`) and `ensureLineRemote` in Java. Test with a note title containing Hindi letters.
5. Alternatively (or as well), install rclone, configure a Dropbox remote, and run `rclone bisync` between a local folder and the vault path; note what happens on a conflict.

## Check yourself

**Q:** Why does the bot's Dropbox app need Full Dropbox access rather than an app folder?

**A:** The vault lives in Remotely Save's app folder (`/Apps/remotely-save/…`), which belongs to a different app. An app-folder app can only see its own folder, so it couldn't reach the vault.

**Q:** What does upload mode `update` with a rev do?

**A:** It replaces the file only if its current revision still equals the given rev. If someone changed the file since you downloaded it, Dropbox rejects the upload with a conflict instead of overwriting.

**Q:** What is optimistic concurrency control?

**A:** Proceeding without locks on the assumption no one else is editing, but checking at write time (with a version or revision) and redoing the work on the fresh copy if someone did.

**Q:** Why must non-ASCII characters in `Dropbox-API-Arg` be escaped?

**A:** HTTP header values must be ASCII. Paths with characters like Hindi letters or "—" must be sent as `\uXXXX` escapes inside the header's JSON.

## Go deeper

- [Dropbox HTTP API documentation](https://www.dropbox.com/developers/documentation/http/documentation) — download, upload, list_folder and errors.
- [Dropbox OAuth guide](https://developers.dropbox.com/oauth-guide) — refresh tokens and offline access.
- [rclone: Dropbox](https://rclone.org/dropbox/) and [rclone bisync](https://rclone.org/bisync/) — the folder-sync route.
