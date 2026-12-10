# My GPT: starter kit

The final project of **Build your own GPT** (module 10): run your own GPT in the browser and put it on the web with Vercel.

## What's in the folder

| File | What it is |
|---|---|
| `index.html`, `app.js`, `style.css` | The web app: prompt, temperature, streaming output |
| `gpt.js` | The model in plain JavaScript, with **six TODOs** for you |
| `test.html`, `test.js` | Checks for each TODO, then the whole model against PyTorch |
| `model/model.json`, `model/weights.bin` | The course model. Replace them with yours |
| `model/test.json` | PyTorch's logits for three prompts, used by the checks |

## 1. Run it on your computer

Browsers don't let `fetch()` read files opened straight from disk, so serve the folder:

```
cd my-gpt
python3 -m http.server 8000
```

(or `npx serve .` if you have Node). Then open <http://localhost:8000/test.html>.

## 2. Finish gpt.js

Work through TODO 1 to TODO 6 in `gpt.js`. Reload `test.html` after each one: every check names the TODO it tests and says what it expected. When all checks pass, your JavaScript matches PyTorch, and <http://localhost:8000/> writes text.

## 3. Use your own model

Lab 10 downloads three files: `model.json`, `weights.bin` and `test.json`. Put them in `model/`, replacing the course model's, and reload `test.html`. The checks now compare against *your* model's PyTorch numbers.

## 4. Deploy on Vercel

**Option A, GitHub (recommended):**
1. Create a new repository on GitHub, for example `my-gpt`, and push this folder to it.
2. On vercel.com: **Add New → Project**, import the repository, leave **Framework Preset** as **Other**, and press **Deploy**.
3. Every later `git push` redeploys automatically.

**Option B, the Vercel CLI:**
```
npm install -g vercel
vercel          # first time: log in, accept the defaults
vercel --prod   # publish to your production URL
```

Either way you get a URL like `https://my-gpt.vercel.app`. Open it on your phone: the model runs there too.

## 5. Make it yours

- Change the title and the description in `index.html`.
- Name your model: Lab 10 can store a name in `model.json` (`info.name`); the app shows it.
- Stretch goals are listed at the end of module 10.
