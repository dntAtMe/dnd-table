import type { CameraRect, CombatantView, User } from '@dnd/protocol';
import { gridGeometry, pointToCell, type EntryRef, type TerrainId } from '@dnd/rules';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { DiceTray } from '../components/DiceTray';
import { LanguageToggle } from '../components/LanguageToggle';
import { LogFeed, type LogFilter } from '../components/LogFeed';
import { DisplaysPanel, InviteCode, PartyList } from '../components/Panels';
import { RollView } from '../components/RollView';
import { ShortcutsModal } from '../components/ShortcutsModal';
import { SecretDoorToggle, TerrainPicker } from '../components/map/MapEditorPanel';
import { SceneEditCard } from '../components/map/SceneEditCard';
import { MapToolbar, type ToolOption } from '../components/map/MapToolbar';
import { MapView, type MapTool } from '../components/map/MapView';
import type { VisionPreview } from '../components/map/VisionLayer';
import { TokenActions } from '../components/map/TokenActions';
import { DEFAULT_TEMPLATE_SETTINGS, type TemplateSettings } from '../components/map/TemplateLayer';
import { TemplateCard, TemplateOptions } from '../components/map/TemplatePanel';
import { ScenesPanel } from '../components/ScenePanels';
import { AddTokenMenu } from '../components/TokenPanels';
import { VisionPreviewPicker, sheetDarkvision } from '../components/TokenVision';
import { CharacterCreator } from '../components/character/CharacterCreator';
import { CharacterPanel } from '../components/character/CharacterSheet';
import { CombatPanel } from '../components/combat/CombatPanel';
import { InitiativeStrip } from '../components/combat/InitiativeStrip';
import { tokenDecorations } from '../components/combat/TokenDecor';
import { LevelUp } from '../components/character/LevelUp';
import { AudioControl, AudioUnlockPrompt } from '../components/audio/AudioControls';
import { SoundboardPanel } from '../components/audio/SoundboardPanel';
import { useAmbientAudio, useAudioPrefs } from '../components/audio/useAmbientAudio';
import { HandoutsPanel, ShowcaseStatus } from '../components/handouts/HandoutsPanel';
import { ShowcaseOverlay, useHandoutNotice, usePlayerShowcase } from '../components/handouts/Showcase';
import { WikiPanel } from '../components/wiki/WikiPanel';
import { PageEntryBody } from '../components/wiki/PageEntryBody';
import { useWikiOpenRequest, useWikiSync, useWikiUnreadCount } from '../components/wiki/wikiStore';
import { registerEntryRenderer } from '../components/knowledge/renderers';
import { CompendiumView } from '../components/knowledge/CompendiumView';
import { useEntryHistory } from '../components/knowledge/history';
import { PopupLayer } from '../components/knowledge/PopupLayer';
import { RichText } from '../components/knowledge/RichText';
import { QuickSearch, useQuickSearchShortcut } from '../components/knowledge/QuickSearch';
import { useI18n, type MessageKey } from '../lib/i18n';
import { useGameSocket, type SocketStatus } from '../lib/useGameSocket';
import { useMediaQuery } from '../lib/useMediaQuery';
import { SceneTokensProvider } from '../lib/sceneTokens';
import { useStoredState } from '../lib/useStoredState';

const STATUS_KEY: Record<SocketStatus, MessageKey> = {
  connecting: 'status.connecting',
  open: 'status.open',
  reconnecting: 'status.reconnecting',
  failed: 'status.failed',
};

interface SectionProps {
  title: string;
  /** For a section that is the only one under a sidebar tab of the same name. */
  hideTitle?: boolean;
  /** Optional control aligned on the right side of the section header. */
  headerRight?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Which mobile tab shows this section. */
  tab?: Tab;
}

function Section({ title, hideTitle = false, headerRight, children, className = '', tab }: SectionProps) {
  return (
    <section className={`panel ${className}`} data-tab={tab} aria-label={hideTitle ? title : undefined}>
      {!hideTitle && (
        <div className="panel__head">
          <h2 className="panel__title">{title}</h2>
          {headerRight}
        </div>
      )}
      {children}
    </section>
  );
}

/** 'combat', 'handouts', 'compendium' and 'wiki' share the second phone tab with the sheet (see MobileSwitch). */
type Tab = 'map' | 'sheet' | 'combat' | 'handouts' | 'compendium' | 'wiki' | 'dice' | 'log' | 'party';

/** The GM sidebar's groups: what's in play, who's at the table, and sound. */
type SideTab = 'scenes' | 'party' | 'sound';
const SIDE_TABS: readonly SideTab[] = ['scenes', 'party', 'sound'];
const PANEL_STATES = ['open', 'closed'] as const;
type PanelState = (typeof PANEL_STATES)[number];

/** Center views other than the map. */
const CENTER_VIEWS = new Set<Tab>(['sheet', 'combat', 'handouts', 'compendium', 'wiki']);

function MapEmpty({ isGm }: { isGm: boolean }) {
  const { t } = useI18n();
  return (
    <div className="map-empty">
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <path d="M6 14 22 8l20 6 16-6v42l-16 6-20-6-16 6z" />
        <path d="M22 8v42M42 14v42" />
      </svg>
      <p>{isGm ? t('map.emptyGm') : t('map.emptyPlayer')}</p>
    </div>
  );
}

