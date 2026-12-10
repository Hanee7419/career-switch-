"""Build the course site: Markdown lessons -> HTML pages, Python lab scripts -> Colab notebooks.

Run from the site folder:  python3 _src/build.py
"""
import html
import json
import os
import re
import sys

import markdown

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.dirname(HERE)
REPO = "Hanee7419/career-switch-"
BRANCH = "llm-from-scratch"
COLAB = f"https://colab.research.google.com/github/{REPO}/blob/{BRANCH}/notebooks/"
RAW = f"https://raw.githubusercontent.com/{REPO}/{BRANCH}/"

MODULES = [
    dict(n=0, slug="m00-start", title="Start here", minutes=25,
         short="What an LLM really is, the plan, and your setup",
         build="A Colab notebook running on a free GPU"),
    dict(n=1, slug="m01-tensors", title="Tensors", minutes=45, lab="lab01-tensors",
         short="The one data structure every model is made of",
         build="Fluency with shapes, indexing, broadcasting and matrix multiply"),
    dict(n=2, slug="m02-tokens", title="Text to numbers", minutes=50, lab="lab02-tokens",
         short="Tokenizers, vocabularies, and batches of training examples",
         build="A character tokenizer and a batch loader for Shakespeare"),
    dict(n=3, slug="m03-counting", title="A model made of counting", minutes=45, lab="lab03-bigram-counts",
         short="Probabilities, sampling, and how to score a model",
         build="A bigram model and its loss"),
    dict(n=4, slug="m04-gradients", title="How models learn", minutes=75, lab="lab04-micrograd",
         short="Derivatives, the chain rule, and backpropagation from scratch",
         build="A tiny autograd engine that trains a neuron"),
    dict(n=5, slug="m05-neural-bigram", title="Your first neural language model", minutes=50, lab="lab05-neural-bigram",
         short="Embeddings, softmax, cross-entropy and the training loop",
         build="A neural bigram model trained with PyTorch"),
    dict(n=6, slug="m06-attention", title="Attention", minutes=75, lab="lab06-attention",
         short="How each token gathers information from the tokens before it",
         build="One head of causal self-attention"),
    dict(n=7, slug="m07-transformer-block", title="The Transformer block", minutes=60, lab="lab07-block",
         short="Multi-head attention, feed-forward, residuals and LayerNorm",
         build="A complete Transformer block"),
    dict(n=8, slug="m08-train-gpt", title="Assemble and train your GPT", minutes=75, lab="lab08-train-gpt",
         short="Stack the blocks, train on a GPU, read the loss curves",
         build="A trained 0.8M-parameter GPT that writes Shakespeare-ish text"),
    dict(n=9, slug="m09-sampling", title="Make it talk", minutes=40, lab="lab09-sampling",
         short="Temperature, top-k, top-p and the KV cache",
         build="Your own sampling controls"),
    dict(n=10, slug="m10-ship-it", title="Ship it on Vercel", minutes=90, lab="lab10-export",
         short="Export the weights, rewrite the forward pass in JavaScript, deploy",
         build="Your GPT live on the web"),
    dict(n=11, slug="m11-to-chatgpt", title="From mini-GPT to ChatGPT", minutes=40,
         short="What changes at scale, and what to learn next",
         build="A map from your model to the frontier"),
]
LAB_TITLES = {
    "lab01-tensors": "Lab 1: Tensor drills",
    "lab02-tokens": "Lab 2: Tokenizer and batches",
    "lab03-bigram-counts": "Lab 3: The counting model",
    "lab04-micrograd": "Lab 4: Backprop from scratch",
    "lab05-neural-bigram": "Lab 5: Neural bigram in PyTorch",
    "lab06-attention": "Lab 6: A head of self-attention",
    "lab07-block": "Lab 7: The Transformer block",
    "lab08-train-gpt": "Lab 8: Train your GPT",
    "lab09-sampling": "Lab 9: Sampling",
    "lab10-export": "Lab 10: Export your weights",
}


