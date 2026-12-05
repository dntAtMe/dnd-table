import {
  ABILITIES,
  CONDITIONS,
  CONDITION_IDS,
  MAX_EXHAUSTION,
  RULES_TEXT,
  SKILL_IDS,
  SKILLS,
  applyHpChange,
  type Ability,
  type ConditionId,
} from '@dnd/rules';
import { useState, type FormEvent } from 'react';
import { useI18n } from '../../lib/i18n';
import { EntityLink, MaybeLink } from '../knowledge/EntityLink';
import { RichText } from '../knowledge/RichText';
import { signed, type CharacterActions } from './useCharacter';

const PROFICIENCY_MARK = { 0: '○', 0.5: '◐', 1: '●', 2: '◉' } as const;

export function Vitals({ a }: { a: CharacterActions }) {
  const { t } = useI18n();
  const { data, derived, canEdit } = a;
  const [amount, setAmount] = useState('');
  const hp = data.state.hp;
  const pct = Math.max(0, Math.min(100, (hp / derived.hpMax) * 100));

  const apply = (sign: 1 | -1) => {
    const n = Math.abs(Math.round(Number(amount)));
    if (!n) return;
    const next = applyHpChange(data.state, derived.hpMax, sign * n);
    a.patchState({ hp: next.hp, tempHp: next.tempHp, deathSaves: next.deathSaves });
    setAmount('');
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    apply(-1);
  };

  return (
    <div className="vitals">
      <div className={`hp-card${hp === 0 ? ' is-down' : hp <= derived.hpMax / 4 ? ' is-low' : ''}`}>
        <div className="hp-card__top">
          <span className="stat-label">{t('sheet.hitPoints')}</span>
          {data.state.tempHp > 0 && (
            <span className="hp-card__temp">
              +{data.state.tempHp} {t('sheet.temp').toLowerCase()}
            </span>
          )}
        </div>
        <div className="hp-card__value">
          <strong>{hp}</strong>
          <span>/ {derived.hpMax}</span>
        </div>
        <div className="hp-bar" aria-hidden="true">
          <div style={{ width: `${pct}%` }} />
        </div>
        {canEdit && (
          <form className="hp-card__controls" onSubmit={submit}>
            <input
              type="number"
              inputMode="numeric"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={t('sheet.amount')}
              aria-label={t('sheet.hitPoints')}
            />
            <button type="submit" className="btn btn--sm btn--danger" disabled={!amount}>
              {t('sheet.damage')}
            </button>
            <button type="button" className="btn btn--sm" onClick={() => apply(1)} disabled={!amount}>
              {t('sheet.heal')}
            </button>
            <button
              type="button"
              className="btn btn--sm btn--ghost"
              disabled={!amount}
              onClick={() => {
                const n = Math.abs(Math.round(Number(amount)));
                // Temporary HP doesn't stack: keep the higher value.
                if (n) a.patchState({ tempHp: Math.max(data.state.tempHp, n) });
                setAmount('');
              }}
            >
              {t('sheet.temp')}
            </button>
          </form>
        )}
      </div>

      <div className="stat-grid">
        <div className="stat" title={derived.acSource}>
          <span className="stat-label">{t('sheet.ac')}</span>
          <strong>{derived.ac}</strong>
        </div>
        <button type="button" className="stat stat--roll" onClick={() => a.rollD20('check', t('combat.initiative'), derived.initiative, 'dex', { initiative: true })}>
          <span className="stat-label">{t('combat.initiative')}</span>
          <strong>{signed(derived.initiative)}</strong>
        </button>
        <div className="stat">
          <span className="stat-label">{t('sheet.speed')}</span>
          <strong>{derived.speed}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">{t('sheet.prof')}</span>
          <strong>{signed(derived.profBonus)}</strong>
        </div>
        <div className="stat">
          <span className="stat-label">{t('sheet.passivePerc')}</span>
          <strong>{derived.passivePerception}</strong>
        </div>
        <button
          type="button"
          className={`stat stat--toggle${data.state.heroicInspiration ? ' is-on' : ''}`}
          onClick={() => a.patchState({ heroicInspiration: !data.state.heroicInspiration })}
          disabled={!canEdit}
          aria-pressed={data.state.heroicInspiration}
          title={t('sheet.inspirationTitle')}
        >
          <span className="stat-label">{t('sheet.inspiration')}</span>
          <strong>{data.state.heroicInspiration ? '★' : '☆'}</strong>
        </button>
      </div>
    </div>
  );
}

