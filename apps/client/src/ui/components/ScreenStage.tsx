import { Atmosphere } from './Society'
import type { ReactNode } from 'react'

/**
 * The stage a screen enters on.
 *
 * Before this, a screen change was a hard cut: the dossier vanished and the
 * table appeared in the same painted frame, which read as a page reload rather
 * than a move through a case. Two things happen now, both CSS and both cheap:
 *
 *  - the incoming screen rises and fades in, with the direction depending on
 *    where it sits in the game — hub screens settle, table screens come in from
 *    the reading edge like a sheet being slid across the desk;
 *  - a single gold sweep crosses the frame once, which is what makes the change
 *    read as a *sector* change instead of a re-render.
 *
 * The wrapper is `display: contents`, so it cannot disturb the layout of a
 * screen (`main.dg-screen` is a grid in some views). Only its direct child
 * animates. `prefers-reduced-motion` removes the movement and keeps the fade,
 * because the fade carries the meaning ("something changed") and the movement
 * is decoration.
 */

/** The screens that belong to a table in progress, as opposed to the hub. */
const TABLE_SCREENS = new Set([
  'lobby',
  'questions',
  'answering',
  'investigation',
  'table',
  'local',
  'finished',
  'handover',
])

export function stageKind(screen: string): 'table' | 'setup' | 'hub' {
  if (screen === 'onboarding' || screen === 'setup') return 'setup'
  return TABLE_SCREENS.has(screen) ? 'table' : 'hub'
}

export function ScreenStage({ screen, children }: { screen: string; children: ReactNode }) {
  return (
    <div className="dg-stage" data-stage={screen} data-stage-kind={stageKind(screen)}>
      <div key={'scene'+screen} className="society-scene" aria-hidden="true"><Atmosphere /></div>
      {/* A sector change leaves a mark, once, and never blocks a tap. */}
      <span className="dg-stage__sweep" aria-hidden="true" />
      <div className="dg-stage__screen" key={screen}>
        {children}
      </div>
    </div>
  )
}
