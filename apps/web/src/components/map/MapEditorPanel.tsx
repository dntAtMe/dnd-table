import type { ClientMessage, SceneView } from '@dnd/protocol';
import { TERRAINS, gridGeometry, type GridResize, type TerrainId } from '@dnd/rules';
import { useI18n, type MessageKey } from '../../lib/i18n';
import { EditSection } from '../ScenePanels';
import { TERRAIN_SWATCH } from './MapFeatures';

type Send = (msg: ClientMessage) => void;

/** Toolbar picker for the terrain brush. */
export function TerrainPicker({ value, onChange }: { value: TerrainId; onChange: (t: TerrainId) => void }) {
  const { t, dnd } = useI18n();
  return (
    <div className="segmented terrain-picker" role="radiogroup" aria-label={t('map.tool.terrain')}>
      {TERRAINS.map((ter) => {
        const label = dnd.terrain(ter.id);
        return (
          <button
            key={ter.id}
            type="button"
            role="radio"
            aria-checked={value === ter.id}
            className={value === ter.id ? 'is-active' : ''}
            onClick={() => onChange(ter.id)}
            title={label}
          >
            <span className={`terrain-swatch terrain-swatch--${ter.id}`} style={{ background: TERRAIN_SWATCH[ter.id] }} />
            <span className="terrain-picker__label">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Toolbar toggle: whether new doors are secret. */
export function SecretDoorToggle({ secret, onChange }: { secret: boolean; onChange: (secret: boolean) => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`toggle toggle--sm${secret ? ' toggle--on' : ''}`}
      onClick={() => onChange(!secret)}
      aria-pressed={secret}
      title={t('scenes.secretDoorTitle')}
    >
      {t('scenes.secretDoor')}
    </button>
  );
}

const SIDES: readonly { side: keyof GridResize; labelKey: MessageKey; unit: 'row' | 'column' }[] = [
  { side: 'top', labelKey: 'scenes.side.top', unit: 'row' },
  { side: 'bottom', labelKey: 'scenes.side.bottom', unit: 'row' },
  { side: 'left', labelKey: 'scenes.side.left', unit: 'column' },
  { side: 'right', labelKey: 'scenes.side.right', unit: 'column' },
];

/** Edit scene card sections: map size for blank maps, whole-map fills, and how the tools work. */
export function MapEditorPanel({ scene, send }: { scene: SceneView; send: Send }) {
  const { t } = useI18n();
  const { cols, rows } = gridGeometry(scene.grid, scene.width, scene.height);
  const resize = (side: keyof GridResize, by: number) =>
    send({ type: 'map:resize', sceneId: scene.id, top: 0, right: 0, bottom: 0, left: 0, [side]: by });
  const fill = (terrain: TerrainId, question: string) => {
    if (confirm(question)) send({ type: 'map:fill', sceneId: scene.id, terrain });
  };

  return (
    <>
      {!scene.imageUrl && (
        <EditSection title={t('scenes.mapSize')} meta={`${cols} × ${rows}`}>
          <div className="fields map-editor">
            {SIDES.map(({ side, labelKey, unit }) => (
              <div key={side} className="field-row map-editor__side">
                <span>{t(labelKey)}</span>
                <div className="button-row">
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => resize(side, -1)}
                    disabled={unit === 'row' ? rows <= 1 : cols <= 1}
                    aria-label={`- ${t(labelKey)}`}
                  >
                    −
                  </button>
                  <button
                    type="button"
                    className="btn btn--sm"
                    onClick={() => resize(side, 1)}
                    aria-label={`+ ${t(labelKey)}`}
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
            <p className="hint">{t('scenes.mapSizeHint')}</p>
          </div>
        </EditSection>
      )}
      <EditSection title={t('scenes.wallsTerrain')} open>
        <div className="map-editor">
          {scene.imageUrl && <p className="hint">{t('scenes.imageMapHint')}</p>}
          <div className="button-row">
            <button type="button" className="btn btn--sm" onClick={() => fill('rock', t('scenes.fillRockConfirm'))}>
              {t('scenes.fillRock')}
            </button>
            <button type="button" className="btn btn--sm" onClick={() => fill('none', t('scenes.clearTerrainConfirm'))}>
              {t('scenes.clearTerrain')}
            </button>
            <button
              type="button"
              className="btn btn--sm btn--danger"
              onClick={() => confirm(t('scenes.removeWallsConfirm')) && send({ type: 'map:clear-walls', sceneId: scene.id })}
            >
              {t('scenes.removeWalls')}
            </button>
          </div>
          <p className="hint">{t('scenes.toolsHelp')}</p>
        </div>
      </EditSection>
    </>
  );
}
