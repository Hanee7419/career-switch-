---
id: 06-01
title: How OCR works, and how Tesseract reads a slide
minutes: 40
summary: The stages inside an OCR engine, what Tesseract's LSTM model does, language data, page segmentation modes, output formats with confidence scores, and why Instagram slides are harder than scanned books.
keywords: ocr optical character recognition tesseract lstm neural network traineddata tessdata fast best language eng hin psm page segmentation mode oem tsv confidence hocr tess4j stylized fonts layout
---

A carousel slide is a picture. To your computer it's just a grid of coloured dots — it has no idea there are words in it. **OCR** (optical character recognition) turns those dots back into text. Knowing how it works tells you why it sometimes fails, and what to do about it.

## The stages inside an OCR engine

```flow
Image -> Clean up | grey, contrast, binarise -> Layout analysis | find blocks, lines, words -> Recognise | neural net reads each line -> Language help | dictionaries, word lists -> Text + confidence
```

1. **Preprocessing** — convert to greyscale, boost contrast, often turn the image into pure black-and-white ("binarisation"), straighten tilt.
2. **Layout analysis** (page segmentation) — find where the text is: columns, blocks, lines, words, and the order to read them in.
3. **Recognition** — read each line. Modern engines use a neural network that looks at a whole line image and outputs a sequence of characters.
4. **Language modelling** — dictionaries and word statistics nudge ambiguous readings (`c1ass` → `class`).
5. **Output** — text, plus a **confidence** for each word: how sure the engine is.

## Tesseract

**Tesseract** is the best-known open-source OCR engine: originally developed at HP, later sponsored by Google, open source since 2005. Since version 4, its recogniser is an **LSTM** neural network — a type of network good at reading sequences, which is why it reads whole lines rather than isolated letters.

### Language data

Tesseract needs a trained model per language/script, stored as `.traineddata` files (installed by `tesseract-ocr-eng`, `tesseract-ocr-hin`…):

```bash
tesseract --list-langs
# eng
# hin
# osd      ← orientation and script detection
```

Combine languages with `+`: `-l eng+hin`. Each extra language makes OCR slower and gives it more ways to misread, so only add what your slides actually contain. There are also two quality variants of the models you can download: `tessdata_fast` (smaller, quicker) and `tessdata_best` (slower, more accurate).

### Your first run

```bash
tesseract slide.png stdout -l eng
```

The second argument is the **output base name**; `stdout` means "print it". With a real name (`out`) it writes `out.txt`.

### Page segmentation modes (`--psm`)

The layout step needs to know what *kind* of image it's looking at. The default guess works for documents, not always for slides:

| `--psm` | Assumes | Try it for |
|---|---|---|
| `3` | Fully automatic page layout (default) | Normal slides with paragraphs |
| `4` | A single column of text of variable sizes | Slides with a big title then bullets |
| `6` | A single uniform block of text | A dense paragraph slide |
| `11` | Sparse text, find as much as possible in no particular order | Text scattered over a picture or diagram |
| `12` | Like 11, with orientation detection | Rotated bits of text |

There's no universally best mode. In lesson 06-02 you'll try several and keep the most confident result.

### Output formats

Plain text loses useful information. **TSV** output gives you one row per recognised word, with position and confidence:

```bash
tesseract slide.png stdout -l eng --psm 3 tsv | head
```

```text
level  page_num  block_num  par_num  line_num  word_num  left  top  width  height  conf       text
5      1         1          1        1         1         84    112  213    58      95.871803  Spring
5      1         1          1        1         2         312   112  140    58      96.214882  Boot
5      1         2          1        1         1         84    260  96     31      41.025002  @Trnsactional
```

