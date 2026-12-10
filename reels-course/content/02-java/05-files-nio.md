---
id: 02-05
title: Files and folders with java.nio
minutes: 35
summary: Paths, reading and writing text, creating folders, temp directories for downloads, atomic writes that never leave half a note, cleaning up, and blocking path-traversal attacks.
keywords: java nio path files resolve normalize createdirectories writestring readstring standardopenoption append atomic move temp directory walk delete path traversal working directory
---

Your bot's final output is **files**: Markdown notes in a vault folder. Along the way it creates many temporary files — downloaded slides, video, extracted audio — that must be cleaned up. And because a sync tool may read your notes at any moment, *how* you write files matters. Java's `java.nio.file` package (`Path` and `Files`) handles all of it.

## Path: an address, not a file

A `Path` represents a location. Creating one doesn't touch the disk:

```java
Path vault = Path.of("/home/hanisha/lab/test-vault");
Path note  = vault.resolve("Sources").resolve("DAbc123XyZ.md");
// /home/hanisha/lab/test-vault/Sources/DAbc123XyZ.md
```

The methods you'll use:

| Method | Does | Example result |
|---|---|---|
| `resolve("x")` | Append a part | `vault/x` |
| `getParent()` | Folder containing it | `vault/Sources` |
| `getFileName()` | Last part | `DAbc123XyZ.md` |
| `normalize()` | Remove `.` and `..` | `a/b/../c` → `a/c` |
| `toAbsolutePath()` | Make absolute using the working directory | `/home/…/a/c` |
| `relativize(other)` | Path from this to other | `Sources/DAbc123XyZ.md` |
| `startsWith(other)` | Is it inside? | `true`/`false` |

### The working-directory trap

A **relative** path like `Path.of("notes/x.md")` is resolved against the **current working directory** — whatever folder the program was started from. In your IDE that's the project folder; under systemd on a server it may be `/`. Code that "worked on my machine" then writes notes into the wrong place or fails with permission errors.

**Rule:** configure absolute paths (the vault location, the temp folder) and build every other path from them with `resolve`. Never depend on the working directory.

## Reading and writing text

```java
// Whole file → String (UTF-8)
String content = Files.readString(note);

// String → file: creates or overwrites
Files.writeString(note, markdown);

// Append to the end, creating the file if missing
Files.writeString(log, line + "\n", StandardOpenOption.CREATE, StandardOpenOption.APPEND);

// Line by line, for big files (close the stream!)
try (Stream<String> lines = Files.lines(note)) {
    long headings = lines.filter(l -> l.startsWith("#")).count();
}
```

Checks and folders:

```java
Files.exists(note);                     // careful: the answer can be stale a moment later
Files.isDirectory(vault);
Files.createDirectories(note.getParent());   // creates every missing folder; fine if it already exists
```

## Atomic writes: never leave half a note

`Files.writeString` writes in pieces. If the bot crashes, the disk fills, or — very likely — **a sync tool or Obsidian reads the file mid-write**, someone sees a truncated note. And a truncated note can get synced to your phone and overwrite the good copy there.

The fix is a classic pattern: **write to a temporary file in the same folder, then atomically rename it** over the real one. A rename within one file system is all-or-nothing, so readers see either the old file or the complete new one — never something in between.

```java
public static void writeAtomically(Path target, String content) throws IOException {
    Files.createDirectories(target.getParent());
    Path tmp = Files.createTempFile(target.getParent(), ".tmp-", ".md");
    try {
        Files.writeString(tmp, content);
        Files.move(tmp, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
    } finally {
        Files.deleteIfExists(tmp);   // only matters if something failed before the move
    }
}
```

Two details matter:

- The temp file must be in the **same folder** (or at least the same disk), or the "move" becomes a copy and loses atomicity.
- Start temp names with a dot (`.tmp-…`). Obsidian and most sync tools ignore hidden files, so they won't briefly show up as notes.

> [!bot] In your bot
> Every note write goes through one `writeAtomically` method. It's five lines that prevent the nastiest class of sync bugs you'd otherwise meet in Module 9.

