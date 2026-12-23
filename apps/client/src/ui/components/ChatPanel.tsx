import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n/format'
import { useLanguage } from '../../i18n/useLanguage'
import { sendHostIntent } from '../../state/lanJoin'
import { useSession } from '../../state/session'
import type { HostChatEvent } from '../../transport/hostApi'

/**
 * Public and private chat.
 *
 * The host decides delivery: a private message is only ever sent to its
 * recipient's queue, so this panel can only render what it was given. The
 * sender's own message is echoed locally because the host does not send a
 * broadcast back to its author.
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
        <label className="dg-heading" htmlFor="chat-recipient">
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

      <ul className="dg-list" data-testid="chat-messages">
        {visible.length === 0 ? (
          <li className="dg-muted">{t('v2_chat_empty')}</li>
        ) : (
          visible.map((message) => (
            <li key={message.id} className="dg-row">
              <span className="dg-muted">{message.senderNickname}</span>
              <span>{message.text}</span>
              <span className="dg-muted">
                {message.recipientId === null ? t('chat_public_tab') : t('chat_private_tab')}
              </span>
            </li>
          ))
        )}
      </ul>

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
