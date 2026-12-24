import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { equippedAsset, readInventory } from '../../state/cosmetics'
import { readProfile } from '../../state/profile'
import type { HostView } from '../../transport/hostApi'

/**
 * The letter that arrives when a detective is thrown off the case.
 *
 * Reported from play: "after they are eliminated they must see *why*, in a letter
 * that comes onto the screen." Being sent off used to be a red sentence at the top
 * of the board with no explanation — the player had just lost their seat and the
 * game never said which rule caught them.
 *
 * The host already sends `eliminationReason`; this turns it into a document: what
 * happened, in plain words, and the rule underneath so the next case goes
 * differently. It is dismissed per room and per player, because a phone that
 * changes hands must not show the same verdict to the next detective.
 */
const REASONS = [
  'ORDINARY_MISTAKES',
  'ROUND_1_QUALIFICATION_FAILED',
  'ROUND_2_QUALIFICATION_FAILED',
  'SECOND_WRONG_JOKER_IDENTIFICATION',
  'COLLECTIVE_JOKER_IDENTIFICATION_PENALTY',
] as const

const KNOWN: readonly string[] = REASONS

function dismissalKey(host: HostView): string {
  return `dg:v2:verdict:${host.roomPin}:${host.playerId}`
}

function alreadyRead(host: HostView): boolean {
  try {
    return localStorage.getItem(dismissalKey(host)) === '1'
  } catch {
    return false
  }
}

export function EliminationLetter({ host }: { readonly host: HostView }) {
  const { t } = useTranslation()
  const inventory = readInventory()
  const profile = readProfile()
  // Paper and envelope are the player's own stationery: a verdict is the one
  // document they keep, so it is written on the paper they chose. The seal never
  // encodes anything — two players with the same style are not the same role.
  const envelope = equippedAsset('envelope', inventory)
  const paper = equippedAsset('letter-paper', inventory)
  const signatureStyle = equippedAsset('signature-style', inventory)
  const signatureEnabled = profile.signature.enabled && profile.signature.text.trim() !== ''
  const [dismissed, setDismissed] = useState(() => alreadyRead(host))

  if (!host.isEliminated || host.phase === 'FINISHED' || dismissed) return null

  const reason = host.eliminationReason ?? ''
  const known = KNOWN.includes(reason)
  const suffix = known ? reason : 'UNKNOWN'

  const close = (): void => {
    setDismissed(true)
    try {
      localStorage.setItem(dismissalKey(host), '1')
    } catch {
      /* storage may be unavailable; the letter simply comes back next launch */
    }
  }

  return (
    <article
      className="dg-verdict"
      data-testid="elimination-letter"
      data-envelope={envelope}
      data-paper={paper}
      role="region"
      aria-labelledby="verdict-title"
    >
      <p className="dg-verdict__kicker">{t('verdict_kicker')}</p>
      <h3 className="dg-verdict__title" id="verdict-title">
        {t(`verdict_title_${suffix}`)}
      </h3>
      <p className="dg-verdict__body">{t(`verdict_body_${suffix}`)}</p>
      <p className="dg-verdict__rule">{t(`verdict_rule_${suffix}`)}</p>
      <p className="dg-verdict__body">{t('verdict_after')}</p>
      {signatureEnabled ? (
        <p className="dg-verdict__signature" data-signature={signatureStyle}>
          {profile.signature.text}
        </p>
      ) : null}
      <button type="button" className="dg-btn dg-btn--gold" onClick={close}>
        {t('verdict_dismiss')}
      </button>
    </article>
  )
}