# ----------------------------------------------------------------------------------------
# Markdown with a few custom blocks
# ----------------------------------------------------------------------------------------
OPEN_RE = re.compile(r"^:::(\w+)(?:\[(.*?)\])?\s*(.*?)\s*$")
_placeholders = {}


def ph(html_str):
    key = f"PHX{len(_placeholders):05d}X"
    _placeholders[key] = html_str
    return key


def protect_math(src):
    """Swap $$..$$ and $..$ for placeholders (outside fenced code) so Markdown can't mangle them."""
    parts = re.split(r"(^```.*?^```[ \t]*$)", src, flags=re.S | re.M)
    out = []
    for i, part in enumerate(parts):
        if i % 2 == 1:
            out.append(part)
            continue
        part = re.sub(r"\$\$(.+?)\$\$", lambda m: ph("$$" + html.escape(m.group(1), quote=False) + "$$"), part, flags=re.S)
        part = re.sub(r"(?<![\\$\w])\$([^\s$](?:[^$\n]*?[^\s$])?)\$(?![\w$])",
                      lambda m: ph("\\(" + html.escape(m.group(1), quote=False) + "\\)"), part)
        out.append(part)
    return "".join(out)


def md_to_html(src):
    src = protect_math(src)
    src = parse_blocks(src)
    out = markdown.markdown(src, extensions=["fenced_code", "tables", "sane_lists", "smarty", "attr_list", "toc"],
                            extension_configs={"toc": {"permalink": False}}, output_format="html5")
    # restore placeholders (they may be wrapped in <p>)
    for _ in range(4):
        changed = False
        for key in list(_placeholders):
            if key in out:
                out = out.replace(f"<p>{key}</p>", _placeholders[key]).replace(key, _placeholders[key])
                changed = True
        if not changed:
            break
    # ```output blocks
    out = re.sub(r'<pre><code class="language-output">(.*?)</code></pre>',
                 r'<div class="code-out"><pre><code>\1</code></pre></div>', out, flags=re.S)
    return out


def parse_blocks(src):
    lines = src.split("\n")
    out = []
    i = 0
    in_fence = False
    while i < len(lines):
        line = lines[i]
        if line.startswith("```"):
            in_fence = not in_fence
            out.append(line)
            i += 1
            continue
        m = OPEN_RE.match(line) if not in_fence else None
        if m and m.group(1) and line.strip() != ":::":
            kind, title, args = m.group(1), m.group(2), m.group(3)
            depth, j, body = 1, i + 1, []
            fence = False
            while j < len(lines):
                l2 = lines[j]
                if l2.startswith("```"):
                    fence = not fence
                if not fence:
                    if l2.strip() == ":::":
                        depth -= 1
                        if depth == 0:
                            break
                    elif OPEN_RE.match(l2) and l2.strip() != ":::":
                        depth += 1
                body.append(l2)
                j += 1
            if depth != 0:
                raise SystemExit(f"Unclosed block :::{kind} near: {line}")
            out.append("")
            out.append(ph(render_block(kind, title, args, "\n".join(body))))
            out.append("")
            i = j + 1
            continue
        out.append(line)
        i += 1
    return "\n".join(out)


