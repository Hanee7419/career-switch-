"""Run every lab twice: 'solution' mode (solutions replace the blanks; every check must pass)
and 'student' mode (blanks left as-is; nothing may crash). Usage: python3 _src/test_labs.py [lab-name ...]"""
import os, re, subprocess, sys, tempfile, shutil

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = "/home/claude/work"


def cells(src):
    parts = re.split(r"^# %%(.*)$", src, flags=re.M)
    for k in range(1, len(parts), 2):
        h = parts[k].strip()
        kind = "markdown" if h.startswith("[markdown]") else "exercise" if h.startswith("[exercise]") else \
            "solution" if h.startswith("[solution]") else "hidden" if h.startswith("[hidden]") else "code"
        yield kind, parts[k + 1]


def items(src):
    """Group cells into plain code and exercises: ('code', c) or ('ex', starter, [checks], solution)."""
    out, cur = [], None
    for kind, code in cells(src):
        if kind == "markdown":
            continue
        if kind == "exercise":
            compile(code, "<exercise>", "exec")
            cur = ["ex", code, [], ""]
            out.append(cur)
        elif kind == "solution" and cur is not None:
            cur[3] = code
            cur = None
        elif cur is not None:
            cur[2].append(code)
        else:
            out.append(["code", code])
    return out


def script(src, mode, k=None):
    """mode 'solution': every exercise solved. mode 'student': exercise k left blank, earlier ones solved, stop after its checks."""
    out, n = [], 0
    for it in items(src):
        if it[0] == "code":
            out.append(it[1]); continue
        starter, checks, sol = it[1], it[2], it[3]
        if mode == "student" and n == k:
            out.append(starter); out.extend(checks)
            return "\n".join(out)
        out.append(starter); out.append(sol); out.extend(checks)
        n += 1
    return "\n".join(out)


def count_ex(src):
    return sum(1 for it in items(src) if it[0] == "ex")


SUBS = {"lab08-train-gpt": [("max_iters = 5000", "max_iters = 300")],
        "lab09-sampling": [], "lab10-export": []}


def run(name, mode, extra_env=None, k=None):
    src = open(os.path.join(HERE, "labs", name + ".py"), encoding="utf-8").read()
    for a, b in SUBS.get(name, []):
        src = src.replace(a, b)
    code = script(src, mode, k)
    d = tempfile.mkdtemp()
    shutil.copy(os.path.join(WORK, "input.txt"), d)
    for extra in ("snap", "out"):
        pass
    if os.path.exists(os.path.join(WORK, "lab_assets")):
        for f in os.listdir(os.path.join(WORK, "lab_assets")):
            shutil.copy(os.path.join(WORK, "lab_assets", f), d)
    path = os.path.join(d, "run.py")
    open(path, "w").write("import matplotlib\nmatplotlib.use('Agg')\n" + code if "matplotlib" in code else code)
    env = dict(os.environ, LAB_TEST="1", **(extra_env or {}))
    p = subprocess.run([sys.executable, "run.py"], cwd=d, capture_output=True, text=True, timeout=3000, env=env)
    out = p.stdout + p.stderr
    fails = [l for l in out.splitlines() if l.startswith("❌")]
    passes = [l for l in out.splitlines() if l.startswith("✅")]
    status = "ok"
    if p.returncode != 0:
        status = "CRASH"
    elif mode == "solution" and fails:
        status = "CHECK FAILED"
    tag = mode if k is None else f"{mode} ex{k+1}"
    print(f"[{tag:12s}] {name}: {status}  ({len(passes)} passed, {len(fails)} not yet)")
    if status != "ok" or os.environ.get("VERBOSE"):
        print("\n".join(out.splitlines()[-40:]))
    shutil.rmtree(d, ignore_errors=True)
    return status == "ok"


if __name__ == "__main__":
    names = sys.argv[1:] or sorted(f[:-3] for f in os.listdir(os.path.join(HERE, "labs")) if f.endswith(".py"))
    ok = True
    for n in names:
        ok &= run(n, "solution")
        if os.environ.get("SKIP_STUDENT"):
            continue
        src = open(os.path.join(HERE, "labs", n + ".py"), encoding="utf-8").read()
        for k in range(count_ex(src)):
            ok &= run(n, "student", k=k)
    sys.exit(0 if ok else 1)
