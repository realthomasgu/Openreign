import type { ReactNode } from 'react'
import { mapModes } from '../render/modes.ts'
import { Page } from './Page.tsx'

const repo = 'https://github.com/realthomasgu/Openreign'

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-ink/40 py-4">
      <h2 className="mb-2 font-serif text-lg">{title}</h2>
      <div className="space-y-2 leading-relaxed">{children}</div>
    </section>
  )
}

const keys: [string, string][] = [
  ['Space', 'Pause or resume'],
  ['+ and -', 'Faster or slower'],
  [`1 to ${mapModes.length}`, mapModes.map((m) => m.label).join(', ')],
  ['H', 'Open or close the history'],
  ['Left and right', 'Step through the history records'],
  ['Esc', 'Leave the history, settings or this page'],
]

export function About({ onClose }: { onClose: () => void }) {
  return (
    <Page title="About" onClose={onClose}>
      <Part title="How it works">
        <p>
          You generate a world from a seed: continents, rivers, a few hundred provinces and up to sixteen realms. A rules
          engine runs that world one season at a time. It settles harvests, trade, research, battles, sieges, revolts and
          successions. Give it the same seed and the same decisions and you get the same history on any machine.
        </p>
        <p>
          Rulers sit above the engine. Each realm has a council that meets every five or ten years. The council reads a
          briefing on its treasury, armies, neighbours and old grudges, then answers with a budget, a stance toward each
          neighbour, up to five orders and a message for the other courts. The engine checks each order against the rules
          and drops any it can't carry out.
        </p>
        <p>
          A council can run on a model inside your browser, on Chrome's built-in model, on OpenRouter, or on any server
          that speaks the OpenAI chat format, Ollama and LM Studio included. A realm without a model gets a regent, a
          rule-based ruler with a temperament of its own.
        </p>
      </Part>
      <Part title="Replays">
        <p>
          A replay file holds the seed and each council's decisions. Openreign re-runs the engine from it and rebuilds the
          whole history without a single model call. A thousand years take about a second to rebuild.
        </p>
      </Part>
      <Part title="Privacy">
        <p>
          Openreign runs in your browser. It has no server, no accounts and no analytics. Your saves, keys and settings
          stay in this browser's storage.
        </p>
        <p>
          If you connect a model, your browser sends council briefings straight to that provider, with your key when it
          needs one. The in-browser model sends nothing anywhere.
        </p>
      </Part>
      <Part title="Keys">
        <dl className="grid grid-cols-[8rem_1fr] gap-x-3 gap-y-1 text-xs">
          {keys.map(([key, what]) => (
            <div key={key} className="contents">
              <dt className="tabular-nums">{key}</dt>
              <dd className="text-ink/70">{what}</dd>
            </div>
          ))}
        </dl>
      </Part>
      <Part title="Licence and source">
        <p>
          Openreign is free software under the GNU Affero General Public License 3.0. If you run a changed copy for other
          people, the licence asks you to publish your changes. The code lives at{' '}
          <a href={repo} className="underline" target="_blank" rel="noreferrer">
            github.com/realthomasgu/Openreign
          </a>
          .
        </p>
      </Part>
    </Page>
  )
}