- `level 5` rows are words; `conf` is confidence from 0 to 100 (`-1` marks non-word rows).
- `block`, `par`, `line` numbers let you rebuild paragraphs and lines.
- `left/top/width/height` say where each word was — useful for spotting text at the very bottom (often a watermark or the creator's handle).

That third word, `@Trnsactional` at 41% confidence, is the engine telling you it's unsure — exactly the signal to try again with better preprocessing or hand the slide to a vision model.

## Calling Tesseract from Java

Two options:

- **Run the command** with your `ProcessRunner` (lesson 02-07) — simple, no native-library headaches, easy to test by hand.
- **Tess4J** — a Java wrapper calling Tesseract's library in-process. Faster for many images, but you must match native library versions and a crash in native code can take down your JVM.

For a bot doing a few dozen slides a day, the command is the better choice:

```java
public OcrResult read(Path image) {
    ProcessResult r = runner.run(List.of(props.tools().tesseract(),
            image.toString(), "stdout", "-l", props.ocr().languages(), "--psm", "3", "tsv"),
            image.getParent(), Duration.ofSeconds(60));
    if (!r.ok()) throw new IllegalStateException("tesseract failed: " + r.output());
    return TsvParser.parse(r.output());     // words + confidence → lines of text + mean confidence
}

public record OcrResult(String text, double meanConfidence, int words) { }
```

(Because `ProcessRunner` returns only the last 4000 characters of output, for TSV write the output to a file instead — `tesseract slide.png out … tsv` creates `out.tsv` — and read that file. Small detail, real bug if missed.)

## Why Instagram slides are harder than books

Tesseract was built for scanned pages: black text, white paper, regular fonts, columns. Instagram carousels break every assumption:

- **Stylised fonts** — thick display fonts, handwritten styles, outlined text.
- **Colourful or dark backgrounds** — white text on purple gradients; Tesseract does best with dark text on a light background.
- **Text over photos** — busy backgrounds confuse layout analysis.
- **Mixed sizes** — a huge title and tiny footnote on one slide.
- **Decorations** — emoji, icons, arrows, "swipe →" badges, the creator's handle in a corner.
- **Code screenshots** — monospaced text with symbols like `{}`, `<>`, `->`, which language models "correct" into words.

You'll fight these in the next lesson with preprocessing, and in lesson 06-03 by knowing when to hand a slide to a vision model instead.

## Try it

1. Run `tesseract slide.png stdout -l eng` on three slides you downloaded: one plain, one with white text on a dark background, one with a code screenshot. Paste the outputs into your notes and mark the errors.
2. Run the same slides with `--psm 4`, `6` and `11`. Which mode did best for each?
3. Get TSV output for one slide and find the lowest-confidence words. Are they the ones that are actually wrong?
4. Run a slide with Hindi text with `-l eng`, then `-l eng+hin`. Compare.
5. Implement `read(Path)` with TSV written to a file, plus a `TsvParser` that rebuilds lines from `block/par/line` numbers and computes mean confidence over words.

## Check yourself

**Q:** What are the main stages inside an OCR engine?

**A:** Preprocessing (clean up and binarise the image), layout analysis (find blocks, lines and words and their reading order), recognition (a neural network reads each line), language modelling (dictionaries improve ambiguous readings), and output with per-word confidence.

**Q:** What does `--psm` control, and why does it matter for slides?

**A:** The page segmentation mode — what layout Tesseract assumes (full page, single column, single block, sparse text…). Slides vary from neat paragraphs to text scattered over images, and the wrong assumption can make Tesseract miss or jumble text.

**Q:** Why is TSV output more useful to the bot than plain text?

**A:** It includes per-word confidence and position. The bot can compute how trustworthy a slide's text is, detect watermark-like text by position, rebuild lines, and decide when to retry or fall back to a vision model.

**Q:** Why not add every language pack to `-l` "just in case"?

**A:** Each extra language slows recognition and gives the engine more alternatives to confuse, which can reduce accuracy. Use only the scripts your content actually contains.

## Go deeper

- [Tesseract documentation](https://tesseract-ocr.github.io/tessdoc/) — usage, page segmentation modes and quality tips.
- [Tesseract on GitHub](https://github.com/tesseract-ocr/tesseract) — the project, releases and language data repos.
