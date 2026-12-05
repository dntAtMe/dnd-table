import { tokenPublicName, type ClientMessage, type MapTemplate, type SceneView } from '@dnd/protocol';
import { AREA_SHAPES, gridGeometry, parseSpellArea, type SpellArea } from '@dnd/rules';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../lib/i18n';
import { useKnowledge } from '../../lib/knowledge';
import { EntityLink } from '../knowledge/EntityLink';
import { TEMPLATE_COLORS, caughtBy, templateTitle, type TemplateSettings } from './TemplateLayer';

type Send = (msg: ClientMessage) => void;

interface SpellOption {
  id: string;
  name: string;
  area: SpellArea;
  /** Lasts beyond the moment it's cast (a Cloudkill rather than a Fireball). */
  lasting: boolean;
}

let spellAreas: Promise<SpellOption[]> | undefined;

/** SRD spells whose text names an area of effect (loaded on first use; the spell list is large). */
function loadSpellAreas(): Promise<SpellOption[]> {
  spellAreas ??= import('@dnd/rules/spells').then((m) =>
    m.SPELLS.flatMap((s) => {
      const area = parseSpellArea(s.description);
      return area ? [{ id: s.id, name: s.name, area, lasting: s.duration !== 'Instantaneous' }] : [];
    }).sort((a, b) => a.name.localeCompare(b.name)),
  );
  return spellAreas;
}

const clampFeet = (n: number) => Math.max(5, Math.min(1000, Math.round(n) || 5));

interface OptionsProps {
  value: TemplateSettings;
  onChange: (next: TemplateSettings) => void;
  isGm: boolean;
  /** GM: remove every template on the scene. */
  onClear?: () => void;
}

/** Toolbar options for the template tool: a spell or a shape and size, colour, and how long it stays. */
export function TemplateOptions({ value, onChange, isGm, onClear }: OptionsProps) {
  const { t, dnd } = useI18n();
  const [spells, setSpells] = useState<SpellOption[]>([]);
  const [spellId, setSpellId] = useState('');
  useEffect(() => {
    let alive = true;
    void loadSpellAreas().then((list) => alive && setSpells(list));
    return () => {
      alive = false;
    };
  }, []);
  const set = (patch: Partial<TemplateSettings>) => onChange({ ...value, ...patch });

  const pickSpell = (id: string) => {
    setSpellId(id);
    const spell = spells.find((s) => s.id === id);
    if (!spell) return set({ label: '' });
    const { shape, size, width, height } = spell.area;
    set({ label: spell.name, shape, size, width: width ?? 5, height: height ?? value.height, linger: spell.lasting });
  };

  return (
    <div className="template-options">
      <select value={spellId} onChange={(e) => pickSpell(e.target.value)} aria-label={t('sheet.spells')}>
        <option value="">{t('template.customArea')}</option>
        {spells.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
      {spellId && (
        <EntityLink entry={{ kind: 'spell', id: spellId }} className="template-options__info" label="About this spell">
          i
        </EntityLink>
      )}
      <select
        value={value.shape}
        onChange={(e) => {
          setSpellId('');
          set({ shape: e.target.value as TemplateSettings['shape'], label: '' });
        }}
        aria-label={t('map.tool.template')}
      >
        {AREA_SHAPES.map((s) => (
          <option key={s} value={s}>
            {dnd.areaShape(s)}
          </option>
        ))}
      </select>
      <label className="template-options__size">
        <input
          type="number"
          min={5}
          max={1000}
          step={5}
          inputMode="numeric"
          value={value.size}
          onChange={(e) => set({ size: clampFeet(Number(e.target.value)) })}
          aria-label={dnd.areaSize(value.shape)}
        />
        {t('common.ft')} {dnd.areaSize(value.shape)}
      </label>
      {value.shape === 'line' && (
        <label className="template-options__size">
          <input
            type="number"
            min={5}
            max={100}
            step={5}
            inputMode="numeric"
            value={value.width}
            onChange={(e) => set({ width: clampFeet(Number(e.target.value)) })}
            aria-label={t('template.wide')}
          />
          {t('common.ft')} {t('template.wide')}
        </label>
      )}
      <div className="swatches" role="radiogroup" aria-label="Colour">
        {TEMPLATE_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value.color === c}
            aria-label={c}
            className={`swatch${value.color === c ? ' is-active' : ''}`}
            style={{ background: c }}
            onClick={() => set({ color: c })}
          />
        ))}
      </div>
      <button
        type="button"
        className={`toggle toggle--sm${value.linger ? ' toggle--on' : ''}`}
        onClick={() => set({ linger: !value.linger })}
        aria-pressed={value.linger}
        title={t('template.keepTitle')}
      >
        {t('template.keep')}
      </button>
      <button
        type="button"
        className={`toggle toggle--sm${value.snap ? ' toggle--on' : ''}`}
        onClick={() => set({ snap: !value.snap })}
        aria-pressed={value.snap}
        title={t('template.snapTitle')}
      >
        45°
      </button>
      {isGm && (
        <button
          type="button"
          className={`toggle toggle--sm${value.hidden ? ' toggle--on' : ''}`}
          onClick={() => set({ hidden: !value.hidden })}
          aria-pressed={value.hidden}
          title={t('template.hiddenTitle')}
        >
          {t('common.hidden')}
        </button>
      )}
      {isGm && onClear && (
        <button type="button" className="btn btn--sm btn--danger" onClick={onClear}>
          {t('template.clearAll')}
        </button>
      )}
    </div>
  );
}

