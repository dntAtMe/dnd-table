import type { CharacterRecord, ClientMessage, Member } from '@dnd/protocol';
import { BACKGROUNDS, CLASSES, SPECIES, SRD_ATTRIBUTION, SUBCLASSES, SUBSPECIES } from '@dnd/rules';
import { useEffect, useState } from 'react';
import { useI18n, type Locale } from '../../lib/i18n';
import { AbilitiesTab, CombatTab, RollControls, Vitals } from './SheetCore';
import { FeaturesTab, InventoryTab, NotesTab, SpellsTab } from './SheetMore';
import { useCharacter } from './useCharacter';
import { MaybeLink } from '../knowledge/EntityLink';

type Send = (msg: ClientMessage) => void;
type SheetTab = 'abilities' | 'combat' | 'spells' | 'features' | 'inventory' | 'notes';

export function characterSubtitle(record: CharacterRecord, locale: Locale = 'en'): string {
  const c = record.data;
  const species = (c.subspeciesId && SUBSPECIES[c.subspeciesId]?.name.split(': ').pop()) || SPECIES[c.speciesId]?.name;
  const subclass = c.subclassId ? SUBCLASSES[c.subclassId]?.name : undefined;
  const levelPrefix = locale === 'pl' ? `Poziom ${c.level}` : `Level ${c.level}`;
  return `${levelPrefix} ${species ?? ''} ${CLASSES[c.classId]?.name ?? c.classId}${subclass ? ` · ${subclass}` : ''}`;
}

/** The subtitle with species, class, subclass and background linked to the knowledge base. */
function SubtitleLinks({ record }: { record: CharacterRecord }) {
  const { t } = useI18n();
  const c = record.data;
  const lineage = c.subspeciesId ? SUBSPECIES[c.subspeciesId] : undefined;
  const subclass = c.subclassId ? SUBCLASSES[c.subclassId] : undefined;
  return (
    <>
      {t('sheet.level', { level: c.level })}{' '}
      {lineage ? (
        <MaybeLink entry={{ kind: 'lineage', id: lineage.id }}>{lineage.name.split(': ').pop()}</MaybeLink>
      ) : (
        <MaybeLink entry={{ kind: 'species', id: c.speciesId }}>{SPECIES[c.speciesId]?.name}</MaybeLink>
      )}{' '}
      <MaybeLink entry={{ kind: 'class', id: c.classId }}>{CLASSES[c.classId]?.name ?? c.classId}</MaybeLink>
      {subclass && (
        <>
          {' · '}
          <MaybeLink entry={{ kind: 'subclass', id: subclass.id }}>{subclass.name}</MaybeLink>
        </>
      )}
      {BACKGROUNDS[c.backgroundId] && (
        <>
          {' · '}
          <MaybeLink entry={{ kind: 'background', id: c.backgroundId }}>{BACKGROUNDS[c.backgroundId]!.name}</MaybeLink>
        </>
      )}
    </>
  );
}

interface SheetProps {
  record: CharacterRecord;
  canEdit: boolean;
  send: Send;
  onLevelUp?: () => void;
}