export function Campaign({ user }: { user: User }) {
  const { t } = useI18n();
  const { id = '' } = useParams();
  const { state, send } = useGameSocket(`campaign=${encodeURIComponent(id)}`);
  const [tab, setTab] = useState<Tab>('map');
  const compendiumHistory = useEntryHistory();
  const showInCompendium = useCallback(
    (ref: EntryRef) => {
      setTab('compendium');
      compendiumHistory.go(ref);
    },
    [compendiumHistory],
  );
  const [searching, setSearching] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const toggleSearch = useCallback(() => setSearching((s) => !s), []);
  useQuickSearchShortcut(toggleSearch);
  const [toast, setToast] = useState<string>();
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null);
  const [focusToken, setFocusToken] = useState<{ tokenId: string; seq: number } | null>(null);
  const [fitSeq, setFitSeq] = useState(0);
  const [tool, setTool] = useState<MapTool>('move');
  /** GM: playing (tokens, fog brush, areas) or editing the scene (walls, doors, terrain, settings). */
  const [mapMode, setMapMode] = useState<'play' | 'edit'>('play');
  const [brush, setBrush] = useState(3);
  const [terrain, setTerrain] = useState<TerrainId>('floor');
  const [secretDoors, setSecretDoors] = useState(false);
  const [templateSettings, setTemplateSettings] = useState<TemplateSettings>(DEFAULT_TEMPLATE_SETTINGS);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [levelingId, setLevelingId] = useState<string | null>(null);
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [sideTab, setSideTab] = useStoredState<SideTab>('gm-side-tab', 'scenes', SIDE_TABS);
  const [leftPrefGm, setLeftPrefGm] = useStoredState<PanelState>('rail-left-gm', 'open', PANEL_STATES);
  const [leftPrefPlayer, setLeftPrefPlayer] = useStoredState<PanelState>('rail-left-player', 'closed', PANEL_STATES);
  const [rightPref, setRightPref] = useStoredState<PanelState>('rail-right', 'open', PANEL_STATES);
  const [logFilter, setLogFilter] = useState<LogFilter>('all');
  const [unreadRightLog, setUnreadRightLog] = useState(false);
  const lastLogIdRef = useRef<number | null>(null);

  const playerTools = useMemo<ToolOption[]>(
    () => [
      { tool: 'move', label: t('map.tool.move'), shortcut: 'V' },
      { tool: 'ruler', label: t('map.tool.ruler'), shortcut: 'M' },
      { tool: 'ping', label: t('map.tool.ping'), shortcut: 'P' },
      { tool: 'template', label: t('map.tool.template'), shortcut: 'A' },
    ],
    [t],
  );
  const gmTools = useMemo<ToolOption[]>(
    () => [...playerTools, { tool: 'reveal', label: t('map.tool.reveal') }, { tool: 'hide', label: t('map.tool.hide') }],
    [playerTools, t],
  );
  const editTools = useMemo<ToolOption[]>(
    () => [
      { tool: 'move', label: t('map.tool.move') },
      { tool: 'wall', label: t('map.tool.wall'), group: true },
      { tool: 'door', label: t('map.tool.door') },
      { tool: 'terrain', label: t('map.tool.terrain') },
      { tool: 'erase', label: t('map.tool.erase') },
    ],
    [t],
  );

  const openSheet = useCallback((characterId: string) => {
    setSheetId(characterId);
    setTab('sheet');
  }, []);
  const leveling = state.characters.find((c) => c.id === levelingId);
  const viewRect = useRef<CameraRect | null>(null);
  const [followTable, setFollowTable] = useState(false);
  const { hello, scene } = state;
  const isLive = Boolean(scene && scene.id === state.activeSceneId);
  const tableFollows = followTable && isLive;
  const isGm = hello?.you.role === 'gm';

  const leftOpen = isGm ? leftPrefGm === 'open' : leftPrefPlayer === 'open';
  const setLeftOpen = useCallback(
    (open: boolean) => {
      const next: PanelState = open ? 'open' : 'closed';
      if (isGm) setLeftPrefGm(next);
      else setLeftPrefPlayer(next);
    },
    [isGm, setLeftPrefGm, setLeftPrefPlayer],
  );
  const rightOpen = rightPref === 'open';
  const setRightOpen = useCallback(
    (open: boolean) => {
      setRightPref(open ? 'open' : 'closed');
      if (open) setUnreadRightLog(false);
    },
    [setRightPref],
  );

  const switchMapMode = useCallback(
    (mode: 'play' | 'edit') => {
      setMapMode(mode);
      setTool(mode === 'edit' ? 'wall' : 'move');
      if (mode === 'edit') setLeftOpen(true);
    },
    [setLeftOpen],
  );

  // Subtle unread indicator on the right-rail button if new rolls/messages arrive while collapsed.
  useEffect(() => {
    const latestId = state.log.at(-1)?.id ?? null;
    if (lastLogIdRef.current === null) {
      lastLogIdRef.current = latestId;
      return;
    }
    if (latestId !== null && latestId !== lastLogIdRef.current) {
      lastLogIdRef.current = latestId;
      if (!rightOpen) setUnreadRightLog(true);
    }
  }, [state.log, rightOpen]);

  // While "table follows me" is on, stream the GM's view to table screens (throttled).
  const cameraTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastCameraSent = useRef(0);
  const sendCamera = useCallback(() => {
    const rect = viewRect.current;
    if (!rect || !scene) return;
    lastCameraSent.current = Date.now();
    send({ type: 'camera', sceneId: scene.id, rect });
  }, [scene, send]);
  const onViewChange = useCallback(
    (rect: CameraRect) => {
      viewRect.current = rect;
      if (!tableFollows) return;
      clearTimeout(cameraTimer.current);
      const wait = 150 - (Date.now() - lastCameraSent.current);
      if (wait <= 0) sendCamera();
      else cameraTimer.current = setTimeout(sendCamera, wait);
    },
    [tableFollows, sendCamera],
  );
  useEffect(() => {
    if (tableFollows) sendCamera();
  }, [tableFollows, sendCamera]);

  /** GM: whose eyes the map shows ("player:<userId>" or "token:<tokenId>"), or null for the GM's own view. */
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const darkvisionOf = useMemo(() => sheetDarkvision(state.characters), [state.characters]);
  const unreadHandouts = isGm ? 0 : state.handouts.filter((h) => h.unread).length;
  const [handoutNotice, dismissHandoutNotice] = useHandoutNotice(state.handouts, Boolean(hello) && !isGm);
  const [playerShowcase, closePlayerShowcase] = usePlayerShowcase(isGm ? null : state.showcase);
  const [audioPrefs, setAudioPrefs] = useAudioPrefs(isGm ? 'gm' : 'player');
  const ambient = useAmbientAudio({
    audio: state.audio,
    clockOffset: state.clockOffset,
    effect: state.effect,
    enabled: Boolean(hello) && audioPrefs.enabled,
    volume: audioPrefs.volume,
  });
  // Campaign wiki: publish pages to the wiki views and the knowledge base; follow "open this page" requests.
  useWikiSync({ campaignId: hello?.campaign.id ?? null, pages: state.wiki, isGm, userId: hello?.you.userId, members: state.members, send });
  const unreadWiki = useWikiUnreadCount();
  const wikiRequest = useWikiOpenRequest();
  // Campaign pages render with the wiki's own view in popups and the Compendium.
  useEffect(() => registerEntryRenderer('page', PageEntryBody), []);
  useEffect(() => {
    if (wikiRequest) setTab('wiki');
  }, [wikiRequest]);
  const selectedToken = scene?.tokens.find((t) => t.id === selectedTokenId) ?? null;
  const selectedTemplate = scene?.templates.find((t) => t.id === selectedTemplateId) ?? null;
  const canEditTemplate = Boolean(selectedTemplate && (isGm || selectedTemplate.ownerUserId === hello?.you.userId));
  const { combat } = state;
  const editingScene = isGm && mapMode === 'edit';
  const visionPreview = useMemo((): VisionPreview | null => {
    if (!isGm || !previewKey || !scene?.vision.enabled || editingScene) return null;
    const [kind, id = ''] = previewKey.split(':') as ['player' | 'token', string];
    if (kind === 'player' && state.members.some((m) => m.userId === id)) return { kind, userId: id, darkvision: darkvisionOf };
    if (kind === 'token' && scene.tokens.some((t) => t.id === id)) return { kind, tokenId: id, darkvision: darkvisionOf };
    return null;
  }, [isGm, previewKey, scene, editingScene, state.members, darkvisionOf]);
  const previewName =
    visionPreview?.kind === 'player'
      ? state.members.find((m) => m.userId === visionPreview.userId)?.name
      : visionPreview?.kind === 'token'
        ? scene?.tokens.find((t) => t.id === visionPreview.tokenId)?.name
        : undefined;
  /** Phone layout: the sidebar is a tab of its own, so scene editing happens on the map. */
  const phone = useMediaQuery('(max-width: 960px)');
  // Previewing a player shows other creatures' health as they'd see it (Bloodied, not HP bars).
  const previewPlayer = visionPreview?.kind === 'player' ? visionPreview.userId : null;
  const decorations = useMemo(
    () => tokenDecorations(combat, scene?.tokens ?? [], previewPlayer ? { isGm: false, userId: previewPlayer } : { isGm, userId: hello?.you.userId }),
    [combat, scene?.tokens, isGm, hello?.you.userId, previewPlayer],
  );
  const activeCombatant = combat?.combatants.find((c) => c.id === combat.activeId);
  const myTurn = Boolean(activeCombatant && !isGm && activeCombatant.ownerUserId === hello?.you.userId);

  const tokenForCombatant = useCallback(
    (c: CombatantView) =>
      scene?.tokens.find((t) => (c.tokenId !== null && t.id === c.tokenId) || (c.characterId !== null && t.characterId === c.characterId)),
    [scene?.tokens],
  );
  const activeToken = activeCombatant ? tokenForCombatant(activeCombatant) : undefined;

  const focusOnCombatant = useCallback(
    (c: CombatantView) => {
      const tok = tokenForCombatant(c);
      if (tok) {
        setSelectedTokenId(tok.id);
        setFocusToken((prev) => ({ tokenId: tok.id, seq: (prev?.seq ?? 0) + 1 }));
      } else {
        setTab('combat');
      }
    },
    [tokenForCombatant],
  );

  // Escape lets go of the selected token (closing its quick actions); for the GM, Delete/Backspace removes it.
  useEffect(() => {
    if (!selectedToken) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.closest('input, textarea, select, [contenteditable]')) return;
      if (isGm && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        send({ type: 'token:delete', tokenId: selectedToken.id });
      } else if (e.key === 'Escape') {
        setSelectedTokenId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isGm, selectedToken, send]);

  // Delete/Backspace removes the selected template (its owner or the GM); Escape lets go of it.
  useEffect(() => {
    if (!selectedTemplate) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && canEditTemplate) {
        e.preventDefault();
        send({ type: 'template:delete', templateId: selectedTemplate.id });
      } else if (e.key === 'Escape') {
        setSelectedTemplateId(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedTemplate, canEditTemplate, send]);

  // Global low-friction keyboard shortcuts for desktop flow.
  useEffect(() => {
    if (!hello) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (searching || shortcutsOpen) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable]')) return;

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (e.key === '[') {
        e.preventDefault();
        setLeftOpen(!leftOpen);
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        setRightOpen(!rightOpen);
        return;
      }
      const tabKeys: Record<string, Tab> = { '1': 'map', '2': 'sheet', '3': 'combat', '4': 'handouts', '5': 'compendium' };
      if (tabKeys[e.key]) {
        e.preventDefault();
        setTab(tabKeys[e.key]!);
        return;
      }
      if (!CENTER_VIEWS.has(tab) && scene) {
        const lower = e.key.toLowerCase();
        if (lower === 'f') {
          e.preventDefault();
          setFitSeq((s) => s + 1);
          return;
        }
        if (!editingScene) {
          if (lower === 'v') {
            e.preventDefault();
            setTool('move');
          } else if (lower === 'm') {
            e.preventDefault();
            setTool('ruler');
          } else if (lower === 'p') {
            e.preventDefault();
            setTool('ping');
          } else if (lower === 'a') {
            e.preventDefault();
            setTool('template');
          }
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hello, searching, shortcutsOpen, leftOpen, rightOpen, setLeftOpen, setRightOpen, tab, scene, editingScene]);

  /** Cell at the centre of what the GM is looking at, for dropping new tokens. */
  const viewCentreCell = () => {
    if (!scene) return { col: 0, row: 0 };
    const r = viewRect.current ?? { x: 0, y: 0, w: scene.width, h: scene.height };
    const geo = gridGeometry(scene.grid, scene.width, scene.height);
    const centre = pointToCell(geo, scene.grid.size, r.x + r.w / 2, r.y + r.h / 2);
    // Spiral outwards to the nearest cell no token covers, so new tokens don't stack.
    const taken = (c: number, rr: number) =>
      scene.tokens.some((t) => c >= t.col && c < t.col + t.size && rr >= t.row && rr < t.row + t.size);
    for (let ring = 0; ring < 20; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== ring) continue;
          const col = centre.col + dc;
          const row = centre.row + dr;
          if (col >= 0 && row >= 0 && col < geo.cols && row < geo.rows && !taken(col, row)) return { col, row };
        }
      }
    }
    return centre;
  };

  useEffect(() => {
    if (!state.error) return;
    setToast(state.error.message);
    const timer = setTimeout(() => setToast(undefined), 4000);
    return () => clearTimeout(timer);
  }, [state.error]);

  useEffect(() => {
    if (hello) document.title = `${hello.campaign.name} · dnd-table`;
  }, [hello]);

  if (state.failure) {
    return (
      <div className="centered">
        <div className="card stack">
          <h2>{t('nav.cantOpenCampaign')}</h2>
          <p className="muted">{state.failure.reason || t('nav.notMember')}</p>
          <Link to="/" className="btn">
            {t('nav.backToCampaigns')}
          </Link>
        </div>
      </div>
    );
  }

  if (!hello) return <div className="page-loading">{t(STATUS_KEY[state.status])}</div>;

  const online = state.members.filter((m) => m.online).length;
  const hasInitStrip = Boolean(combat && combat.combatants.length > 0);
  const inCenter = CENTER_VIEWS.has(tab);

  return (
    <div
      className={`campaign campaign--${isGm ? 'gm' : 'player'}`}
      data-active-tab={tab}
      data-left-open={leftOpen ? 'true' : 'false'}
      data-right-open={rightOpen ? 'true' : 'false'}
    >
      <header className="topbar">
        <div className="topbar__left">
          <Link to="/" className="topbar__back" aria-label={t('nav.allCampaigns')} title={t('nav.allCampaigns')}>
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12.5 5 7.5 10l5 5" />
            </svg>
          </Link>
          <h1 className="topbar__title">{hello.campaign.name}</h1>
          <span className={`badge ${isGm ? 'badge--gm' : ''}`}>{isGm ? t('common.gm') : t('common.player')}</span>
        </div>

        <nav className="topbar__nav" role="tablist" aria-label={t('nav.mainView')}>
          <button type="button" role="tab" aria-selected={!inCenter} className={!inCenter ? 'is-active' : ''} onClick={() => setTab('map')}>
            {t('nav.map')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'sheet'} className={tab === 'sheet' ? 'is-active' : ''} onClick={() => setTab('sheet')}>
            {isGm ? t('nav.characters') : t('nav.character')}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'combat'} className={tab === 'combat' ? 'is-active' : ''} onClick={() => setTab('combat')}>
            {t('nav.combat')}
            {combat && <span className="center-switch__live" aria-label="in progress" />}
          </button>
          <button type="button" role="tab" aria-selected={tab === 'handouts'} className={tab === 'handouts' ? 'is-active' : ''} onClick={() => setTab('handouts')}>
            {t('nav.handouts')}
            {unreadHandouts > 0 && <span className="center-switch__unread">{unreadHandouts}</span>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'compendium' || tab === 'wiki'}
            className={tab === 'compendium' || tab === 'wiki' ? 'is-active' : ''}
            onClick={() => setTab(tab === 'wiki' ? 'wiki' : 'compendium')}
          >
            {t('nav.compendium')}
            {unreadWiki > 0 && <span className="center-switch__unread">{unreadWiki}</span>}
          </button>
        </nav>

        <div className="topbar__right">
          <button
            type="button"
            className="topbar__search"
            onClick={() => setSearching(true)}
            aria-label={t('nav.searchCompendium')}
            title={t('nav.searchCompendiumShortcut')}
          >
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="m13 13 4.5 4.5" />
            </svg>
            <span className="topbar__search-text">{t('nav.search')}</span>
            <kbd className="topbar__kbd">⌘K</kbd>
          </button>

          <AudioControl
            audio={state.audio}
            prefs={audioPrefs}
            setPrefs={setAudioPrefs}
            unlock={ambient.unlock}
            label={isGm ? t('nav.audioGm') : t('nav.audioPlayer')}
          />

          <LanguageToggle />

          <button
            type="button"
            className="topbar__icon-btn topbar__desktop-only"
            onClick={() => setShortcutsOpen(true)}
            aria-label={t('nav.shortcuts')}
            title={t('nav.shortcutsTitle')}
          >
            <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="10" cy="10" r="7.5" />
              <path d="M8.2 7.8a2 2 0 0 1 3.7 1c0 1.3-1.9 1.6-1.9 2.9" />
              <circle cx="10" cy="14.3" r="0.7" fill="currentColor" stroke="none" />
            </svg>
          </button>

          <div className="topbar__rails topbar__desktop-only" role="group" aria-label={t('nav.toggleLeftGm')}>
            <button
              type="button"
              className={`topbar__icon-btn${leftOpen ? ' is-active' : ''}`}
              onClick={() => setLeftOpen(!leftOpen)}
              aria-pressed={leftOpen}
              aria-label={isGm ? t('nav.toggleLeftGm') : t('nav.toggleLeftPlayer')}
              title={isGm ? t('nav.toggleLeftGmTitle') : t('nav.toggleLeftPlayerTitle', { count: online })}
            >
              <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
                <path d="M7.5 3.5v13" />
              </svg>
            </button>
            <button
              type="button"
              className={`topbar__icon-btn${rightOpen ? ' is-active' : ''}`}
              onClick={() => setRightOpen(!rightOpen)}
              aria-pressed={rightOpen}
              aria-label={t('nav.toggleRight')}
              title={t('nav.toggleRightTitle')}
            >
              <svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
                <path d="M12.5 3.5v13" />
              </svg>
              {unreadRightLog && !rightOpen && <span className="topbar__dot" />}
            </button>
          </div>

          <span className={`status status--${state.status}`}>
            <span className="status__dot" aria-hidden="true" />
            {t(STATUS_KEY[state.status])}
          </span>
          <span className="muted topbar__user">{user.displayName}</span>
        </div>
      </header>

      <SceneTokensProvider tokens={scene?.tokens ?? []} send={send}>
      <div className="campaign__grid">
        <aside className="campaign__side" data-tab="party">
          {editingScene && !phone && state.scene ? (
            <SceneEditCard variant="panel" scene={state.scene} isLive={isLive} send={send} onDone={() => switchMapMode('play')} />
          ) : isGm ? (
            <>
              <SideTabs value={sideTab} onChange={setSideTab} online={online} playing={state.audio.layers.some((l) => l.playing)} />
              <div className="side-pane" hidden={sideTab !== 'scenes'}>
                <Section title={t('nav.scenes')} hideTitle>
                  <ScenesPanel
                    campaignId={hello.campaign.id}
                    scenes={state.scenes}
                    activeSceneId={state.activeSceneId}
                    openSceneId={state.scene?.id ?? null}
                    send={send}
                  />
                </Section>
              </div>
              <div className="side-pane" hidden={sideTab !== 'party'}>
                <Section title={t('party.onlineTitle', { count: online })}>
                  <PartyList members={state.members} />
                </Section>
                {hello.campaign.inviteCode && (
                  <Section title={t('party.invitePlayers')}>
                    <InviteCode code={hello.campaign.inviteCode} />
                    <p className="hint">{t('party.inviteHint')}</p>
                  </Section>
                )}
                <Section title={t('displays.title')}>
                  <DisplaysPanel campaignId={hello.campaign.id} displays={state.displays} />
                </Section>
              </div>
              <div className="side-pane" hidden={sideTab !== 'sound'}>
                <Section title={t('nav.sound')} hideTitle>
                  <SoundboardPanel campaignId={hello.campaign.id} tracks={state.tracks} audio={state.audio} send={send} />
                </Section>
              </div>
            </>
          ) : (
            <>
              <Section title={t('party.onlineTitle', { count: online })}>
                <PartyList members={state.members} />
              </Section>
            </>
          )}
        </aside>

        <div className="campaign__center">
        <main className="campaign__map" data-tab="map">
          {scene ? (
            <MapView
              scene={scene}
              isGm={isGm}
              userId={hello.you.userId}
              selectedTokenId={selectedTokenId}
              onSelectToken={setSelectedTokenId}
              onMoveToken={(tokenId, col, row) => send({ type: 'token:move', tokenId, col, row })}
              onViewChange={onViewChange}
              tool={tool}
              brush={brush}
              onPaintFog={(cells, reveal) => send({ type: 'fog:paint', sceneId: scene.id, cells, reveal })}
              pings={state.pings}
              onPing={(x, y) => send({ type: 'ping', sceneId: scene.id, x, y })}
              terrain={terrain}
              secretDoors={secretDoors}
              onMapEdit={send}
              decorations={decorations}
              visionPreview={visionPreview}
              templateTool={templateSettings}
              selectedTemplateId={selectedTemplateId}
              onSelectTemplate={setSelectedTemplateId}
              onTemplate={send}
              bottomInset={hasInitStrip ? 68 : 0}
              focusToken={focusToken}
              fitSeq={fitSeq}
              onCenterActive={
                activeToken
                  ? () => setFocusToken((prev) => ({ tokenId: activeToken.id, seq: (prev?.seq ?? 0) + 1 }))
                  : undefined
              }
              tokenPopup={(token) => (
                <TokenActions
                  token={token}
                  combat={combat}
                  characters={state.characters}
                  members={state.members}
                  isGm={isGm}
                  userId={hello.you.userId}
                  send={send}
                  onClose={() => setSelectedTokenId(null)}
                  onOpenSheet={openSheet}
                />
              )}
            >
              <MapToolbar
                tools={!isGm ? playerTools : editingScene ? editTools : scene.fogEnabled ? gmTools : playerTools}
                tool={tool}
                onTool={setTool}
                brush={brush}
                onBrush={setBrush}
                lead={
                  isGm && (
                    <div className="segmented map-mode" role="radiogroup" aria-label={t('map.editScene')}>
                      <button type="button" role="radio" aria-checked={!editingScene} className={editingScene ? '' : 'is-active'} onClick={() => switchMapMode('play')}>
                        {t('map.play')}
                      </button>
                      <button type="button" role="radio" aria-checked={editingScene} className={editingScene ? 'is-active' : ''} onClick={() => switchMapMode('edit')} title={t('map.editSceneHint')}>
                        {t('map.editScene')}
                      </button>
                    </div>
                  )
                }
              >
                {editingScene && tool === 'terrain' && <TerrainPicker value={terrain} onChange={setTerrain} />}
                {editingScene && tool === 'door' && <SecretDoorToggle secret={secretDoors} onChange={setSecretDoors} />}
                {isGm && !editingScene && scene.vision.enabled && (
                  <VisionPreviewPicker members={state.members} tokens={scene.tokens} value={visionPreview ? previewKey : null} onChange={setPreviewKey} />
                )}
                {tool === 'template' && (
                  <TemplateOptions
                    value={templateSettings}
                    onChange={setTemplateSettings}
                    isGm={isGm}
                    onClear={scene.templates.length ? () => send({ type: 'template:clear', sceneId: scene.id }) : undefined}
                  />
                )}
                {isGm && !editingScene && <AddTokenMenu scene={scene} members={state.members} characters={state.characters} at={viewCentreCell} send={send} />}
                {isGm && !editingScene && isLive && state.displays.length > 0 && (
                  <button
                    type="button"
                    className={`toggle toggle--sm${followTable ? ' toggle--on' : ''}`}
                    onClick={() => setFollowTable((f) => !f)}
                    aria-pressed={followTable}
                    title={t('map.tableFollowsTitle')}
                  >
                    {t('map.tableFollows')}
                  </button>
                )}
              </MapToolbar>
              {editingScene && phone && (
                <SceneEditCard variant="sheet" scene={scene} isLive={isLive} send={send} onDone={() => switchMapMode('play')} />
              )}
              {selectedTemplate && (
                <TemplateCard
                  key={selectedTemplate.id}
                  template={selectedTemplate}
                  scene={scene}
                  isGm={isGm}
                  canEdit={canEditTemplate}
                  send={send}
                  onClose={() => setSelectedTemplateId(null)}
                />
              )}
            </MapView>
          ) : (
            <MapEmpty isGm={isGm} />
          )}
          {hasInitStrip && combat && (
            <div className="map-initiative">
              <InitiativeStrip
                combat={combat}
                onOpen={() => setTab('combat')}
                onSelectCombatant={focusOnCombatant}
                action={
                  isGm || myTurn ? (
                    <button type="button" className="btn btn--sm btn--primary" onClick={() => send({ type: 'combat:turn', dir: 'next' })}>
                      {isGm ? (combat.activeId ? t('combat.next') : t('combat.start')) : t('token.endTurn')}
                    </button>
                  ) : undefined
                }
              />
            </div>
          )}
          {visionPreview ? (
            <div className="map-banner map-banner--preview" role="status">
              <span>
                {visionPreview.kind === 'player'
                  ? t('map.bannerPreviewPlayer', { name: previewName ?? '' })
                  : t('map.bannerPreviewToken', { name: previewName ?? '' })}
              </span>
              <button type="button" className="btn btn--sm" onClick={() => setPreviewKey(null)}>
                {t('map.gmView')}
              </button>
            </div>
          ) : isGm && state.scene && state.scene.id !== state.activeSceneId && (
            <div className="map-banner">
              <span>{t('map.bannerPreparing')}</span>
              <button type="button" className="btn btn--sm btn--primary" onClick={() => send({ type: 'scene:activate', sceneId: state.scene!.id })}>
                {t('map.bannerShowPlayers')}
              </button>
            </div>
          )}
          {isGm && state.showcase && <ShowcaseStatus showcase={state.showcase} send={send} className="showcase-status--map" />}
        </main>
        <section className="campaign__sheet" data-tab="sheet">
          <MobileSwitch tab={tab} setTab={setTab} live={Boolean(combat)} unread={unreadHandouts} />
          {creating ? (
            <CharacterCreator send={send} onDone={() => setCreating(false)} />
          ) : leveling ? (
            <LevelUp key={leveling.id} record={leveling} send={send} onDone={() => setLevelingId(null)} />
          ) : (
            <CharacterPanel
              characters={state.characters}
              members={state.members}
              userId={hello.you.userId}
              isGm={isGm}
              send={send}
              onCreate={() => setCreating(true)}
              onLevelUp={(record) => setLevelingId(record.id)}
              selectedId={sheetId}
              onSelect={setSheetId}
            />
          )}
        </section>
        <section className="campaign__combat" data-tab="combat">
          <MobileSwitch tab={tab} setTab={setTab} live={Boolean(combat)} unread={unreadHandouts} />
          <CombatPanel combat={combat} isGm={isGm} userId={hello.you.userId} characters={state.characters} scene={scene} send={send} />
        </section>
        <section className="campaign__handouts" data-tab="handouts">
          <MobileSwitch tab={tab} setTab={setTab} live={Boolean(combat)} unread={unreadHandouts} />
          <HandoutsPanel
            campaignId={hello.campaign.id}
            handouts={state.handouts}
            members={state.members}
            isGm={isGm}
            showcase={state.showcase}
            active={tab === 'handouts'}
            send={send}
          />
        </section>
        <section className="campaign__compendium" data-tab="compendium">
          <MobileSwitch tab={tab} setTab={setTab} live={Boolean(combat)} unread={unreadHandouts} />
          <KnowledgeModes tab={tab} setTab={setTab} unreadWiki={unreadWiki} />
          <CompendiumView history={compendiumHistory} />
        </section>
        <section className="campaign__wiki" data-tab="wiki">
          <MobileSwitch tab={tab} setTab={setTab} live={Boolean(combat)} unread={unreadHandouts} />
          <KnowledgeModes tab={tab} setTab={setTab} unreadWiki={unreadWiki} />
          <WikiPanel active={tab === 'wiki'} />
        </section>
        </div>

        <div className="campaign__right">
          <Section title={t('dice.title')} className="campaign__dice" tab="dice">
            <DiceTray isGm={isGm} disabled={state.status !== 'open'} onRoll={send} />
            <div className="campaign__last">
              <LastRoll state={state} userId={hello.you.userId} />
            </div>
          </Section>

          <Section
            title={t('log.title')}
            className="campaign__log"
            tab="log"
            headerRight={
              <div className="log-filter" role="tablist" aria-label={t('log.filterLabel')}>
                {(['all', 'roll', 'chat'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    role="tab"
                    aria-selected={logFilter === f}
                    className={logFilter === f ? 'is-active' : ''}
                    onClick={() => setLogFilter(f)}
                  >
                    {f === 'all' ? t('log.all') : f === 'roll' ? t('log.rolls') : t('log.chat')}
                  </button>
                ))}
              </div>
            }
          >
            <LogFeed log={state.log} myUserId={hello.you.userId} isGm={isGm} filter={logFilter} onSend={send} />
          </Section>
        </div>
      </div>
      </SceneTokensProvider>

      <nav className="tabbar" aria-label={t('nav.mainView')}>
        {(['map', 'sheet', 'dice', 'log', 'party'] as const).map((tabId) => {
          const active = tab === tabId || (tabId === 'sheet' && inCenter);
          const label =
            tabId === 'party'
              ? isGm
                ? t('nav.manage')
                : t('nav.party')
              : tabId === 'sheet'
                ? isGm
                  ? t('nav.play')
                  : t('nav.sheet')
                : tabId === 'map'
                  ? t('nav.map')
                  : tabId === 'dice'
                    ? t('nav.dice')
                    : t('nav.log');
          const targetTab = tabId === 'sheet' ? (inCenter ? tab : 'sheet') : tabId;
          return (
            <button
              key={tabId}
              type="button"
              className={active ? 'is-active' : ''}
              onClick={() => setTab(targetTab)}
            >
              <span className="tabbar__icon">
                <TabIcon tab={tabId} />
                {tabId === 'sheet' &&
                  (combat ? (
                    <span className="tabbar__live" aria-label="combat in progress" />
                  ) : unreadHandouts > 0 || unreadWiki > 0 ? (
                    <span className="tabbar__dot" aria-label="unread" />
                  ) : null)}
              </span>
              <span className="tabbar__label">{label}</span>
            </button>
          );
        })}
      </nav>

      {ambient.blocked && <AudioUnlockPrompt onUnlock={ambient.unlock} />}

      <PopupLayer onShow={showInCompendium} />
      {searching && <QuickSearch onClose={() => setSearching(false)} />}
      {shortcutsOpen && <ShortcutsModal isGm={isGm} onClose={() => setShortcutsOpen(false)} />}

      {playerShowcase && <ShowcaseOverlay showcase={playerShowcase} onClose={closePlayerShowcase} />}

      {handoutNotice && tab !== 'handouts' && (
        <div className="handout-notice" role="status">
          <span className="handout-notice__text">
            <span>{handoutNotice.updated ? t('handouts.noticeUpdated') : t('handouts.noticeNew')}</span>
            {handoutNotice.title}
          </span>
          <button
            type="button"
            className="btn btn--sm btn--primary"
            onClick={() => {
              setTab('handouts');
              dismissHandoutNotice();
            }}
          >
            {t('common.open')}
          </button>
          <button type="button" className="btn btn--sm btn--ghost" onClick={dismissHandoutNotice} aria-label={t('common.dismiss')}>
            ✕
          </button>
        </div>
      )}

      {toast && (
        <div className="toast" role="alert">
          {toast}
        </div>
      )}
    </div>
  );
}

