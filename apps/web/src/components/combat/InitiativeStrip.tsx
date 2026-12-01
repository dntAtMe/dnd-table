import type { CombatView, CombatantView } from '@dnd/protocol';
import type { ReactNode } from 'react';
import './combat.css';

export const STATUS_LABEL = { healthy: 'Healthy', bloodied: 'Bloodied', down: 'Down' } as const;

/** Combatants starting from whoever's turn it is, wrapping round. */
function fromActive(combat: CombatView): CombatantView[] {
  const i = combat.combatants.findIndex((c) => c.id === combat.activeId);
  return i < 0 ? combat.combatants : [...combat.combatants.slice(i), ...combat.combatants.slice(0, i)];
}

interface Props {
  combat: CombatView;
  /** How many combatants to show (current + upcoming). */
  max?: number;
  size?: 'sm' | 'lg';
  /** Tapping the round badge or expand button opens the full tracker. */
  onOpen?: () => void;
  /** Tapping an individual combatant pill selects/focuses their token on the map. */
  onSelectCombatant?: (combatant: CombatantView) => void;
  /** Extra control at the end, e.g. "End turn". */
  action?: ReactNode;
}

/** Compact turn order: round, whose turn it is and who's next. Public information only. */
export function InitiativeStrip({ combat, max = 6, size = 'sm', onOpen, onSelectCombatant, action }: Props) {
  const order = fromActive(combat);
  const shown = order.slice(0, max);
  const started = combat.activeId !== null;
  const roundLabel = started || combat.round > 1 ? `Round ${combat.round}` : 'Initiative';

  const list = (
    <ol className="init-strip__list">
      {shown.map((c) => {
        const active = c.id === combat.activeId;
        const statusEl = c.status && c.status !== 'healthy' && (
          <span className={`init-strip__status init-strip__status--${c.status}`} title={STATUS_LABEL[c.status]}>
            {STATUS_LABEL[c.status]}
          </span>
        );
        const cls = `init-strip__item${active ? ' is-active' : ''}${c.status === 'down' ? ' is-down' : ''}`;
        return (
          <li key={c.id} className={cls}>
            {onSelectCombatant ? (
              <button
                type="button"
                className="init-strip__pill"
                onClick={() => onSelectCombatant(c)}
                title={`Focus ${c.name} on the map`}
              >
                <span className="init-strip__name">{c.name}</span>
                {statusEl}
              </button>
            ) : (
              <>
                <span className="init-strip__name">{c.name}</span>
                {statusEl}
              </>
            )}
          </li>
        );
      })}
      {order.length > shown.length && <li className="init-strip__more">+{order.length - shown.length}</li>}
    </ol>
  );

  return (
    <div className={`init-strip init-strip--${size}`}>
      {onSelectCombatant ? (
        <div className="init-strip__open">
          {onOpen ? (
            <button type="button" className="init-strip__round-btn" onClick={onOpen} title="Open full initiative tracker">
              <span className="init-strip__round">{roundLabel}</span>
            </button>
          ) : (
            <span className="init-strip__round">{roundLabel}</span>
          )}
          {list}
        </div>
      ) : onOpen ? (
        <button type="button" className="init-strip__open" onClick={onOpen} title="Open the initiative tracker">
          <span className="init-strip__round">{roundLabel}</span>
          {list}
        </button>
      ) : (
        <div className="init-strip__open">
          <span className="init-strip__round">{roundLabel}</span>
          {list}
        </div>
      )}
      {action}
    </div>
  );
}