export function RollControls({ a }: { a: CharacterActions }) {
  const { t } = useI18n();
  return (
    <div className="roll-controls">
      <div className="segmented" role="radiogroup" aria-label={t('dice.advantage')}>
        {(['disadvantage', 'normal', 'advantage'] as const).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={a.mode === m} className={a.mode === m ? 'is-active' : ''} onClick={() => a.setMode(m)}>
            {m === 'normal' ? t('dice.normFull') : m === 'advantage' ? t('dice.advFull') : t('dice.disFull')}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={`toggle toggle--sm${a.visibility === 'gm' ? ' toggle--on' : ''}`}
        onClick={() => a.setVisibility(a.visibility === 'gm' ? 'public' : 'gm')}
        aria-pressed={a.visibility === 'gm'}
      >
        {t('dice.toGmOnly')}
      </button>
    </div>
  );
}

export function AbilitiesTab({ a }: { a: CharacterActions }) {
  const { t, dnd } = useI18n();
  const { derived } = a;
  const skillsBy = (ability: Ability) => SKILL_IDS.filter((s) => SKILLS[s].ability === ability);
  const profTitle = {
    0: t('sheet.prof.none'),
    0.5: t('sheet.prof.half'),
    1: t('sheet.prof.proficient'),
    2: t('sheet.prof.expertise'),
  } as const;
  return (
    <div className="abilities">
      {ABILITIES.map((ab) => {
        const save = derived.saves[ab];
        return (
          <section key={ab} className="ability">
            <button type="button" className="ability__head" onClick={() => a.rollD20('check', t('sheet.abilityCheck', { ability: dnd.ability(ab) }), derived.mods[ab], ab)}>
              <span className="ability__name">{dnd.ability(ab)}</span>
              <span className="ability__mod">{signed(derived.mods[ab])}</span>
              <span className="ability__score">{derived.scores[ab]}</span>
            </button>
            <button type="button" className="skill-row" onClick={() => a.rollD20('save', t('sheet.abilitySave', { ability: dnd.abilityShort(ab) }), save.bonus, ab)}>
              <span className="skill-row__mark" title={save.proficient ? profTitle[1] : profTitle[0]}>
                {save.proficient ? '●' : '○'}
              </span>
              <span className="skill-row__name">{t('sheet.savingThrow')}</span>
              <span className="skill-row__bonus">{signed(save.bonus)}</span>
            </button>
            {skillsBy(ab).map((s) => {
              const sk = derived.skills[s];
              return (
                <button
                  key={s}
                  type="button"
                  className="skill-row"
                  onClick={() => a.rollD20('check', t('sheet.skillCheck', { skill: dnd.skill(s) }), sk.bonus, ab)}
                  title={RULES_TEXT.skills[s]?.description}
                >
                  <span className="skill-row__mark" title={profTitle[sk.proficiency]}>
                    {PROFICIENCY_MARK[sk.proficiency]}
                  </span>
                  <span className="skill-row__name">
                    <MaybeLink entry={{ kind: 'skill', id: s }} hoverOnly>
                      {dnd.skill(s)}
                    </MaybeLink>
                  </span>
                  <span className="skill-row__bonus">{signed(sk.bonus)}</span>
                </button>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}

export function CombatTab({ a }: { a: CharacterActions }) {
  const { t, dnd, locale } = useI18n();
  const { data, derived, canEdit } = a;
  const [openMastery, setOpenMastery] = useState<string | null>(null);
  const conditions = new Set(data.state.conditions);

  const toggleCondition = (id: ConditionId) => {
    const next = conditions.has(id) ? data.state.conditions.filter((c) => c !== id) : [...data.state.conditions, id];
    a.patchState({ conditions: next });
  };

  const hitDiceLeft = data.level - data.state.hitDiceSpent;
  const ds = data.state.deathSaves;
  const diePrefix = locale === 'pl' ? 'k' : 'd';

  return (
    <div className="combat">
      {data.state.hp === 0 && (
        <section className="sheet-card death-saves">
          <h3>{t('sheet.deathSaves')}</h3>
          <button type="button" className="btn btn--sm" onClick={() => a.roll(t('sheet.deathSaveRoll'), '1d20')}>
            {t('sheet.rollDeathSave')}
          </button>
          {(['successes', 'failures'] as const).map((k) => (
            <div key={k} className="pips-row">
              <span>{k === 'successes' ? t('sheet.successes') : t('sheet.failures')}</span>
              <Pips
                count={3}
                used={ds[k]}
                disabled={!canEdit}
                variant={k === 'failures' ? 'danger' : 'success'}
                onChange={(n) => a.patchState({ deathSaves: { ...ds, [k]: n } })}
              />
            </div>
          ))}
        </section>
      )}

      <section className="sheet-card">
        <h3>{t('sheet.attacks')}</h3>
        <ul className="attacks">
          {derived.attacks.map((atk) => (
            <li key={atk.id} className="attack">
              <div className="attack__main">
                <span className="attack__name">
                  <MaybeLink entry={atk.id.includes(':') ? { kind: 'weapon', id: atk.id.split(':')[1]! } : null}>{atk.name}</MaybeLink>
                </span>
                <span className="attack__meta">
                  {atk.range} · {atk.damageType}
                  {!atk.proficient && ` · ${t('sheet.notProficient')}`}
                </span>
              </div>
              <div className="attack__buttons">
                <button type="button" className="roll-btn" onClick={() => a.rollD20('attack', `${atk.name} (${t('sheet.attackRoll')})`, atk.attackBonus, atk.ability)} title={t('sheet.attackRoll')}>
                  {signed(atk.attackBonus)}
                </button>
                <button type="button" className="roll-btn roll-btn--damage" onClick={() => a.rollDamage(`${atk.name} (${t('sheet.damage')})`, atk.damage)} title={t('sheet.damage')}>
                  {atk.damage}
                </button>
                {atk.versatileDamage && (
                  <button
                    type="button"
                    className="roll-btn roll-btn--damage"
                    onClick={() => a.rollDamage(`${atk.name} (${t('sheet.twoHandedDamage')})`, atk.versatileDamage!)}
                    title={t('sheet.twoHandedDamage')}
                  >
                    {atk.versatileDamage}
                  </button>
                )}
                <button type="button" className="roll-btn roll-btn--crit" onClick={() => a.rollDamage(`${atk.name} (${t('sheet.damage')})`, atk.damage, true)} title={t('sheet.critDamage')}>
                  {t('sheet.crit')}
                </button>
              </div>
              {(atk.mastery || atk.notes.length > 0) && (
                <div className="attack__extra">
                  {atk.mastery && (
                    <button type="button" className="chip" onClick={() => setOpenMastery(openMastery === atk.id ? null : atk.id)}>
                      {t('sheet.mastery')}:{' '}
                      <EntityLink entry={{ kind: 'mastery', id: atk.mastery }} hoverOnly>
                        {RULES_TEXT.masteries[atk.mastery]?.name ?? atk.mastery}
                      </EntityLink>
                    </button>
                  )}
                  {atk.notes.map((n) => (
                    <span key={n} className="attack__note">
                      {n}
                    </span>
                  ))}
                  {openMastery === atk.id && atk.mastery && (
                    <RichText text={RULES_TEXT.masteries[atk.mastery]?.description ?? ''} self={{ kind: 'mastery', id: atk.mastery }} className="hint" />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="sheet-card">
        <h3>{t('sheet.conditions')}</h3>
        <div className="chips">
          {CONDITION_IDS.map((id) => (
            <button
              key={id}
              type="button"
              className={`chip${conditions.has(id) ? ' chip--on' : ''}`}
              onClick={() => toggleCondition(id)}
              disabled={!canEdit}
              title={CONDITIONS[id].summary}
              aria-pressed={conditions.has(id)}
            >
              <EntityLink entry={{ kind: 'condition', id }} hoverOnly>
                {dnd.condition(id)}
              </EntityLink>
            </button>
          ))}
        </div>
        <div className="pips-row">
          <span title={t('sheet.exhaustionTitle')}>{t('sheet.exhaustion')}</span>
          <Pips count={MAX_EXHAUSTION} used={data.state.exhaustion} disabled={!canEdit} variant="danger" onChange={(n) => a.patchState({ exhaustion: n })} />
        </div>
      </section>

      <section className="sheet-card">
        <h3>{t('sheet.hitDice')}</h3>
        <p>
          <strong>
            {hitDiceLeft}
            {diePrefix}
            {derived.hitDie}
          </strong>{' '}
          <span className="muted">{t('sheet.hitDiceOf', { total: data.level })}</span>
        </p>
      </section>
    </div>
  );
}

/** Row of toggleable pips: clicking pip i sets the count to i+1 (or i if it was the last filled). */
export function Pips({
  count,
  used,
  onChange,
  disabled,
  variant = 'default',
}: {
  count: number;
  used: number;
  onChange: (n: number) => void;
  disabled?: boolean;
  variant?: 'default' | 'danger' | 'success';
}) {
  if (count > 12) {
    return (
      <div className="counter">
        <button type="button" onClick={() => onChange(Math.max(0, used - 1))} disabled={disabled || used <= 0} aria-label="Decrease">
          −
        </button>
        <output>
          {used} / {count}
        </output>
        <button type="button" onClick={() => onChange(Math.min(count, used + 1))} disabled={disabled || used >= count} aria-label="Increase">
          +
        </button>
      </div>
    );
  }
  return (
    <div className={`pips pips--${variant}`}>
      {Array.from({ length: count }, (_, i) => (
        <button
          key={i}
          type="button"
          className={`pip${i < used ? ' is-filled' : ''}`}
          disabled={disabled}
          onClick={() => onChange(i + 1 === used ? i : i + 1)}
          aria-label={`${i + 1} of ${count}`}
        />
      ))}
    </div>
  );
}
