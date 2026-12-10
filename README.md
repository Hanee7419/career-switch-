# Build your own GPT

A hands-on course: understand every line of a small GPT, train it on Shakespeare, and deploy it on Vercel.

- Lessons: `lessons/` (built from `_src/lessons/*.md` by `python3 _src/build.py`)
- Colab labs: `notebooks/` (built from `_src/labs/*.py`)
- Browser inference engine: `assets/gpt.js` (plain JavaScript, no libraries)
- Trained course model: `models/shakespeare/` (`model.json` + `weights.bin`)

Static site, no build step on Vercel. Rebuild locally with `python3 _src/build.py`.