function TabIcon({ tab }: { tab: 'map' | 'sheet' | 'dice' | 'log' | 'party' }) {
  const icons: Record<typeof tab, ReactNode> = {
    map: (
      <>
        <path d="M3 6 7.5 4l5 2L17 4v10l-4.5 2-5-2L3 16z" />
        <path d="M7.5 4v10M12.5 6v10" />
      </>
    ),
    sheet: (
      <>
        <rect x="4" y="3" width="12" height="14" rx="2" />
        <path d="M7.5 7.5h5M7.5 10.5h5M7.5 13.5h3" />
      </>
    ),
    dice: (
      <>
        <path d="M10 2.5 17 6.5v7L10 17.5 3 13.5v-7z" />
        <path d="M10 2.5v15M3 6.5l14 7M17 6.5l-14 7" opacity="0.45" />
      </>
    ),
    log: <path d="M4 5.5A2 2 0 0 1 6 3.5h8a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H8.5L5 17v-2.5H6a2 2 0 0 1-2-2z" />,
    party: (
      <>
        <circle cx="8" cy="7.5" r="2.5" />
        <path d="M3.5 15.5a4.5 4.5 0 0 1 9 0" />
        <circle cx="14" cy="8.5" r="2" />
        <path d="M13 15.5a3.5 3.5 0 0 1 3.8-3" />
      </>
    ),
  };
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {icons[tab]}
    </svg>
  );
}

