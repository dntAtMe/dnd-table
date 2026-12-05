import type { ClientMessage, Visibility } from '@dnd/protocol';
import { DiceError, formatModifier, parseDice, type D20Mode } from '@dnd/rules';
import { useMemo, useState, type FormEvent } from 'react';
import { useI18n } from '../lib/i18n';

const DICE = [20, 12, 10, 8, 6, 4, 100] as const;

type Pool = Partial<Record<(typeof DICE)[number], number>>;

function poolExpression(pool: Pool, modifier: number, mode: D20Mode): string {
  const parts: string[] = [];
  for (const sides of DICE) {
    const count = pool[sides] ?? 0;
    if (!count) continue;
    if (sides === 20 && count === 1 && mode !== 'normal') parts.push(mode === 'advantage' ? '2d20kh1' : '2d20kl1');
    else parts.push(`${count}d${sides}`);
  }
  if (parts.length === 0) parts.push(mode === 'advantage' ? '2d20kh1' : mode === 'disadvantage' ? '2d20kl1' : '1d20');
  let expr = parts.join(' + ');
  if (modifier) expr += ` ${formatModifier(modifier)}`;
  return expr;
}

function DieIcon({ sides }: { sides: number }) {
  // Simple silhouettes so each die is recognisable at a glance.
  const shapes: Record<number, string> = {
    4: 'M12 2 22 20H2z',
    6: 'M4 4h16v16H4z',
    8: 'M12 1 22 12 12 23 2 12z',
    10: 'M12 1 22 10 12 23 2 10z',
    12: 'M12 1.5 21.5 8.4 17.9 19.6H6.1L2.5 8.4z',
    20: 'M12 1 21.5 6.5v11L12 23l-9.5-5.5v-11z',
    100: 'M12 1 22 10 12 23 2 10z',
  };
  return (
    <svg viewBox="0 0 24 24" className="die-icon" aria-hidden="true">
      <path d={shapes[sides]} />
    </svg>
  );
}

interface Props {
  isGm: boolean;
  disabled?: boolean;
  onRoll: (msg: Extract<ClientMessage, { type: 'roll' }>) => void;
}

export function DiceTray({ isGm, disabled, onRoll }: Props) {
  const { locale, t } = useI18n();
  const [pool, setPool] = useState<Pool>({});
  const [modifier, setModifier] = useState(0);
  const [mode, setMode] = useState<D20Mode>('normal');
  const [label, setLabel] = useState('');
  const [custom, setCustom] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [showExtras, setShowExtras] = useState(false);

  const advantageApplies = (pool[20] ?? 0) <= 1 && Object.entries(pool).every(([s, n]) => s === '20' || !n);
  const effectiveMode = advantageApplies ? mode : 'normal';
  const expression = custom.trim() || poolExpression(pool, modifier, effectiveMode);

  const customError = useMemo(() => {
    if (!custom.trim()) return undefined;
    try {
      parseDice(custom);
      return undefined;
    } catch (err) {
      return err instanceof DiceError ? err.message : t('dice.invalidFormula');
    }
  }, [custom, t]);

  const reset = () => {
    setPool({});
    setModifier(0);
    setMode('normal');
    setLabel('');
    setCustom('');
    // Secret rolls are one-off so the next roll isn't hidden by accident.
    setVisibility('public');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (customError) return;
    onRoll({ type: 'roll', expr: expression, label: label.trim() || undefined, visibility });
    reset();
  };

  const add = (sides: (typeof DICE)[number]) => {
    setCustom('');
    setPool((p) => ({ ...p, [sides]: Math.min(20, (p[sides] ?? 0) + 1) }));
  };

  const isEmpty = !Object.values(pool).some(Boolean) && !modifier && !custom && !label;
  const extrasOpen = showExtras || Boolean(label || custom || customError);
  const diePrefix = locale === 'pl' ? 'k' : 'd';

  return (
    <form className="tray" onSubmit={submit}>
      <div className="tray__dice" role="group" aria-label={t('dice.title')}>
        {DICE.map((sides) => (
          <button
            key={sides}
            type="button"
            className={`die-btn${pool[sides] ? ' die-btn--active' : ''}`}
            onClick={() => add(sides)}
            onContextMenu={(e) => {
              e.preventDefault();
              setPool((p) => ({ ...p, [sides]: Math.max(0, (p[sides] ?? 0) - 1) }));
            }}
            aria-label={t('dice.addDie', { sides })}
            title={t('dice.addDieHint', { sides })}
          >
            <DieIcon sides={sides} />
            <span className="die-btn__label">
              {diePrefix}
              {sides}
            </span>
            {pool[sides] ? <span className="die-btn__count">{pool[sides]}</span> : null}
          </button>
        ))}
      </div>

      <div className="tray__row tray__controls">
        <div className="stepper stepper--sm" role="group" aria-label={t('dice.modifier')}>
          <button type="button" onClick={() => setModifier((m) => m - 1)} aria-label={t('dice.decreaseMod')}>
            −
          </button>
          <output>{modifier >= 0 ? `+${modifier}` : modifier}</output>
          <button type="button" onClick={() => setModifier((m) => m + 1)} aria-label={t('dice.increaseMod')}>
            +
          </button>
        </div>
        <div className="segmented segmented--sm" role="radiogroup" aria-label={t('dice.advantage')}>
          {(['disadvantage', 'normal', 'advantage'] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              className={mode === m ? 'is-active' : ''}
              disabled={!advantageApplies}
              onClick={() => setMode(m)}
            >
              {m === 'normal' ? t('dice.norm') : m === 'advantage' ? t('dice.adv') : t('dice.dis')}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={`icon-btn tray__more${extrasOpen ? ' is-active' : ''}`}
          onClick={() => setShowExtras((s) => !s)}
          aria-expanded={extrasOpen}
          aria-label={t('dice.options')}
          title={t('dice.options')}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
            <path d="M3 6h14M6 10h8M8 14h4" />
          </svg>
        </button>
      </div>

      {extrasOpen && (
        <div className="tray__extras">
          <div className="tray__row">
            <input
              className="tray__label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t('dice.labelPlaceholder')}
              maxLength={80}
              aria-label={t('dice.labelPlaceholder')}
            />
            <input
              className={`tray__custom${customError ? ' is-invalid' : ''}`}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder={t('dice.customPlaceholder')}
              maxLength={200}
              aria-label={t('dice.customPlaceholder')}
              aria-invalid={Boolean(customError)}
              title={customError}
            />
          </div>
          {customError && <p className="tray__error">{customError}</p>}
        </div>
      )}

      <div className="tray__row tray__actions">
        <button
          type="button"
          className={`toggle toggle--sm${visibility === 'gm' ? ' toggle--on' : ''}`}
          onClick={() => setVisibility((v) => (v === 'gm' ? 'public' : 'gm'))}
          aria-pressed={visibility === 'gm'}
          title={isGm ? t('dice.hiddenRollTitle') : t('dice.toGmTitle')}
        >
          {isGm ? t('dice.hiddenRoll') : t('dice.toGm')}
        </button>
        {!isEmpty && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={reset} aria-label={t('common.clear')}>
            {t('common.clear')}
          </button>
        )}
        <button type="submit" className="btn btn--primary tray__roll" disabled={disabled || Boolean(customError)}>
          {t('dice.roll')} <span className="tray__expr">{expression}</span>
        </button>
      </div>
    </form>
  );
}