def render_block(kind, title, args, body):
    if kind == "note":
        classes = " ".join(["note"] + args.split())
        t = f'<span class="note-title">{inline(title)}</span>' if title else ""
        return f'<aside class="{classes}">{t}{md_to_html(body)}</aside>'
    if kind == "callout":
        t = f'<span class="callout-title">{inline(title)}</span>' if title else ""
        return f'<div class="callout {args}">{t}{md_to_html(body)}</div>'
    if kind == "goals":
        return f'<div class="goals"><h2 id="goals">By the end of this module you can</h2>{md_to_html(body)}</div>'
    if kind == "recap":
        return f'<section class="recap"><h2 id="recap">Recap</h2>{md_to_html(body)}</section>'
    if kind == "widget":
        name, _, cfg = args.partition(" ")
        cfg_attr = f" data-opts='{html.escape(cfg)}'" if cfg else ""
        fallback = md_to_html(body) if body.strip() else '<p class="loading">Loading the interactive demo…</p>'
        return f'<div class="widget" data-widget="{name}"{cfg_attr}>{fallback}</div>'
    if kind == "exercise":
        inner, hint, sol = split_sub(body)
        parts = [f'<div class="exercise"><div class="exercise-head"><span class="tag">Try it</span><h3>{inline(title or "Exercise")}</h3></div>',
                 f'<div class="exercise-body">{md_to_html(inner)}</div>']
        if hint:
            parts.append(f'<details><summary>Show a hint</summary><div>{md_to_html(hint)}</div></details>')
        if sol:
            parts.append(f'<details><summary>Show the solution</summary><div>{md_to_html(sol)}</div></details>')
        parts.append("</div>")
        return "".join(parts)
    if kind == "lab":
        nb, _, mins = args.partition(" ")
        url = COLAB + nb + ".ipynb"
        dl = f"../notebooks/{nb}.ipynb"
        mins_txt = f" About {mins.strip()} minutes." if mins.strip() else ""
        return (f'<section class="lab" id="lab"><h3>{inline(title or LAB_TITLES.get(nb, "Lab"))}</h3>'
                f'{md_to_html(body)}<p>Opens in Google Colab, free.{mins_txt}</p>'
                f'<div class="btns"><a class="btn" href="{url}" target="_blank" rel="noopener">Open in Colab</a>'
                f'<a class="btn ghost" href="{dl}" download>Download notebook</a></div></section>')
    if kind == "quiz":
        return render_quiz(body, title)
    if kind in ("hint", "solution"):
        return md_to_html(body)
    raise SystemExit(f"Unknown block :::{kind}")


def split_sub(body):
    """Pull :::hint and :::solution sub-blocks out of an exercise body."""
    lines = body.split("\n")
    main, hint, sol = [], [], []
    cur = main
    depth = 0
    fence = False
    for l in lines:
        if l.startswith("```"):
            fence = not fence
        if not fence and depth == 0 and l.strip() in (":::hint", ":::solution"):
            cur = hint if l.strip() == ":::hint" else sol
            depth = 1
            continue
        if not fence and depth == 1 and l.strip() == ":::":
            cur = main
            depth = 0
            continue
        cur.append(l)
    return "\n".join(main), "\n".join(hint), "\n".join(sol)


QUIZ_COUNT = [0]


def render_quiz(body, title):
    QUIZ_COUNT[0] += 1
    qs, cur = [], None
    for l in body.split("\n"):
        if l.startswith("? "):
            cur = {"q": l[2:], "opts": [], "why": []}
            qs.append(cur)
        elif cur is not None and (l.startswith("- ") or l.startswith("+ ")):
            cur["opts"].append((l[0] == "+", l[2:]))
        elif cur is not None and l.startswith(">"):
            cur["why"].append(l[1:].lstrip())
        elif cur is not None and l.strip() and not cur["opts"]:
            cur["q"] += "\n" + l
    out = [f'<section class="quiz" data-quiz="{CURRENT_SLUG[0]}"><h2 id="quiz">{inline(title or "Check your understanding")}</h2><p class="quiz-score"></p>']
    for q in qs:
        if sum(1 for ok, _ in q["opts"] if ok) != 1:
            raise SystemExit(f"Quiz question needs exactly one + option: {q['q']}")
        opts = "".join(f'<li><button type="button" data-correct="{1 if ok else 0}">{inline(t)}</button></li>' for ok, t in q["opts"])
        why = md_to_html("\n".join(q["why"]))
        out.append(f'<div class="q"><div class="q-text">{md_to_html(q["q"])}</div><ul class="q-opts">{opts}</ul>'
                   f'<div class="q-why" aria-live="polite"><p class="verdict"></p>{why}</div></div>')
    out.append("</section>")
    return "".join(out)


def inline(text):
    h = md_to_html(text or "").strip()
    if h.startswith("<p>") and h.endswith("</p>") and h.count("<p>") == 1:
        h = h[3:-4]
    return h