function SideTabs({ value, onChange, online, playing }: { value: SideTab; onChange: (t: SideTab) => void; online: number; playing: boolean }) {
  const { t } = useI18n();
  const tab = (side: SideTab, label: ReactNode) => (
    <button type="button" role="tab" aria-selected={value === side} className={value === side ? 'is-active' : ''} onClick={() => onChange(side)}>
      {label}
    </button>
  );
  return (
    <div className="segmented segmented--full side-tabs" role="tablist" aria-label={t('nav.manage')}>
      {tab('scenes', t('nav.scenes'))}
      {tab('party', <>{t('nav.party')} <span className="side-tabs__count">{online}</span></>)}
      {tab('sound', <>{t('nav.sound')}{playing && <span className="side-tabs__playing" />}</>)}
    </div>
  );
}

/** Phones: the sheet, the combat tracker, handouts and the compendium share a tab, with this switch at the top. */
function MobileSwitch({ tab, setTab, live, unread }: { tab: Tab; setTab: (t: Tab) => void; live: boolean; unread: number }) {
  const { t } = useI18n();
  const unreadWiki = useWikiUnreadCount();
  return (
    <div className="segmented segmented--full mobile-switch" role="tablist" aria-label={t('nav.mainView')}>
      <button type="button" role="tab" aria-selected={tab === 'sheet'} className={tab === 'sheet' ? 'is-active' : ''} onClick={() => setTab('sheet')}>
        {t('nav.sheet')}
      </button>
      <button type="button" role="tab" aria-selected={tab === 'combat'} className={tab === 'combat' ? 'is-active' : ''} onClick={() => setTab('combat')}>
        {t('nav.combat')}
        {live && <span className="center-switch__live" />}
      </button>
      <button type="button" role="tab" aria-selected={tab === 'handouts'} className={tab === 'handouts' ? 'is-active' : ''} onClick={() => setTab('handouts')}>
        {t('nav.handouts')}
        {unread > 0 && <span className="center-switch__unread">{unread}</span>}
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={tab === 'compendium' || tab === 'wiki'}
        aria-label={t('nav.compendium')}
        title={t('nav.compendium')}
        className={`mobile-switch__icon${tab === 'compendium' || tab === 'wiki' ? ' is-active' : ''}`}
        onClick={() => setTab(tab === 'wiki' ? 'wiki' : 'compendium')}
      >
        <BookIcon />
        {unreadWiki > 0 && <span className="center-switch__live" aria-hidden="true" />}
      </button>
    </div>
  );
}