interface CardProps {
  template: MapTemplate;
  scene: SceneView;
  isGm: boolean;
  canEdit: boolean;
  send: Send;
  onClose: () => void;
}

/** "Fireball · 20 ft", with the spell's name linked when the label names an SRD spell. */
function TemplateTitle({ template: tpl }: { template: MapTemplate }) {
  const { t, dnd } = useI18n();
  const { compendium } = useKnowledge();
  const spell = tpl.label ? compendium.byName(tpl.label, 'spell') : undefined;
  if (!spell || spell.kind !== 'spell') {
    const label = tpl.label || dnd.areaShape(tpl.shape);
    return (
      <>
        {label} · {tpl.size} {t('common.ft')}
      </>
    );
  }
  return (
    <>
      <EntityLink entry={{ kind: 'spell', id: spell.id }}>{tpl.label}</EntityLink> · {tpl.size} {t('common.ft')}
    </>
  );
}

/** The selected template: who it catches, and (for its owner and the GM) size, keep, hide and remove. */
export function TemplateCard({ template: tpl, scene, isGm, canEdit, send, onClose }: CardProps) {
  const { t } = useI18n();
  const caught = useMemo(
    () => caughtBy(tpl, scene.tokens, scene.grid.feetPerCell, gridGeometry(scene.grid, scene.width, scene.height)),
    [tpl, scene.tokens, scene.grid, scene.width, scene.height],
  );
  const update = (patch: Omit<Extract<ClientMessage, { type: 'template:update' }>, 'type' | 'templateId'>) =>
    send({ type: 'template:update', templateId: tpl.id, ...patch });
  const names = caught.map((c) => c.name).join(', ');
  const postCaught = () => {
    // Hidden areas or creatures stay between the GM and themselves; secret names stay secret.
    const secret = tpl.hidden || caught.some((c) => c.hidden);
    const list = secret ? names : caught.map((c) => tokenPublicName(c)).join(', ');
    send({ type: 'chat', text: `${templateTitle(tpl)}: ${list || 'no one'} caught`, visibility: secret ? 'gm' : 'public' });
  };

  return (
    <div className="template-card" style={{ ['--tpl' as string]: tpl.color }} role="dialog" aria-label={t('map.tool.template')}>
      <div className="template-card__head">
        <span className="template-card__title">
          <TemplateTitle template={tpl} />
        </span>
        {tpl.hidden && <span className="badge badge--gm">{t('common.hidden')}</span>}
        <button type="button" className="btn btn--sm" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </div>
      <p className="template-card__caught">
        {caught.length ? t('template.caught', { count: caught.length, names }) : t('template.noOneCaught')}
        {tpl.shape === 'cylinder' && tpl.height ? ` · ${tpl.height} ${t('common.ft')} ${t('template.high')}` : ''}
      </p>
      {canEdit && (
        <div className="template-card__row">
          <div className="stepper" aria-label={t('token.size')}>
            <button type="button" onClick={() => update({ size: clampFeet(tpl.size - 5) })} aria-label="−">
              −
            </button>
            <output>{tpl.size}</output>
            <button type="button" onClick={() => update({ size: clampFeet(tpl.size + 5) })} aria-label="+">
              +
            </button>
          </div>
          <button
            type="button"
            className={`toggle toggle--sm${tpl.linger ? ' toggle--on' : ''}`}
            onClick={() => update({ linger: !tpl.linger })}
            aria-pressed={tpl.linger}
            title={t('template.keepTitle')}
          >
            {t('template.keep')}
          </button>
          {isGm && (
            <button
              type="button"
              className={`toggle toggle--sm${tpl.hidden ? ' toggle--on' : ''}`}
              onClick={() => update({ hidden: !tpl.hidden })}
              aria-pressed={tpl.hidden}
            >
              {t('common.hidden')}
            </button>
          )}
          <button type="button" className="btn btn--sm btn--danger" onClick={() => send({ type: 'template:delete', templateId: tpl.id })}>
            {t('common.remove')}
          </button>
        </div>
      )}
      {canEdit && caught.length > 0 && (
        <div className="template-card__row">
          <button type="button" className="btn btn--sm" onClick={postCaught}>
            {t('template.postToLog')}
          </button>
        </div>
      )}
    </div>
  );
}
