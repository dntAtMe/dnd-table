import type { CharacterRecord, ClientMessage, CombatView, CombatantView, SceneView } from '@dnd/protocol';
import { SRD_ATTRIBUTION, encounterBudget, encounterDifficulty, type MonsterDef } from '@dnd/rules';
import { useState, type FormEvent } from 'react';
import { useI18n, type MessageKey } from '../../lib/i18n';
import { InitiativeTracker } from './InitiativeTracker';
import { MonsterBrowser } from './MonsterBrowser';
import { StatBlock } from './StatBlock';
import { useMonsters } from './useMonsters';
import './combat.css';

type Send = (msg: ClientMessage) => void;
type SideTab = 'monsters' | 'add' | 'stats';

interface Props {
  combat: CombatView | null;
  isGm: boolean;
  userId?: string;
  characters: CharacterRecord[];
  /** The scene the GM is looking at, for adding its tokens. */
  scene: SceneView | null;
  send: Send;
}

/** The combat view: initiative tracker, plus monster browser, stat blocks and party/token adders for the GM. */
export function CombatPanel({ combat, isGm, userId, characters, scene, send }: Props) {
  const { t } = useI18n();
  if (!combat) {
    return (
      <div className="combat-panel combat-panel--idle">
        <div className="map-empty">
          <p>{isGm ? t('combat.noCombatGm') : t('combat.noCombatPlayer')}</p>
          {isGm && (
            <div className="combat-panel__start">
              <button type="button" className="btn btn--primary" onClick={() => send({ type: 'combat:start', fromScene: true })} disabled={!scene || scene.tokens.length === 0}>
                {scene ? t('combat.startWithTokens', { count: scene.tokens.length }) : t('combat.startWithTokensNone')}
              </button>
              <button type="button" className="btn" onClick={() => send({ type: 'combat:start' })}>
                {t('combat.startEmpty')}
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }
  if (!isGm) {
    return (
      <div className="combat-panel combat-panel--player">
        <InitiativeTracker combat={combat} isGm={false} userId={userId} send={send} />
      </div>
    );
  }
  return <GmCombat combat={combat} characters={characters} scene={scene} send={send} />;
}

function GmCombat({ combat, characters, scene, send }: { combat: CombatView; characters: CharacterRecord[]; scene: SceneView | null; send: Send }) {
  const { t } = useI18n();
  const monsters = useMonsters();
  const [tab, setTab] = useState<SideTab>('monsters');
  const [selected, setSelected] = useState<CombatantView | null>(null);
  const [browsing, setBrowsing] = useState<MonsterDef | null>(null);
  const selectedMonster = selected?.monsterId && monsters ? monsters[selected.monsterId] : undefined;

  const select = (c: CombatantView) => {
    setSelected(c);
    if (c.monsterId) setTab('stats');
  };

  return (
    <div className="combat-panel">
      <div className="combat-panel__main">
        <InitiativeTracker combat={combat} isGm send={send} selectedId={selected?.id} onSelect={select} />
        <Difficulty combat={combat} characters={characters} monsters={monsters} />
      </div>
      <aside className="combat-panel__side">
        <div className="segmented segmented--full" role="tablist" aria-label={t('nav.combat')}>
          <button type="button" role="tab" aria-selected={tab === 'monsters'} className={tab === 'monsters' ? 'is-active' : ''} onClick={() => setTab('monsters')}>
            {t('combat.monsters')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'add'} className={tab === 'add' ? 'is-active' : ''} onClick={() => setTab('add')}>
            {t('nav.party')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'stats'} className={tab === 'stats' ? 'is-active' : ''} onClick={() => setTab('stats')} disabled={!selectedMonster}>
            {t('token.statBlock')}
          </button>
        </div>
        {tab === 'monsters' &&
          (monsters ? (
            <>
              <MonsterBrowser monsters={monsters} selectedId={browsing?.id ?? null} onSelect={setBrowsing} />
              {browsing && <AddMonster key={browsing.id} monster={browsing} hasMap={Boolean(scene)} send={send} />}
            </>
          ) : (
            <p className="muted">{t('combat.loadingMonsters')}</p>
          ))}
        {tab === 'add' && <AddOthers combat={combat} characters={characters} scene={scene} send={send} />}
        {tab === 'stats' && selectedMonster && selected && <StatBlock key={selected.id} monster={selectedMonster} name={selected.name} send={send} />}
        <p className="srd-note">{SRD_ATTRIBUTION}</p>
      </aside>
    </div>
  );
}

function AddMonster({ monster, hasMap, send }: { monster: MonsterDef; hasMap: boolean; send: Send }) {
  const { t } = useI18n();
  const [count, setCount] = useState(1);
  const [hidden, setHidden] = useState(false);
  const [placeToken, setPlaceToken] = useState(hasMap);
  const [rollHp, setRollHp] = useState(false);

  const add = (e: FormEvent) => {
    e.preventDefault();
    send({ type: 'combat:add', source: { kind: 'monster', monsterId: monster.id, count, hidden, placeToken: placeToken && hasMap, rollHp } });
  };

  return (
    <div className="add-monster">
      <form className="add-monster__form" onSubmit={add}>
        <div className="stepper" aria-label={t('common.add')}>
          <button type="button" onClick={() => setCount((n) => Math.max(1, n - 1))} aria-label="−">
            −
          </button>
          <output>{count}</output>
          <button type="button" onClick={() => setCount((n) => Math.min(20, n + 1))} aria-label="+">
            +
          </button>
        </div>
        <button type="submit" className="btn btn--primary btn--sm">
          {t('common.add')} {count > 1 ? `${count} × ` : ''}
          {monster.name}
        </button>
      </form>
      <div className="add-monster__options">
        <label className="check">
          <input type="checkbox" checked={placeToken && hasMap} disabled={!hasMap} onChange={(e) => setPlaceToken(e.target.checked)} />
          {t('combat.placeTokens')}
        </label>
        <label className="check">
          <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
          {t('token.hiddenFromPlayers')}
        </label>
        <label className="check">
          <input type="checkbox" checked={rollHp} onChange={(e) => setRollHp(e.target.checked)} />
          {t('combat.rollHp', { formula: monster.hpFormula, hp: monster.hp })}
        </label>
      </div>
      <StatBlock monster={monster} send={send} />
    </div>
  );
}

function AddOthers({ combat, characters, scene, send }: { combat: CombatView; characters: CharacterRecord[]; scene: SceneView | null; send: Send }) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const inFight = (pred: (c: CombatantView) => boolean) => combat.combatants.some(pred);
  const party = characters.filter((ch) => !inFight((c) => c.characterId === ch.id));
  const tokens = (scene?.tokens ?? []).filter((tok) => !inFight((c) => c.tokenId === tok.id || (tok.characterId !== null && c.characterId === tok.characterId)));
  const add = (source: Extract<ClientMessage, { type: 'combat:add' }>['source']) => send({ type: 'combat:add', source });

  return (
    <div className="add-others">
      <h4 className="panel__title">{t('nav.party')}</h4>
      {party.length ? (
        <div className="add-others__list">
          {party.map((ch) => (
            <button key={ch.id} type="button" className="btn btn--sm" onClick={() => add({ kind: 'character', characterId: ch.id })}>
              <span className="character-chip__dot" style={{ background: ch.data.color }} />
              {ch.data.name}
            </button>
          ))}
          {party.length > 1 && (
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => party.forEach((ch) => add({ kind: 'character', characterId: ch.id }))}>
              {t('combat.addEveryone')}
            </button>
          )}
        </div>
      ) : (
        <p className="hint">{t('combat.allCharsInFight')}</p>
      )}

      <h4 className="panel__title">{t('combat.tokensOnMap')}</h4>
      {tokens.length ? (
        <div className="add-others__list">
          {tokens.map((tok) => (
            <button key={tok.id} type="button" className="btn btn--sm" onClick={() => add({ kind: 'token', tokenId: tok.id })}>
              <span className="character-chip__dot" style={{ background: tok.color }} />
              {tok.name}
              {tok.hidden && <span className="badge badge--hidden">{t('common.hidden')}</span>}
            </button>
          ))}
        </div>
      ) : (
        <p className="hint">{scene ? t('combat.allTokensInFight') : t('combat.openSceneForTokens')}</p>
      )}

      <h4 className="panel__title">{t('combat.other')}</h4>
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          add({ kind: 'custom', name: name.trim() });
          setName('');
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder={t('combat.lairPlaceholder')} aria-label={t('combat.other')} />
        <button type="submit" className="btn" disabled={!name.trim()}>
          {t('common.add')}
        </button>
      </form>
    </div>
  );
}

const DIFF_KEYS: Record<string, MessageKey> = {
  low: 'combat.diff.low',
  moderate: 'combat.diff.moderate',
  high: 'combat.diff.high',
  'beyond high': 'combat.diff.beyond-high',
};

/** 2024 encounter difficulty: monster XP against the party's XP budget. */
function Difficulty({ combat, characters, monsters }: { combat: CombatView; characters: CharacterRecord[]; monsters: Record<string, MonsterDef> | null }) {
  const { t } = useI18n();
  const levels = combat.combatants.flatMap((c) => {
    const ch = c.characterId ? characters.find((x) => x.id === c.characterId) : undefined;
    return ch ? [ch.data.level] : [];
  });
  const xp = monsters ? combat.combatants.reduce((sum, c) => sum + (c.monsterId ? (monsters[c.monsterId]?.xp ?? 0) : 0), 0) : 0;
  if (levels.length === 0 || xp === 0) return null;
  const budget = encounterBudget(levels);
  const difficulty = encounterDifficulty(levels, xp);
  const diffKey = DIFF_KEYS[difficulty] ?? 'combat.diff.moderate';
  return (
    <div className={`difficulty difficulty--${difficulty.replace(' ', '-')}`}>
      <span className="stat-label">{t('combat.encounter')}</span>
      <strong>{t(diffKey)}</strong>
      <span className="muted">
        {xp.toLocaleString()} XP ({t('combat.diff.low')} {budget.low.toLocaleString()} · {t('combat.diff.moderate')} {budget.moderate.toLocaleString()} · {t('combat.diff.high')} {budget.high.toLocaleString()})
      </span>
    </div>
  );
}
