---
id: 06-02
title: "Making OCR better: preprocessing, retries and measuring accuracy"
minutes: 45
summary: A preprocessing recipe for Instagram slides (grey, upscale, invert dark backgrounds, binarise, crop), choosing the best of several attempts by confidence, and a tiny "golden slides" test set to measure accuracy instead of guessing.
keywords: ocr preprocessing grayscale upscale invert binarize threshold otsu crop watermark java imageio bufferedimage luminance confidence best of n psm character error rate cer golden dataset evaluation
---

Out of the box, Tesseract reads clean slides well and stylised ones badly. Most of the gap can be closed with **preprocessing** — preparing the image so it looks like what Tesseract was trained on: dark, crisp text on a plain light background, large enough to read.

## The recipe

```flow
Slide -> PNG | convert WebP/HEIC -> Greyscale -> Upscale 2× | if text is small -> Invert? | if background is dark -> Binarise | black & white -> Crop edges | drop handles/badges -> Tesseract
```

Each step fixes a specific problem. Not every slide needs every step — the code decides.

### 1. Greyscale

Colour carries no information about which pixels are letters, but it does add noise. Convert using perceived brightness (luminance):

```java
static BufferedImage greyscale(BufferedImage src) {
    BufferedImage out = new BufferedImage(src.getWidth(), src.getHeight(), BufferedImage.TYPE_BYTE_GRAY);
    Graphics2D g = out.createGraphics();
    g.drawImage(src, 0, 0, null);        // Java converts colour → grey for you
    g.dispose();
    return out;
}
```

### 2. Upscale small text

Tesseract reads best when letters are reasonably tall — roughly 20–40 pixels for normal text. Instagram slides are ~1080 px wide, so small print can be under 20 px. Doubling the size helps:

```java
static BufferedImage scale(BufferedImage src, double f) {
    int w = (int) (src.getWidth() * f), h = (int) (src.getHeight() * f);
    BufferedImage out = new BufferedImage(w, h, BufferedImage.TYPE_BYTE_GRAY);
    Graphics2D g = out.createGraphics();
    g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
    g.drawImage(src, 0, 0, w, h, null);
    g.dispose();
    return out;
}
```

### 3. Invert dark backgrounds

White-on-dark slides are everywhere on Instagram. Detect them by average brightness and invert:

```java
static double meanBrightness(BufferedImage grey) {
    long sum = 0;
    Raster r = grey.getRaster();
    for (int y = 0; y < grey.getHeight(); y++)
        for (int x = 0; x < grey.getWidth(); x++)
            sum += r.getSample(x, y, 0);                       // 0 = black … 255 = white
    return sum / (double) (grey.getWidth() * grey.getHeight());
}

static BufferedImage invert(BufferedImage grey) {
    BufferedImage out = new BufferedImage(grey.getWidth(), grey.getHeight(), BufferedImage.TYPE_BYTE_GRAY);
    WritableRaster in = grey.getRaster(), o = out.getRaster();
    for (int y = 0; y < grey.getHeight(); y++)
        for (int x = 0; x < grey.getWidth(); x++)
            o.setSample(x, y, 0, 255 - in.getSample(x, y, 0));
    return out;
}
// if (meanBrightness(img) < 110) img = invert(img);
```

The threshold (110 here) is a starting guess — tune it on your own slides.

### 4. Binarise

Turn every pixel pure black or white with a threshold. A fixed threshold (e.g. 128) is the simplest; **Otsu's method** picks one automatically by finding the brightness that best separates the image's two main groups of pixels (text vs background). Tesseract binarises internally too, so try with and without this step — on gradient backgrounds your own threshold can help; on clean slides it can hurt.

### 5. Crop the edges

Creators put their handle, a logo, a page counter ("3/10") or a "swipe →" arrow near the edges. You can crop a few percent off each edge, or better, drop words whose TSV position (lesson 06-01) falls in the bottom/top strip *and* that repeat on every slide (lesson 06-06 handles the repeats).

> [!info] Java can't read WebP by default
> `ImageIO.read` handles PNG, JPEG, GIF, BMP and TIFF, but not WebP or HEIC. Convert those to PNG with ffmpeg first (lesson 05-05) — it's one command and avoids extra Java image libraries.

Save the prepared image as PNG (lossless) and run Tesseract on that.

## Best of several attempts