export function CharacterSheet({ record, canEdit, send, onLevelUp }: SheetProps) {
  const { t } = useI18n();
  const a = useCharacter(record, canEdit, send);
  const [tab, setTab] = useState<SheetTab>('abilities');
  const [resting, setResting] = useState<'short' | 'long' | null>(null);
  const [hitDice, setHitDice] = useState(1);
  const hitDiceLeft = a.data.level - a.data.state.hitDiceSpent;

  const tabs: { id: SheetTab; label: string }[] = [
    { id: 'abilities', label: t('sheet.tab.abilities') },
    { id: 'combat', label: t('sheet.tab.combat') },
    { id: 'spells', label: t('sheet.tab.spells') },
    { id: 'features', label: t('sheet.tab.features') },
    { id: 'inventory', label: t('sheet.tab.inventory') },
    { id: 'notes', label: t('sheet.tab.notes') },
  ];

  useEffect(() => setResting(null), [record.id]);

  const remove = () => {
    if (confirm(t('sheet.deleteConfirm', { name: a.data.name }))) send({ type: 'character:delete', characterId: record.id });
  };

  return (
    <article className="sheet">
      <header className="sheet__header">
        <span className="sheet__swatch" style={{ background: a.data.color }} aria-hidden="true" />
        <div className="sheet__title">
          <h2>{a.data.name}</h2>
          <p className="muted">
            <SubtitleLinks record={record} />
          </p>
        </div>
        {canEdit && (
          <div className="sheet__actions">
            <button type="button" className="btn btn--sm" onClick={() => setResting(resting ? null : 'short')}>
              {t('sheet.rest')}
            </button>
            {onLevelUp && a.data.level < 20 && (
              <button type="button" className="btn btn--sm btn--primary" onClick={onLevelUp}>
                {t('sheet.levelUp')}
              </button>
            )}
            <button type="button" className="btn btn--sm btn--ghost" onClick={() => send({ type: 'character:token', characterId: record.id })} title={t('sheet.placeOnMapTitle')}>
              {t('sheet.placeOnMap')}
            </button>
            <button type="button" className="btn btn--sm btn--ghost btn--danger" onClick={remove} aria-label={`${t('common.delete')} ${a.data.name}`}>
              {t('common.delete')}
            </button>
          </div>
        )}
      </header>

      {resting && (
        <div className="rest-panel">
          <div className="segmented">
            <button type="button" className={resting === 'short' ? 'is-active' : ''} onClick={() => setResting('short')}>
              {t('sheet.shortRest')}
            </button>
            <button type="button" className={resting === 'long' ? 'is-active' : ''} onClick={() => setResting('long')}>
              {t('sheet.longRest')}
            </button>
          </div>
          {resting === 'short' ? (
            <div className="rest-panel__body">
              <p className="hint">
                {t('sheet.shortRestHint', { die: a.derived.hitDie })}
                {a.derived.spellcasting?.pact ? t('sheet.shortRestPact') : ''}.
              </p>
              <label className="field-row">
                <span>{t('sheet.hitDiceToSpend', { left: hitDiceLeft })}</span>
                <input type="number" min={0} max={hitDiceLeft} value={Math.min(hitDice, hitDiceLeft)} onChange={(e) => setHitDice(Number(e.target.value))} />
              </label>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => {
                  send({ type: 'character:rest', characterId: record.id, kind: 'short', hitDice: Math.max(0, Math.min(hitDice, hitDiceLeft)) });
                  setResting(null);
                }}
              >
                {t('sheet.takeShortRest')}
              </button>
            </div>
          ) : (
            <div className="rest-panel__body">
              <p className="hint">{t('sheet.longRestHint')}</p>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={() => {
                  send({ type: 'character:rest', characterId: record.id, kind: 'long' });
                  setResting(null);
                }}
              >
                {t('sheet.takeLongRest')}
              </button>
            </div>
          )}
        </div>
      )}

      <Vitals a={a} />
      <RollControls a={a} />
      {a.notice && (
        <p className="sheet__notice" role="status">
          {a.notice}
        </p>
      )}

      <nav className="sheet__tabs" aria-label={t('nav.sheet')}>
        {tabs.map((item) => (
          <button key={item.id} type="button" className={tab === item.id ? 'is-active' : ''} onClick={() => setTab(item.id)}>
            {item.label}
          </button>
        ))}
      </nav>

      <div className="sheet__body">
        {tab === 'abilities' && <AbilitiesTab a={a} />}
        {tab === 'combat' && <CombatTab a={a} />}
        {tab === 'spells' && <SpellsTab a={a} />}
        {tab === 'features' && <FeaturesTab a={a} />}
        {tab === 'inventory' && <InventoryTab a={a} />}
        {tab === 'notes' && <NotesTab a={a} />}
      </div>
      <p className="srd-note">{SRD_ATTRIBUTION}</p>
    </article>
  );
}

interface PanelProps {
  characters: CharacterRecord[];
  members: Member[];
  userId?: string;
  isGm: boolean;
  send: Send;
  onCreate?: () => void;
  onLevelUp?: (record: CharacterRecord) => void;
  /** Which character to show, when the caller picks it (e.g. "Sheet" on a map token). */
  selectedId?: string | null;
  onSelect?: (id: string) => void;
}

/** Switches between the party's characters; players start on their own. */
export function CharacterPanel({ characters, members, userId, isGm, send, onCreate, onLevelUp, ...controlled }: PanelProps) {
  const { t } = useI18n();
  const mine = characters.filter((c) => c.ownerUserId === userId);
  const ordered = [...mine, ...characters.filter((c) => c.ownerUserId !== userId)];
  const [ownSelectedId, setOwnSelectedId] = useState<string | null>(null);
  const selectedId = controlled.onSelect ? (controlled.selectedId ?? null) : ownSelectedId;
  const setSelectedId = controlled.onSelect ?? setOwnSelectedId;
  const selected = ordered.find((c) => c.id === selectedId) ?? ordered[0];
  const ownerName = (id: string) => members.find((m) => m.userId === id)?.name ?? '?';

  if (!selected) {
    return (
      <div className="map-empty">
        <p>{isGm ? t('sheet.noCharactersGm') : t('sheet.noCharactersPlayer')}</p>
        {onCreate && (
          <button type="button" className="btn btn--primary" onClick={onCreate}>
            {t('sheet.createCharacter')}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="character-panel">
      <div className="character-switcher" role="tablist" aria-label={t('nav.characters')}>
        {ordered.map((c) => (
          <button
            key={c.id}
            type="button"
            role="tab"
            aria-selected={c.id === selected.id}
            className={`character-chip${c.id === selected.id ? ' is-active' : ''}`}
            onClick={() => setSelectedId(c.id)}
          >
            <span className="character-chip__dot" style={{ background: c.data.color }} />
            <span>{c.data.name}</span>
            {c.ownerUserId !== userId && <span className="muted">{ownerName(c.ownerUserId)}</span>}
          </button>
        ))}
        {onCreate && (
          <button type="button" className="character-chip character-chip--new" onClick={onCreate}>
            {t('sheet.newChar')}
          </button>
        )}
      </div>
      <CharacterSheet
        key={selected.id}
        record={selected}
        canEdit={isGm || selected.ownerUserId === userId}
        send={send}
        onLevelUp={onLevelUp && (isGm || selected.ownerUserId === userId) ? () => onLevelUp(selected) : undefined}
      />
    </div>
  );
}
