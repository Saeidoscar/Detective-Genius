import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import { equippedAsset, readInventory } from '../../state/cosmetics'
import { useSession } from '../../state/session'
import type { HostView } from '../../transport/hostApi'

/**
 * The Joker's commission.
 *
 * Reported from play: "the Joker doesn't get an official letter on becoming the
 * Joker". Until now the role arrived as a side effect — a database section
 * appearing halfway down the investigation screen — with no document and no
 * moment. Every other detective's role is quiet by design (they are all
 * detectives); the Joker is the one seat whose role has to be *announced*.
 *
 * The host owns the facts (who is addressed, which case, what the Joker's number
 * is); this component owns the words, because only the client knows whether this
 * table reads Persian or English. Not language-neutral by accident: a letter is
 * prose and is translated like prose.
 *
 * It is a document a holder can fold away — a pass-the-phone game changes hands
 * constantly and a letter that reopens every time would be in the way — but it
 * can always be reopened from the same panel.
 */
export function JokerLetter({ host }: { host: HostView }) {
  const { t } = useTranslation()
  const language = useLanguage()
  const inventory = readInventory()
  const envelope = equippedAsset('envelope', inventory)
  const paper = equippedAsset('letter-paper', inventory)
  const readLetters = useSession((state) => state.readLetters)
  const setLetterFolded = useSession((state) => state.setLetterFolded)

  if (!host.isJoker) return null
  const letter = host.jokerLetter ?? {
    recipientId:host.playerId, roomPin:host.roomPin, jokerTarget:host.jokerTarget,
    recipientNickname:host.players.find(p=>p.id===host.playerId)?.nickname ?? '',
  }

  const key = `${letter.roomPin}:${letter.recipientId}`
  const folded = readLetters.includes(key)

  if (folded) {
    return (
      <section className="dg-panel dg-letter dg-letter--folded" aria-label={t('joker_letter_title')}>
        <p className="dg-row">
          <span className="dg-eyebrow">{t('joker_letter_folded')}</span>
          <button type="button" className="dg-btn dg-btn--ghost" onClick={() => setLetterFolded(key, false)}>
            {t('joker_letter_reopen')}
          </button>
        </p>
      </section>
    )
  }

  return (
    <section
      className="dg-panel dg-letter"
      data-envelope={envelope}
      data-paper={paper}
      aria-labelledby="joker-letter-heading"
    >
      <p className="dg-eyebrow">{t('joker_letter_eyebrow')}</p>
      <h2 className="dg-heading dg-letter__title" id="joker-letter-heading">
        {t('joker_letter_title')}
      </h2>
      <p className="dg-letter__address">
        {t('joker_letter_addressed', { name: letter.recipientNickname })}
      </p>
      <p>{t('joker_letter_body')}</p>
      <p>
        {Boolean(letter.jokerTarget) && t('joker_letter_target', { number: formatNumber(letter.jokerTarget, language) })}
      </p>
      <p className="dg-muted">{t('joker_letter_immunity')}</p>
      <p className="dg-muted">{t('joker_letter_wave')}</p>
      <p className="dg-muted">{t('joker_letter_dossier')}</p>
      <p className="dg-letter__seal">{t('joker_letter_seal', { pin: letter.roomPin })}</p>
      <button type="button" className="dg-btn dg-btn--gold" onClick={() => setLetterFolded(key, true)}>
        {t('joker_letter_fold')}
      </button>
    </section>
  )
}