Since no single setting wins everywhere, try a few combinations and keep the best by **mean word confidence**:

```java
OcrResult best = null;
for (int psm : List.of(3, 4, 11)) {
    for (boolean preprocessed : List.of(false, true)) {
        Path input = preprocessed ? prepare(slide) : slide;
        OcrResult r = tesseract.read(input, psm);
        if (r.words() >= 3 && (best == null || r.meanConfidence() > best.meanConfidence())) best = r;
    }
}
```

Six Tesseract runs per slide sounds like a lot, but each takes well under a second on a 1080 px image, and a 10-slide carousel still finishes in seconds. Run slides concurrently with virtual threads (lesson 02-08) if you like.

Then decide what's good enough:

| Mean confidence | Meaning | Action |
|---|---|---|
| ≥ 80 | Clean read | Use it |
| 60–80 | Usable, some errors | Use it; the LLM tolerates small typos |
| < 60, or very few words | Poor | Fall back to a vision model (lesson 06-03), or flag the slide |

## Measure, don't guess: golden slides

"This preprocessing seems better" is a feeling. Make it a number. Build a tiny test set:

1. Pick **10–15 real slides** covering your content: clean, dark-background, code screenshot, text over a photo, Hindi.
2. For each, type the **correct text** by hand into `slide01.txt` — the "golden" answer.
3. Write a test that runs your OCR on each and computes the **character error rate** (CER): the number of character edits (insertions, deletions, substitutions) needed to turn the OCR output into the golden text, divided by the golden text's length.

```java
static int editDistance(String a, String b) {            // Levenshtein distance
    int[] prev = new int[b.length() + 1], cur = new int[b.length() + 1];
    for (int j = 0; j <= b.length(); j++) prev[j] = j;
    for (int i = 1; i <= a.length(); i++) {
        cur[0] = i;
        for (int j = 1; j <= b.length(); j++) {
            int cost = a.charAt(i - 1) == b.charAt(j - 1) ? 0 : 1;
            cur[j] = Math.min(Math.min(cur[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
        }
        int[] t = prev; prev = cur; cur = t;
    }
    return prev[b.length()];
}

static double cer(String ocr, String golden) {
    String a = normalise(ocr), b = normalise(golden);       // lower-case, collapse whitespace
    return b.isEmpty() ? 0 : editDistance(a, b) / (double) b.length();
}
```

A CER of 0.05 means about 5 wrong characters per 100. Now every change to preprocessing gets a before/after number. This is how real ML and OCR systems are improved — and it's a great habit to talk about in interviews.

## Try it

1. Implement `greyscale`, `scale`, `meanBrightness` and `invert`, and run them on a white-on-dark slide. Save each intermediate image and look at them.
2. Run Tesseract on the original and the prepared image; compare text and mean confidence.
3. Implement the best-of-six loop and log which combination won for each of your slides.
4. Build your golden set: 10 slides with hand-typed correct text. Implement `cer` and print a table of CER per slide.
5. Try one improvement (e.g. a different inversion threshold, or adding binarisation) and record the average CER before and after in your lab log.

## Check yourself

**Q:** Why invert white-on-dark slides before OCR?

**A:** Tesseract is trained mostly on dark text on light backgrounds (like printed pages) and reads that best. Inverting makes the slide match what it expects.

**Q:** How does the bot choose between several OCR attempts?

**A:** By mean word confidence from Tesseract's TSV output, ignoring attempts that found almost no words. The most confident reading is kept; if even the best is poor, the slide goes to a fallback.

**Q:** What is character error rate and why compute it?

**A:** The number of character edits needed to turn OCR output into the correct text, divided by the correct text's length. It turns "seems better" into a measurable number, so you can tell whether a change actually improves accuracy.

**Q:** Why convert WebP slides with ffmpeg rather than reading them with ImageIO?

**A:** Java's built-in ImageIO can't decode WebP (or HEIC). Converting to PNG with ffmpeg is simple and lossless, avoiding extra image libraries.

## Go deeper

- [Tesseract: Improving the quality of the output](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html) — official preprocessing advice.
- [Otsu's method (Wikipedia)](https://en.wikipedia.org/wiki/Otsu%27s_method) — automatic thresholding explained.
- [Levenshtein distance (Wikipedia)](https://en.wikipedia.org/wiki/Levenshtein_distance) — the edit distance behind CER.
