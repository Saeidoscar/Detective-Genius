import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import { sendHostIntent } from '../../state/lanJoin'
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
export function ChatPanel() {
  const { t } = useTranslation()
  const language = useLanguage()
  const host = useSession((state) => state.host)
  const chat = useSession((state) => state.chat)
  const [tab, setTab] = useState<'public' | 'private'>('public')
  const [recipient, setRecipient] = useState('')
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
    return tab === 'public' ? message.recipientId === null : message.recipientId !== null
  })

  const send = (): void => {
    const body = text.trim()
    if (body === '') return
    const to = tab === 'private' ? recipient : undefined
    if (tab === 'private' && (to === undefined || to === '')) return

    void sendHostIntent(to === undefined ? { type: 'chat', text: body } : { type: 'chat', text: body, to })
    // Echo locally: the host broadcasts to everybody *except* the sender.
    useSession.getState().pushChat({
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
    <section className="dg-panel" aria-labelledby="chat-heading">
      <h3 className="dg-heading" id="chat-heading">
        {t('chat_title')}
      </h3>

      <div className="dg-row" role="tablist" aria-label={t('chat_title')}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'public'}
          className={tab === 'public' ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
          onClick={() => setTab('public')}
        >
          {t('chat_public_tab')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'private'}
          className={tab === 'private' ? 'dg-btn dg-btn--gold' : 'dg-btn dg-btn--ghost'}
          onClick={() => setTab('private')}
        >
          {t('chat_private_tab')}
        </button>
      </div>

      {tab === 'private' ? (
        <label className="dg-field-label" htmlFor="chat-recipient">
          {t('chat_partner_label')}
          <select
            id="chat-recipient"
            className="dg-input"
            value={recipient}
            onChange={(event) => setRecipient(event.target.value)}
          >
            <option value="">—</option>
            {others.map((player) => (
              <option key={player.id} value={player.id}>
                {player.nickname}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      {tab === 'private' ? (
        <p className="dg-room-label">{t('letters_room_heading')}</p>
      ) : null}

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
                    {mine ? t('letters_from_you') : t('letters_from', { name: message.senderNickname })}
                  </span>
                  <p className="dg-missive__text">{message.text}</p>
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

      <div className="dg-row">
        <label className="dg-visually-hidden" htmlFor="chat-input">
          {t('v2_chat_placeholder')}
        </label>
        <input
          id="chat-input"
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
