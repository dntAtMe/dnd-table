import { UNKNOWN_CREATURE, type CharacterRecord, type ClientMessage, type Member, type SceneView, type Token } from '@dnd/protocol';
import { useEffect, useState } from 'react';
import { useI18n } from '../lib/i18n';
import { useKnowledge } from '../lib/knowledge';
import { monsterIdForName } from './combat/monsterForToken';
import { EntityLink } from './knowledge/EntityLink';
import { TokenVisionFields } from './TokenVision';

type Send = (msg: ClientMessage) => void;

export const TOKEN_COLORS = ['#c0392b', '#d35400', '#c9a227', '#27ae60', '#16a085', '#2e86de', '#8e44ad', '#7f8c8d'];

export const TOKEN_SIZES = [1, 2, 3, 4] as const;

interface InspectorProps {
  token: Token;
  members: Member[];
  /** Party characters, for the darkvision a character token gets from its sheet. */
  characters?: CharacterRecord[];
  send: Send;
}

/** A link to the SRD monster a token is named after ("Goblin Warrior 2" → Goblin Warrior). */
function TokenReference({ name }: { name: string }) {
  const { t } = useI18n();
  const { compendium } = useKnowledge();
  const id = monsterIdForName(compendium, name);
  const entry = id ? compendium.get({ kind: 'monster', id }) : undefined;
  if (!id || !entry) return null;
  return (
    <p className="hint">
      {t('token.statBlock')}: <EntityLink entry={{ kind: 'monster', id }}>{entry.name}</EntityLink>
    </p>
  );
}

export function TokenInspector({ token, members, characters = [], send }: InspectorProps) {
  const { t, dnd } = useI18n();
  const [name, setName] = useState(token.name);
  useEffect(() => setName(token.name), [token.name]);

  const update = (patch: Partial<Omit<Token, 'id' | 'sceneId' | 'col' | 'row'>>) =>
    send({ type: 'token:update', tokenId: token.id, ...patch });

  const { compendium } = useKnowledge();
  const commitName = () => {
    const trimmed = name.trim();
    if (!trimmed || trimmed === token.name) return setName(token.name);
    // Named after a kind of creature ("Bandit 2"): that's what anyone can see, so it's not a secret.
    const isKindOfCreature = Boolean(monsterIdForName(compendium, trimmed));
    update({ name: trimmed, ...(isKindOfCreature && token.nameKnown === false && !token.appearance && { nameKnown: true }) });
  };

  return (
    <div className="inspector">
      <input
        value={name}
        onChange={(e) => setName(e.target.value)}
        onBlur={commitName}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        maxLength={40}
        aria-label={t('token.editToken')}
        className="plain"
      />
      {!token.characterId && <TokenReference name={token.name} />}
      <SecretName token={token} update={update} />
      <div className="swatches" role="radiogroup" aria-label="Colour">
        {TOKEN_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={token.color === c}
            aria-label={c}
            className={`swatch${token.color === c ? ' is-active' : ''}`}
            style={{ background: c }}
            onClick={() => update({ color: c })}
          />
        ))}
      </div>
      <label className="field-row">
        <span>{t('token.size')}</span>
        <select value={token.size} onChange={(e) => update({ size: Number(e.target.value) })}>
          {TOKEN_SIZES.map((s) => (
            <option key={s} value={s}>
              {dnd.tokenSize(s)}
            </option>
          ))}
        </select>
      </label>
      <label className="field-row">
        <span>{t('token.controlledBy')}</span>
        <select value={token.ownerUserId ?? ''} onChange={(e) => update({ ownerUserId: e.target.value || null })}>
          <option value="">{t('common.gmOnly')}</option>
          {members
            .filter((m) => m.role === 'player')
            .map((m) => (
              <option key={m.userId} value={m.userId}>
                {m.name}
              </option>
            ))}
        </select>
      </label>
      <label className="check">
        <input type="checkbox" checked={token.hidden} onChange={(e) => update({ hidden: e.target.checked })} />
        {t('token.hiddenFromPlayers')}
      </label>
      <TokenVisionFields token={token} characters={characters} send={send} />
      <button type="button" className="btn btn--sm btn--danger" onClick={() => send({ type: 'token:delete', tokenId: token.id })}>
        {t('token.removeToken')}
      </button>
    </div>
  );
}

/** Whether players know the token's name, and what they see instead (the party is always known). */
function SecretName({ token, update }: { token: Token; update: (patch: { nameKnown?: boolean; appearance?: string }) => void }) {
  const { t } = useI18n();
  const party = Boolean(token.characterId || token.ownerUserId);
  const [look, setLook] = useState(token.appearance ?? '');
  useEffect(() => setLook(token.appearance ?? ''), [token.appearance]);
  if (party) return <p className="hint">{t('token.playersAlwaysSee')}</p>;
  const known = token.nameKnown !== false;
  return (
    <>
      <label className="check">
        <input type="checkbox" checked={known} onChange={(e) => update({ nameKnown: e.target.checked })} />
        {t('token.playersKnowName')}
      </label>
      {!known && (
        <label className="field-row">
          <span>{t('token.playersSee')}</span>
          <input
            value={look}
            onChange={(e) => setLook(e.target.value)}
            onBlur={() => look.trim() !== (token.appearance ?? '') && update({ appearance: look.trim() })}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            maxLength={40}
            placeholder={UNKNOWN_CREATURE}
            aria-label={t('token.playersSee')}
          />
        </label>
      )}
    </>
  );
}

interface AddTokenProps {
  scene: SceneView;
  members: Member[];
  characters: CharacterRecord[];
  /** Where to drop the new token (usually the centre of the view). */
  at: () => { col: number; row: number };
  send: Send;
}

/** "Add token" menu: a creature, a party character not yet on this map, or a plain token for players without one. */
export function AddTokenMenu({ scene, members, characters, at, send }: AddTokenProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const charactersOff = characters.filter((c) => !scene.tokens.some((tok) => tok.characterId === c.id));
  const playersWithout = members.filter(
    (m) => m.role === 'player' && !scene.tokens.some((tok) => tok.ownerUserId === m.userId) && !characters.some((c) => c.ownerUserId === m.userId),
  );

  const add = (name: string, ownerUserId: string | null, hidden: boolean) => {
    const color = TOKEN_COLORS[scene.tokens.length % TOKEN_COLORS.length]!;
    // Creatures start with their name unknown to players; a player's own token is the party's.
    send({ type: 'token:create', sceneId: scene.id, name, color, ownerUserId, hidden, nameKnown: ownerUserId !== null, ...at() });
    setOpen(false);
  };

  return (
    <div className="menu">
      <button type="button" className="btn btn--sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {t('map.addToken')}
      </button>
      {open && (
        <div className="menu__list" role="menu">
          <button type="button" role="menuitem" onClick={() => add(`${t('token.creature')} ${scene.tokens.length + 1}`, null, false)}>
            {t('token.creature')}
          </button>
          <button type="button" role="menuitem" onClick={() => add(`${t('common.hidden')} ${scene.tokens.length + 1}`, null, true)}>
            {t('token.hiddenCreature')}
          </button>
          {charactersOff.map((c) => (
            <button
              key={c.id}
              type="button"
              role="menuitem"
              onClick={() => {
                send({ type: 'character:token', characterId: c.id });
                setOpen(false);
              }}
            >
              {c.data.name} <span className="muted">{t('token.characterTag')}</span>
            </button>
          ))}
          {playersWithout.map((m) => (
            <button key={m.userId} type="button" role="menuitem" onClick={() => add(m.name, m.userId, false)}>
              {t('token.playerToken', { name: m.name })}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