## Temporary working folders

Each job downloads files: a carousel's images, a reel's video, extracted audio. Give each job its own temp folder and delete it at the end:

```java
Path work = Files.createTempDirectory("reelsbot-" + shortcode + "-");
try {
    // download into work, extract text, etc.
} finally {
    deleteRecursively(work);
}

static void deleteRecursively(Path root) throws IOException {
    if (!Files.exists(root)) return;
    try (Stream<Path> walk = Files.walk(root)) {
        walk.sorted(Comparator.reverseOrder())     // children before parents
            .forEach(p -> {
                try { Files.delete(p); }
                catch (IOException e) { throw new UncheckedIOException(e); }
            });
    }
}
```

`Files.walk` lists everything under a folder; sorting in reverse order deletes files before the folders that contain them. A reel can be 50–100 MB; forgetting cleanup fills a small cloud disk in weeks.

## Listing notes in the vault

To link new notes to existing ones (Module 7), the bot needs the list of current note titles:

```java
List<String> titles;
try (Stream<Path> files = Files.walk(vault)) {
    titles = files
        .filter(p -> p.toString().endsWith(".md"))
        .filter(p -> !vault.relativize(p).toString().startsWith("."))   // skip .obsidian, .trash
        .map(p -> p.getFileName().toString().replaceFirst("\\.md$", ""))
        .sorted()
        .toList();
}
```

## Security: path traversal

Suppose a file name comes from outside — an LLM-suggested title, a name in downloaded metadata. If it contains `../`, a naive `vault.resolve(name)` can escape the vault:

```java
vault.resolve("../../.bashrc")   // → /home/hanisha/.bashrc  😱
```

Your `safeFileName` from the last lesson already strips `/`, but defence in depth is cheap. Check every final path **before** writing:

```java
Path target = vault.resolve(folder).resolve(fileName + ".md").normalize();
if (!target.startsWith(vault.normalize())) {
    throw new IllegalArgumentException("Refusing to write outside the vault: " + target);
}
```

This is a real class of security bug (called **path traversal**). Two lines prevent it.

## Try it

1. Write `writeAtomically` and use it to write a note into your test vault. Open it in Obsidian.
2. Prove atomicity matters: write a program that writes a 5 MB string with plain `Files.writeString` in a loop while another thread reads the file and reports whenever it sees a different length than expected. Then switch to `writeAtomically` and run it again.
3. Write a method that creates a temp folder, creates ten dummy files in nested subfolders, then deletes everything with `deleteRecursively`. Confirm with `ls /tmp` that nothing is left.
4. Write `listNoteTitles(vault)` and run it against your test vault after creating a few notes (including one in a subfolder and one in `.obsidian`, which must be skipped).
5. Try `vault.resolve("../../x").normalize()` and implement the `startsWith` check so it throws.

## Check yourself

**Q:** Why does writing to a temp file and then moving it prevent half-written notes?

**A:** A rename/move within the same file system is atomic: readers see either the old file or the complete new one. The partially written data only ever exists in the temp file, which Obsidian and sync tools ignore.

**Q:** Why must the temp file be in the same folder (or file system) as the target?

**A:** Moving across file systems isn't a rename — Java has to copy the data and delete the original, which isn't atomic, and `ATOMIC_MOVE` would fail.

**Q:** Your bot works in IntelliJ but writes notes to the wrong place on the server. What's the likely cause?

**A:** It uses relative paths, which resolve against the working directory. The working directory under systemd differs from the IDE's. Configure an absolute vault path and build paths from it.

**Q:** What two-line check blocks path traversal?

**A:** Normalise the final path and verify it still starts with the (normalised) vault path; if not, refuse to write.

## Go deeper

- [dev.java: File I/O (featuring NIO.2)](https://dev.java/learn/java-io/) — the full tutorial on Path and Files.
- [Files API docs](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/file/Files.html) — every method.
- [OWASP: Path Traversal](https://owasp.org/www-community/attacks/Path_Traversal) — how the attack works.