CURRENT_SLUG = [""]


# ----------------------------------------------------------------------------------------
# Page template
# ----------------------------------------------------------------------------------------
def course_json(root):
    return json.dumps({"root": root, "modules": [{k: m[k] for k in ("n", "slug", "title")} for m in MODULES]})


def written(m):
    return os.path.exists(os.path.join(HERE, "lessons", m["slug"] + ".md"))


def sidenav(root, current=None):
    items = []
    for m in MODULES:
        cur = ' aria-current="page"' if m["slug"] == current else ""
        if written(m):
            items.append(f'<li data-mod="{m["slug"]}"><a href="{root}lessons/{m["slug"]}.html"{cur}>'
                         f'<span class="num">{m["n"]:02d}</span><span>{html.escape(m["title"])}</span><span class="tick" aria-hidden="true"></span></a></li>')
        else:
            items.append(f'<li><a aria-disabled="true" style="opacity:.55;pointer-events:none"><span class="num">{m["n"]:02d}</span>'
                         f'<span>{html.escape(m["title"])} <small>(coming soon)</small></span><span></span></a></li>')
    extra = f'<a href="{root}playground.html">Playground</a>'
    if os.path.exists(os.path.join(HERE, "pages", "kit.html")):
        extra += f'<a href="{root}kit/index.html">Deploy kit</a>'
    if os.path.exists(os.path.join(HERE, "pages", "glossary.html")):
        extra += f'<a href="{root}glossary.html">Glossary</a>'
    return (f'<nav class="sidenav" id="sidenav" aria-label="Modules"><h2 id="done-count">Modules</h2>'
            f'<ol class="modlist">{"".join(items)}</ol><div class="extra">{extra}</div></nav>')


def page(title, body, root, desc, current=None, with_nav=True, extra_head="", body_class="", scripts=""):
    nav = sidenav(root, current) if with_nav else ""
    main = f'<div class="shell">{nav}<main id="main">{body}</main></div>' if with_nav else f'<main id="main">{body}</main>'
    menu = ('<button class="icon-btn menu-btn" id="menu-btn" aria-controls="sidenav" aria-expanded="false">Modules</button>'
            if with_nav else "")
    cur_pg = ' aria-current="page"' if title.startswith("Playground") else ""
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">
<script>try{{var s=JSON.parse(localStorage.getItem("build-your-own-gpt:v1")||"{{}}");if(s.theme)document.documentElement.setAttribute("data-theme",s.theme)}}catch(e){{}}</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Literata:ital,opsz,wght@0,7..72,400..800;1,7..72,400..600&display=swap">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css">
<link rel="stylesheet" href="{root}assets/style.css">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%231c2333'/%3E%3Crect x='17' y='8' width='10' height='16' rx='2' fill='%23ffe066'/%3E%3Ctext x='5' y='22' font-family='monospace' font-size='14' fill='%23fff'%3EG%3C/text%3E%3C/svg%3E">
{extra_head}
<script>window.COURSE={course_json(root)};</script>
</head>
<body class="{body_class}">
<a class="skip" href="#main">Skip to content</a>
<header class="topbar">
  {menu}
  <a class="brand" href="{root}index.html"><span class="brand-mark" aria-hidden="true"><span>GP</span><span>T</span></span><span class="brand-text">Build your own GPT</span></a>
  <nav aria-label="Site">
    <a class="hide-s" href="{root}index.html#path">Course</a>
    <a href="{root}playground.html"{cur_pg}>Playground</a>
    <button class="icon-btn" id="theme-btn" type="button">Dark mode</button>
  </nav>
  <span class="progress-line" aria-hidden="true"></span>
