# Openreign

Generate a made-up world and watch AI rulers govern it for a thousand years. Realms trade, sign treaties, break them, go to war, split apart and build bombs. You watch on a live map and read the history afterwards.

![A world in year 364](docs/screenshot.jpg)

A rules engine runs the world one season at a time. Each realm has a council that meets every few years and sets its strategy. A council can run on a model in your browser (WebGPU), Chrome's built-in model, OpenRouter, or any OpenAI-compatible server such as Ollama or LM Studio. Realms without a model get a rule-based regent.

The app has no server. Saves, keys and settings stay in your browser. A replay file holds the seed and the council decisions, so anyone can rebuild the same history without a model.

## Run

```
pnpm install
pnpm dev
```

`pnpm test` runs the tests. `pnpm build` writes a static site to `dist/`.

Run a world headless and print a summary:

```
pnpm sim --seed 7 --years 1000 --civs 8
```

Add `--seeds 20` to run a batch, `--era 5` to start in the Modern Age, `--events 2` to print the chronicle.

To rule realms with Ollama, start it with `OLLAMA_ORIGINS=http://localhost:5173 ollama serve` and pick Custom endpoint in the app.

## Licence

AGPL-3.0. See `LICENSE`.
