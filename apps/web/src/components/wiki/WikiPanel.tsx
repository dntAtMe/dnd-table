import { WIKI_CATEGORIES, type WikiCategory } from '@dnd/protocol';
import { normalize } from '@dnd/rules';
import { useEffect, useMemo, useState } from 'react';
import { useI18n } from '../../lib/i18n';
import { WikiEditor } from './WikiEditor';
import { WikiPageView, audienceLabel } from './WikiPageView';
import { findPageByName, isPageNew, markWikiSeen, useWiki, useWikiOpenRequest, type WikiPage } from './wikiStore';
import './wiki.css';

/** Open requests already acted on, so a panel that mounts later doesn't replay an old one. */
let handledRequest = 0;

/**
 * The campaign wiki: pages grouped by category with a filter box, the page being read (links and
 * backlinks move between pages) and, for the GM, the editor. Reads everything from the wiki store,
 * so it can be dropped into any view.
 */
export function WikiPanel({ active = true }: { /** Whether it is on screen; pages only count as seen while it is. */ active?: boolean }) {
  const { t, dnd } = useI18n();
  const wiki = useWiki();
  const { pages, isGm, members } = wiki;
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<WikiCategory | null>(null);
  const request = useWikiOpenRequest();

  const current = selected ? pages.find((p) => p.id === selected) : undefined;

  const go = (pageId: string, edit = false) => {
    if (selected && selected !== pageId) setHistory((h) => [...h.slice(-30), selected]);
    setSelected(pageId);
    setCreating(null);
    setEditing(edit);
  };
  const back = () => {
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setSelected(prev ?? null);
    setEditing(false);
  };
  const close = () => {
    setSelected(null);
    setCreating(null);
    setEditing(false);
    setHistory([]);
  };

  useEffect(() => {
    if (!request || request.nonce <= handledRequest) return;
    handledRequest = request.nonce;
    go(request.pageId, request.edit && isGm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  // A page that was deleted or unshared while open.
  useEffect(() => {
    if (selected && !current) {
      setSelected(null);
      setEditing(false);
    }
  }, [selected, current]);

  useEffect(() => {
    if (active && current) markWikiSeen(current);
  }, [active, current]);

  const haystacks = useMemo(
    () => new Map(pages.map((p) => [p.id, normalize([p.title, ...p.aliases, ...p.tags, dnd.wikiCategory(p.category), p.body].join(' '))])),
    [pages, dnd],
  );
  const tokens = normalize(query).split(' ').filter(Boolean);
  const filtered = pages.filter((p) => (!category || p.category === category) && tokens.every((tk) => haystacks.get(p.id)!.includes(tk)));
  const byTitle = (a: WikiPage, b: WikiPage) => a.title.localeCompare(b.title, undefined, { numeric: true, sensitivity: 'base' });
  const groups = WIKI_CATEGORIES.map((c) => [c, filtered.filter((p) => p.category === c).sort(byTitle)] as const).filter(([, list]) => list.length > 0);
  const present = WIKI_CATEGORIES.filter((c) => pages.some((p) => p.category === c));
  const exact = query.trim() ? findPageByName(query, pages) : undefined;
  const open = Boolean(current || creating !== null);

  return (
    <div className={`wiki${open ? ' wiki--open' : ''}`}>
      <div className="wiki__side">
        <div className="wiki__head">
          <h2>{t('wiki.title')}</h2>
          {isGm && (
            <button type="button" className="btn btn--sm btn--primary" onClick={() => setCreating('')}>
              {t('wiki.newPage')}
            </button>
          )}
        </div>
        {pages.length > 0 && (
          <input type="search" className="wiki__search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('wiki.filterPlaceholder')} aria-label={t('wiki.filterPlaceholder')} />
        )}
        {present.length > 1 && (
          <div className="chips wiki__cats" role="group" aria-label={t('wiki.categoryLabel')}>
            <button type="button" className={`chip${category === null ? ' chip--on' : ''}`} aria-pressed={category === null} onClick={() => setCategory(null)}>
              {t('common.all')}
            </button>
            {present.map((c) => (
              <button key={c} type="button" className={`chip${category === c ? ' chip--on' : ''}`} aria-pressed={category === c} onClick={() => setCategory(category === c ? null : c)}>
                {dnd.wikiCategory(c)}
              </button>
            ))}
          </div>
        )}

        {pages.length === 0 ? (
          <p className="hint">{isGm ? t('wiki.emptyGm') : t('wiki.emptyPlayer')}</p>
        ) : (
          <nav className="wiki__groups" aria-label={t('wiki.title')}>
            {groups.map(([c, list]) => (
              <section key={c} className="wiki__group">
                <h3 className="wiki__group-title">
                  {dnd.wikiCategory(c)} <span className="muted">{list.length}</span>
                </h3>
                <ul className="wiki__list">
                  {list.map((p) => (
                    <li key={p.id}>
                      <PageItem page={p} active={p.id === selected} isNew={isPageNew(p, wiki)} audience={isGm ? audienceLabel(p, members, t) : undefined} onOpen={() => go(p.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {groups.length === 0 && <p className="hint">{t('wiki.noMatch')}</p>}
          </nav>
        )}
        {isGm && query.trim() && !exact && (
          <button type="button" className="btn btn--sm wiki__create-from-search" onClick={() => setCreating(query.trim())}>
            {t('wiki.createFromSearch', { title: query.trim() })}
          </button>
        )}
      </div>

      <div className="wiki__main">
        {creating !== null ? (
          <>
            <button type="button" className="btn btn--ghost btn--sm wiki__back" onClick={close}>
              {t('wiki.allPages')}
            </button>
            <WikiEditor key={`new:${creating}`} initialTitle={creating} onClose={() => setCreating(null)} />
          </>
        ) : current ? (
          <>
            <div className="wiki__nav">
              <button type="button" className="btn btn--ghost btn--sm wiki__back" onClick={close}>
                {t('wiki.allPages')}
              </button>
              {history.length > 0 && !editing && (
                <button type="button" className="btn btn--ghost btn--sm" onClick={back}>
                  ← {t('common.back')}
                </button>
              )}
            </div>
            {editing && isGm ? (
              <WikiEditor key={current.id} page={current} onClose={() => setEditing(false)} />
            ) : (
              <WikiPageView
                key={current.id}
                page={current}
                onNavigate={(id) => go(id)}
                onEdit={isGm ? () => setEditing(true) : undefined}
                onTag={(tag) => {
                  setQuery(tag);
                  setCategory(null);
                }}
              />
            )}
          </>
        ) : (
          pages.length > 0 && <p className="hint wiki__placeholder">{t('wiki.choosePrompt')}</p>
        )}
      </div>
    </div>
  );
}

function PageItem({ page, active, isNew, audience, onOpen }: { page: WikiPage; active: boolean; isNew: boolean; audience?: string; onOpen: () => void }) {
  return (
    <button type="button" className={`wiki-item${active ? ' is-active' : ''}`} onClick={onOpen} aria-current={active ? 'page' : undefined}>
      {page.imageUrl ? <img src={page.imageUrl} alt="" className="wiki-item__thumb" /> : <span className={`wiki-item__thumb wiki-item__thumb--${page.category}`} aria-hidden="true" />}
      <span className="wiki-item__body">
        <span className="wiki-item__title">{page.title}</span>
        {(audience || page.aliases.length > 0) && (
          <span className="wiki-item__meta">
            {audience && <span className={`badge${page.audience === 'gm' ? ' badge--gm' : ''}`}>{audience}</span>}
            {page.aliases.length > 0 && <span className="wiki-item__aliases">{page.aliases.join(', ')}</span>}
          </span>
        )}
      </span>
      {isNew && <span className="wiki-item__new" aria-label="new or updated" />}
    </button>
  );
}