</header>
{main}
<script src="{root}assets/app.js" defer></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.10.0/highlight.min.js" defer></script>
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.js" defer></script>
<script src="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/contrib/auto-render.min.js" defer></script>
{scripts}
</body>
</html>
"""


def build_lessons():
    os.makedirs(os.path.join(SITE, "lessons"), exist_ok=True)
    for idx, m in enumerate(MODULES):
        path = os.path.join(HERE, "lessons", m["slug"] + ".md")
        if not os.path.exists(path):
            print("  (skipping, not written yet)", m["slug"])
            continue
        CURRENT_SLUG[0] = m["slug"]
        src = open(path, encoding="utf-8").read()
        lead = ""
        mlead = re.match(r"^lead:\s*(.+?)\n\n", src, flags=re.S)
        if mlead:
            lead = mlead.group(1).strip()
            src = src[mlead.end():]
        body_html = md_to_html(src)
        prev_m = MODULES[idx - 1] if idx > 0 else None
        next_m = MODULES[idx + 1] if idx + 1 < len(MODULES) else None
        lab_line = f'<span>Lab included</span>' if m.get("lab") else ""
        head = (f'<header class="lesson-head"><div class="lesson-meta"><span>Module {m["n"]} of {len(MODULES)-1}</span>'
                f'<span>About {m["minutes"]} minutes</span>{lab_line}</div>'
                f'<h1>{html.escape(m["title"])}</h1><p class="lead">{inline(lead)}</p></header>')
        pager = '<nav class="pager" aria-label="Previous and next module">'
        if prev_m:
            pager += f'<a class="prev" href="{prev_m["slug"]}.html"><small>Previous</small>{prev_m["n"]}. {html.escape(prev_m["title"])}</a>'
        if next_m and written(next_m):
            pager += f'<a class="next" href="{next_m["slug"]}.html"><small>Next</small>{next_m["n"]}. {html.escape(next_m["title"])}</a>'
        pager += "</nav>"
        finish = (f'<div class="finish"><p id="done-label">When the lab runs and the quiz makes sense, mark it done.</p>'
                  f'<button class="btn" id="done-btn" type="button" data-slug="{m["slug"]}">Mark module as done</button></div>')
        article = f'<article class="lesson">{head}{body_html}{finish}{pager}</article>'
        needs_widgets = 'data-widget="' in body_html
        scripts = '<script type="module" src="../assets/widgets.js"></script>' if needs_widgets else ""
        out = page(f'{m["n"]}. {m["title"]}: Build your own GPT', article, "../", m["short"], current=m["slug"], scripts=scripts)
        open(os.path.join(SITE, "lessons", m["slug"] + ".html"), "w", encoding="utf-8").write(out)
        print("  built", m["slug"])


def build_pages():
    for name in ("index", "playground", "glossary", "kit"):
        p = os.path.join(HERE, "pages", name + ".html")
        if not os.path.exists(p):
            continue
        src = open(p, encoding="utf-8").read()
        meta = json.loads(src.split("\n", 1)[0].strip()[4:-3])  # first line: <!--{json}-->
        body = src.split("\n", 1)[1]
        if name == "index":
            rows = []
            for m in MODULES:
                if written(m):
                    rows.append(f'<li data-mod="{m["slug"]}"><a href="lessons/{m["slug"]}.html"><span class="n">{m["n"]:02d}</span>'
                                f'<span class="t">{html.escape(m["title"])}</span><span class="b">{html.escape(m["build"])}</span>'
                                f'<span class="m">{m["minutes"]} min</span><span class="s" aria-hidden="true"></span></a></li>')
                else:
                    rows.append(f'<li><a aria-disabled="true" style="opacity:.55;pointer-events:none"><span class="n">{m["n"]:02d}</span>'
                                f'<span class="t">{html.escape(m["title"])}</span><span class="b">{html.escape(m["build"])} (coming soon)</span>'
                                f'<span class="m">{m["minutes"]} min</span><span></span></a></li>')
            body = body.replace("{{PATH}}", "".join(rows))
            body = body.replace("{{TOTAL_HOURS}}", str(round(sum(m["minutes"] for m in MODULES) / 60)))
        if name == "playground":
            lp = os.path.join(SITE, "models", "shakespeare", "training-log.json")
            if os.path.exists(lp):
                lg = json.load(open(lp))
                last = lg["evals"][-1]
                best = min(e["val"] for e in lg["evals"])
                body = body.replace("{{TRAIN_STEPS}}", f'{last["step"]:,}').replace("{{TRAIN_MIN}}", str(round(last["elapsed_s"] / 60)))
                body = body.replace("{{VAL_LOSS}}", f"{best:.2f}")
        if name == "glossary":
            body = md_to_html(body)
            body = f'<article class="lesson"><header class="lesson-head"><h1>Glossary</h1><p class="lead">Every term the course uses, in plain words. Each links to where it is taught.</p></header>{body}</article>'
        root = meta.get("root", "")
        out = page(meta["title"], body, root, meta["desc"], with_nav=meta.get("nav", False),
                   body_class=meta.get("body_class", ""), scripts=meta.get("scripts", ""))
        dest = os.path.join(SITE, meta.get("out", name + ".html"))
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        open(dest, "w", encoding="utf-8").write(out)
        print("  built", name)


# ----------------------------------------------------------------------------------------
# Notebooks: "# %%" percent-format scripts -> .ipynb
# ----------------------------------------------------------------------------------------
def build_notebooks():
    os.makedirs(os.path.join(SITE, "notebooks"), exist_ok=True)
    labdir = os.path.join(HERE, "labs")
    for fn in sorted(os.listdir(labdir)):
        if not fn.endswith(".py"):
            continue
        src = open(os.path.join(labdir, fn), encoding="utf-8").read()
        cells = []
        chunks = re.split(r"^# %%(.*)$", src, flags=re.M)
        # chunks: [preamble, header1, body1, header2, body2, ...]
        for k in range(1, len(chunks), 2):
            header, body = chunks[k].strip(), chunks[k + 1].strip("\n")
            if header.startswith("[markdown]"):
                text = "\n".join(l[2:] if l.startswith("# ") else ("" if l.strip() == "#" else l) for l in body.split("\n"))
                cells.append({"cell_type": "markdown", "metadata": {}, "source": text.strip("\n")})
            else:
                meta = {}
                if header.startswith("[hidden]") or header.startswith("[solution]"):
                    meta = {"cellView": "form", "jupyter": {"source_hidden": True}}
                cells.append({"cell_type": "code", "metadata": meta, "source": body.rstrip(), "outputs": [], "execution_count": None})
        nb = {
            "nbformat": 4, "nbformat_minor": 0,
            "metadata": {"colab": {"provenance": [], "name": fn[:-3] + ".ipynb"},
                         "kernelspec": {"name": "python3", "display_name": "Python 3"},
                         "language_info": {"name": "python"}, "accelerator": "GPU" if "train-gpt" in fn else "None"},
            "cells": [],
        }
        if "train-gpt" in fn:
            nb["metadata"]["colab"]["gpuType"] = "T4"
        for c in cells:
            c["source"] = [l + "\n" for l in c["source"].split("\n")]
            c["source"][-1] = c["source"][-1].rstrip("\n")
            nb["cells"].append(c)
        out = os.path.join(SITE, "notebooks", fn[:-3] + ".ipynb")
        json.dump(nb, open(out, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
        print("  notebook", fn[:-3])


def build_kit_zip():
    import zipfile
    src = os.path.join(SITE, "kit", "starter")
    if not os.path.isdir(src):
        return
    dest = os.path.join(SITE, "kit", "starter.zip")
    with zipfile.ZipFile(dest, "w", zipfile.ZIP_DEFLATED) as z:
        for dirpath, _, files in os.walk(src):
            for f in sorted(files):
                full = os.path.join(dirpath, f)
                z.write(full, os.path.join("my-gpt", os.path.relpath(full, src)))
    print("  kit zip", os.path.getsize(dest) // 1024, "KB")


if __name__ == "__main__":
    what = sys.argv[1:] or ["lessons", "pages", "notebooks"]
    if "lessons" in what:
        build_lessons()
    if "pages" in what:
        build_pages()
    if "notebooks" in what:
        build_notebooks()
    if "kit" in what or not sys.argv[1:]:
        build_kit_zip()
