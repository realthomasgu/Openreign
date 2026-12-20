# Contributing

Open an issue before a large change so we can agree on the shape first.

- `src/engine/` stays pure: no DOM, no `Date`, no `Math.random`, no npm packages. The linter enforces it. Same seed and same decisions must give the same world hash on any machine.
- If you change how a replay plays out, bump `engineVersion` in `src/engine/config.ts`.
- Run `pnpm lint`, `pnpm test` and `pnpm build` before you open a pull request.
- Tuning changes need numbers: run `pnpm sim --seeds 20` before and after and paste both summaries.
- Keep the look of a printed atlas: paper, ink, thin rules, flat colour.
