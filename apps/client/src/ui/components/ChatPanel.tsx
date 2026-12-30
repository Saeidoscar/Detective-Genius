import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChoiceDrawer } from './ChoiceDrawer'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import { activeHostTransport, sendHostIntent } from '../../state/activeHost'
import { equippedAsset, equippedItem, reactionGlyphs, readInventory } from '../../state/cosmetics'
import { readProfile } from '../../state/profile'
import { useSession } from '../../state/session'
import type { HostChatEvent } from '../../transport/hostApi'

/**
 * Two rooms, two objects.
 *
 * The public room is a wire: quick lines everyone at the table reads. The private
 * channel is a **letter** — reported from play as "the secret whisper should be a
 * personal letter, with the look and animation of an Iranian missive". It is
 * folded paper with a wax seal, it unfolds when it arrives, and its seal changes
 * colour when the letter is yours.
 *
 * Delivery is unchanged and still the host's decision: a private line is only
 * ever queued for its recipient, so this panel can only render what it was given.
 * The sender's own line is echoed locally because the host does not broadcast
 * back to its author.
 */
export function ChatPanel({ initial = 'public', partner = '' }: {initial?: 'public' | 'private'; partner?:string} = {}) {
  const { t } = useTranslation()
  const language = useLanguage()
  const uid=useId()
  const host = useSession((state) => state.host)
  const chat = useSession((state) => state.chat)
  const inventory = readInventory()
  const profile = readProfile()
  // The wallpaper is a *local* display preference: one player's choice must not
  // repaint another player's table, so it never leaves this device.
  const wallpaper = equippedAsset('chat-wallpaper', inventory)
  const signatureEnabled = profile.signature.enabled && profile.signature.text.trim() !== ''
  const signatureStyle = equippedAsset('signature-style', inventory)
  const [tab, setTab] = useState<'public' | 'private'>(initial)
  const [recipient, setRecipient] = useState(partner)
  const [text, setText] = useState('')

  if (!host) return null
  const you = host.playerId
  const others = host.players.filter((player) => player.id !== you)

  const visible = chat.filter((message): message is HostChatEvent => {
    const involveMe =
      message.senderId === you ||
      message.recipientId === null ||
      message.recipientId === you
    if (!involveMe) return false
    return tab === 'public' ? message.recipientId === null : message.recipientId !== null &&
      (recipient === '' || message.senderId === recipient || message.recipientId === recipient)
  })

  const send = (): void => {
    const body = text.trim()
    if (body === '') return
    const to = tab === 'private' ? recipient : undefined
    if (tab === 'private' && (to === undefined || to === '')) return

    void sendHostIntent(to === undefined ? { type: 'chat', text: body } : { type: 'chat', text: body, to })
    // Only transports without their own sender echo need an optimistic line.
    if (!activeHostTransport()?.serverEcho) useSession.getState().pushChat({
      type: 'chat',
      id: `local-${Date.now()}`,
      senderId: you,
      senderNickname: host.players.find((player) => player.id === you)?.nickname ?? '',
      recipientId: to ?? null,
      text: body,
      timestamp: Date.now(),
    })
    setText('')
  }

  return (
    <section className="dg-panel" aria-labelledby={uid+'-chat-heading'}>
      <h3 className="dg-heading" id={uid+'-chat-heading'}>
        {t('chat_title')}
      </h3>

      <div className="dg-row" role="tablist" aria-label={t('chat_title')}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'public'}
          className={tab === 'public' ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
          onClick={() => {setTab('public'); setText('')}}
        >
          {t('chat_public_tab')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'private'}
          className={tab === 'private' ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
          onClick={() => {setTab('private'); setText('')}}
        >
          {t('chat_private_tab')}
        </button>
      </div>

      {tab === 'private' ? (
        <div className="dg-field-label">
          <span id={uid+'-chat-recipient-label'}>{t('chat_partner_label')}</span>
          {/* A drawer, not the phone's own picker: the moment a table picks who to
              whisper to should look like the game, not like a settings screen. */}
          <ChoiceDrawer
            label={t('chat_partner_label')}
            labelledBy={uid+'-chat-recipient-label'}
            value={recipient}
            placeholder={t('chat_no_recipient')}
            options={others.map((player) => ({
              value: player.id,
              label: player.nickname,
            }))}
            onChange={id=>{setRecipient(id);setText('')}}
          />
        </div>
      ) : null}

      {tab === 'private' ? (
        <p className="dg-room-label">{t('letters_room_heading')}</p>
      ) : null}

      <div className="dg-chat-surface" data-wallpaper={wallpaper}>
      {tab === 'private' ? (
        <ul className="dg-letters" data-testid="chat-messages">
          {visible.length === 0 ? (
            <li className="dg-muted">{t('letters_empty')}</li>
          ) : (
            visible.map((message) => {
              const mine = message.senderId === you
              return (
                <li
                  key={message.id}
                  className={mine ? 'dg-missive dg-missive--mine' : 'dg-missive'}
                >
                  <span className="dg-missive__who">
                    {mine ? <>{t('letters_from_you')} · {language==='fa'?'به':'To'} <bdi>{host.players.find(p=>p.id===message.recipientId)?.nickname ?? message.recipientId}</bdi></> : t('letters_from', { name: message.senderNickname })}
                  </span>
                  <p className="dg-missive__text" dir="auto" data-signature={message.hand}>{message.text}</p>
                  {mine && signatureEnabled ? (
                    <p className="dg-missive__signature" data-signature={signatureStyle}>
                      {profile.signature.text}
                    </p>
                  ) : null}
                </li>
              )
            })
          )}
        </ul>
      ) : (
        <ul className="dg-chat" data-testid="chat-messages">
          {visible.length === 0 ? (
            <li className="dg-muted">{t('v2_chat_empty')}</li>
          ) : (
            visible.map((message) => (
              <li
                key={message.id}
                className={
                  message.senderId === you ? 'dg-chat__bubble dg-chat__bubble--mine' : 'dg-chat__bubble'
                }
              >
                <span className="dg-chat__who">{message.senderNickname}</span>
                {message.text}
              </li>
            ))
          )}
        </ul>
      )}
      </div>

      {/* The reaction tray writes into the composer: chat is text on the wire,
          and a glyph appended to a line is a real message rather than a fake
          reaction packet the host would have to learn. */}
      <ul className="dg-reactions" aria-label={t('chat_reactions_label')}>
        {reactionGlyphs(inventory).map((glyph) => (
          <li key={glyph}>
            <button
              type="button"
              className="dg-reaction"
              aria-label={t('chat_reaction_insert', { glyph })}
              onClick={() => setText((value) => `${value}${glyph}`)}
            >
              <span aria-hidden="true">{glyph}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="dg-muted">{t('chat_set_note', { name: t(equippedItem('emoji-set', inventory)?.nameKey ?? '') })}</p>

      <div className="dg-row">
        <label className="dg-visually-hidden" htmlFor={uid+'-chat-input'}>
          {t('v2_chat_placeholder')}
        </label>
        <input
          id={uid+'-chat-input'} maxLength={200}
          className="dg-input"
          value={text}
          placeholder={t('v2_chat_placeholder')}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') send()
          }}
        />
        <button type="button" className="dg-btn dg-btn--gold" onClick={send}>
          {t('v2_chat_send')}
        </button>
      </div>
      <p className="dg-muted" aria-live="polite">
        {formatNumber(visible.length, language)}
      </p>
    </section>
  )
}
