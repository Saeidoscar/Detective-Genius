import { Face } from '../components/Society'
import { useTranslation } from 'react-i18next'
import { isKnownAvatar } from '../../state/profile'
import type { PlayerView } from '../../transport/types'

interface Props {
  player: PlayerView
  isYou: boolean
}

export function PlayerRow({ player, isYou }: Props) {
  const { t } = useTranslation()
  return (
    <li className={`dg-player${player.isEliminated ? ' dg-player--eliminated' : ''}`}>
      <span>
        {isKnownAvatar(player.avatarId) ? <span aria-hidden="true"><Face id={player.avatarId}/> </span> : null}
        <bdi>{player.nickname}</bdi>
        {isYou ? <span className="dg-muted"> ({t('v2_you')})</span> : null}
      </span>
      <span className="dg-row">
        {player.isHost ? <span className="dg-tag dg-tag--gold">{t('v2_host')}</span> : null}
        {player.isEliminated ? (
          <span className="dg-tag dg-tag--danger">{t('v2_eliminated')}</span>
        ) : (
          <span className="dg-tag">{player.isReady ? t('v2_ready') : t('v2_not_ready')}</span>
        )}
      </span>
    </li>
  )
}