/** The Compendium's two modes: searching rules and visible pages, or managing the campaign wiki. */
function KnowledgeModes({ tab, setTab, unreadWiki }: { tab: Tab; setTab: (t: Tab) => void; unreadWiki: number }) {
  const { t } = useI18n();
  return (
    <div className="segmented knowledge-modes" role="tablist" aria-label={t('nav.compendium')}>
      <button type="button" role="tab" aria-selected={tab === 'compendium'} className={tab === 'compendium' ? 'is-active' : ''} onClick={() => setTab('compendium')}>
        {t('compendium.search')}
      </button>
      <button type="button" role="tab" aria-selected={tab === 'wiki'} className={tab === 'wiki' ? 'is-active' : ''} onClick={() => setTab('wiki')}>
        {t('nav.wiki')}
        {unreadWiki > 0 && <span className="center-switch__unread">{unreadWiki}</span>}
      </button>
    </div>
  );
}

function BookIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 5.5C8.2 4 5.6 3.6 2.5 4v11.5c3.1-.4 5.7 0 7.5 1.5 1.8-1.5 4.4-1.9 7.5-1.5V4c-3.1-.4-5.7 0-7.5 1.5Z" />
      <path d="M10 5.5V17" />
    </svg>
  );
}

/** On phones the log lives on another tab, so show your latest roll right under the tray. */
function LastRoll({ state, userId }: { state: ReturnType<typeof useGameSocket>['state']; userId?: string }) {
  const { t } = useI18n();
  const last = [...state.log].reverse().find((e) => e.kind === 'roll' && e.author.userId === userId);
  if (!last || last.kind !== 'roll') return null;
  return (
    <div className="last-roll" key={last.id}>
      <div className="last-roll__head">
        <span>{t('dice.yourLastRoll')}</span>
        {last.label && (
          <span className="entry__label">
            <RichText text={last.label} inline />
          </span>
        )}
        <span className="entry__expr">{last.roll.expression}</span>
      </div>
      <RollView roll={last.roll} />
    </div>
  );
}
