import { HANDOUT_TEXT_MAX, type ClientMessage, type HandoutAudience, type HandoutView, type Member, type Showcase } from '@dnd/protocol';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { errorMessage } from '../../lib/api';
import { useI18n, type Locale, type MessageKey } from '../../lib/i18n';
import { IMAGE_ACCEPT, uploadFile } from '../../lib/uploads';
import { HandoutText } from './HandoutText';
import './handouts.css';

type Send = (msg: ClientMessage) => void;

interface HandoutsPanelProps {
  campaignId: string;
  handouts: HandoutView[];
  members: Member[];
  isGm: boolean;
  showcase: Showcase | null;
  /** Whether the view is on screen; players' handouts only count as read while it is. */
  active: boolean;
  send: Send;
}

/** The Handouts view: an authoring desk for the GM, a journal for players. */
export function HandoutsPanel(props: HandoutsPanelProps) {
  return props.isGm ? <HandoutDesk {...props} /> : <HandoutJournal handouts={props.handouts} active={props.active} send={props.send} />;
}

function formatDate(iso: string | null, locale: Locale): string {
  if (!iso) return '';
  const d = new Date(iso);
  const loc = locale === 'pl' ? 'pl-PL' : undefined;
  const sameDay = d.toDateString() === new Date().toDateString();
  return sameDay ? d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString(loc);
}

function audienceLabel(h: HandoutView, players: Member[], t: (key: MessageKey) => string): string {
  if (h.audience === 'all') return t('common.everyone');
  if (h.audience === 'players') {
    const names = players.filter((p) => h.userIds?.includes(p.userId)).map((p) => p.name);
    return names.length ? names.join(', ') : t('common.nobodyYet');
  }
  return t('common.draft');
}

// ---------- GM ----------

/** "On the table: …" with a way back to the map. Shown to the GM wherever they are. */
export function ShowcaseStatus({ showcase, send, className = '' }: { showcase: Showcase; send: Send; className?: string }) {
  const { t } = useI18n();
  return (
    <div className={`showcase-status ${className}`} role="status">
      <span className="showcase-status__text">
        {t('handouts.onTableStatus')} <strong>{showcase.title || t('handouts.imageFallback')}</strong>
        {showcase.toPlayers && <span className="showcase-status__extra"> {t('handouts.playersToo')}</span>}
      </span>
      <button type="button" className="btn btn--sm btn--primary" onClick={() => send({ type: 'showcase:clear' })}>
        {t('handouts.backToMap')}
      </button>
    </div>
  );
}

function HandoutDesk({ campaignId, handouts, members, showcase, send }: HandoutsPanelProps) {
  const { t } = useI18n();
  const [selected, setSelected] = useState<string | null>(null);
  const players = useMemo(() => members.filter((m) => m.role === 'player'), [members]);
  const awaitingNew = useRef<number | null>(null);

  // After creating one, open it as soon as the server sends it back (the list is newest first).
  useEffect(() => {
    if (awaitingNew.current !== null && handouts.length > awaitingNew.current) {
      awaitingNew.current = null;
      setSelected(handouts[0]!.id);
    }
  }, [handouts]);

  const current = selected && selected !== 'new' ? handouts.find((h) => h.id === selected) : undefined;
  const open = selected === 'new' || Boolean(current);

  return (
    <div className={`handouts handouts--desk${open ? ' handouts--open' : ''}`}>
      <div className="handouts__side">
        <div className="handouts__head">
          <h2>{t('handouts.title')}</h2>
          <button type="button" className="btn btn--sm btn--primary" onClick={() => setSelected('new')}>
            {t('handouts.new')}
          </button>
        </div>
        {showcase && <ShowcaseStatus showcase={showcase} send={send} />}
        {handouts.length === 0 ? (
          <p className="hint">{t('handouts.emptyGm')}</p>
        ) : (
          <ul className="handouts__list">
            {handouts.map((h) => (
              <li key={h.id}>
                <button type="button" className={`handout-item${h.id === selected ? ' is-active' : ''}`} onClick={() => setSelected(h.id)}>
                  {h.imageUrl ? <img src={h.imageUrl} alt="" className="handout-item__thumb" /> : <span className="handout-item__thumb handout-item__thumb--text" aria-hidden="true" />}
                  <span className="handout-item__body">
                    <span className="handout-item__title">{h.title}</span>
                    <span className="handout-item__meta">
                      <span className={`badge${h.audience === 'gm' ? ' badge--gm' : ''}`}>{audienceLabel(h, players, t)}</span>
                      {showcase?.handoutId === h.id && <span className="badge badge--live">{t('handouts.onTable')}</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="handouts__main">
        {selected === 'new' ? (
          <HandoutEditor
            key="new"
            campaignId={campaignId}
            players={players}
            showcase={showcase}
            send={send}
            onCreated={() => (awaitingNew.current = handouts.length)}
            onClose={() => setSelected(null)}
          />
        ) : current ? (
          <HandoutEditor
            key={current.id}
            campaignId={campaignId}
            handout={current}
            players={players}
            showcase={showcase}
            send={send}
            onClose={() => setSelected(null)}
          />
        ) : (
          <QuickShow campaignId={campaignId} send={send} />
        )}
      </div>
    </div>
  );
}

interface EditorProps {
  campaignId: string;
  handout?: HandoutView;
  players: Member[];
  showcase: Showcase | null;
  send: Send;
  onCreated?: () => void;
  onClose: () => void;
}

function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) return setUrl(null);
    const u = URL.createObjectURL(file);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}

function HandoutEditor({ campaignId, handout, players, showcase, send, onCreated, onClose }: EditorProps) {
  const { t } = useI18n();
  const [title, setTitle] = useState(handout?.title ?? '');
  const [text, setText] = useState(handout?.text ?? '');
  const [audience, setAudience] = useState<HandoutAudience>(handout?.audience ?? 'gm');
  const [userIds, setUserIds] = useState<string[]>(handout?.userIds ?? []);
  const [image, setImage] = useState<{ fileId: string; url: string } | null>(
    handout?.fileId && handout.imageUrl ? { fileId: handout.fileId, url: handout.imageUrl } : null,
  );
  const [file, setFile] = useState<File | null>(null);
  const [toPlayers, setToPlayers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [preview, setPreview] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const fileUrl = useObjectUrl(file);

  const audiences: { value: HandoutAudience; label: string }[] = [
    { value: 'gm', label: t('common.draft') },
    { value: 'all', label: t('common.everyone') },
    { value: 'players', label: t('common.somePlayers') },
  ];

  const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));
  const dirty =
    !handout ||
    title.trim() !== handout.title ||
    text !== handout.text ||
    audience !== handout.audience ||
    (audience === 'players' && !sameIds(userIds, handout.userIds ?? [])) ||
    Boolean(file) ||
    (image?.fileId ?? null) !== (handout.fileId ?? null);
  const onTable = Boolean(handout && showcase?.handoutId === handout.id);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setBusy(true);
    setError(undefined);
    try {
      let fileId = image?.fileId ?? null;
      if (file) {
        const up = await uploadFile(campaignId, file);
        if (up.kind !== 'image') throw new Error('Choose an image file');
        fileId = up.id;
        setImage({ fileId: up.id, url: up.url });
        setFile(null);
        if (fileInput.current) fileInput.current.value = '';
      }
      const fields = { title: title.trim(), text, fileId, audience, userIds: audience === 'players' ? userIds : [] };
      if (handout) send({ type: 'handout:update', handoutId: handout.id, ...fields });
      else {
        send({ type: 'handout:create', ...fields });
        onCreated?.();
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = () => {
    if (handout && confirm(t('handouts.deleteConfirm', { title: handout.title }))) {
      send({ type: 'handout:delete', handoutId: handout.id });
      onClose();
    }
  };

  const toggleUser = (id: string, on: boolean) => setUserIds((ids) => (on ? [...ids, id] : ids.filter((x) => x !== id)));
  const shownImage = fileUrl ?? image?.url ?? null;

  return (
    <form className="handout-editor" onSubmit={save}>
      <div className="handout-editor__head">
        <button type="button" className="btn btn--ghost btn--sm handouts__back" onClick={onClose}>
          {t('handouts.allBack')}
        </button>
        <h3>{handout ? t('handouts.edit') : t('handouts.new')}</h3>
        <div className="segmented handout-editor__mode" role="tablist" aria-label={t('common.edit')}>
          <button type="button" role="tab" aria-selected={!preview} className={!preview ? 'is-active' : ''} onClick={() => setPreview(false)}>
            {t('common.edit')}
          </button>
          <button type="button" role="tab" aria-selected={preview} className={preview ? 'is-active' : ''} onClick={() => setPreview(true)}>
            {t('common.preview')}
          </button>
        </div>
      </div>

      {preview ? (
        <article className="handout-card">
          <h2 className="handout-card__title">{title.trim() || t('handouts.untitled')}</h2>
          {shownImage && <img src={shownImage} alt="" className="handout-card__image" />}
          <HandoutText text={text} />
        </article>
      ) : (
        <>
          <label className="field">
            <span>{t('handouts.titleLabel')}</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder={t('handouts.titlePlaceholder')} required />
          </label>

          <div className="field">
            <span>{t('handouts.imageLabel')}</span>
            {shownImage && (
              <div className="handout-editor__image">
                <img src={shownImage} alt="" />
                <button
                  type="button"
                  className="btn btn--sm"
                  onClick={() => {
                    setFile(null);
                    setImage(null);
                    if (fileInput.current) fileInput.current.value = '';
                  }}
                >
                  {t('handouts.removeImage')}
                </button>
              </div>
            )}
            <label className="file-input">
              <input ref={fileInput} type="file" accept={IMAGE_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              <span>{file ? file.name : shownImage ? t('handouts.replaceImage') : t('handouts.addImageOpt')}</span>
            </label>
          </div>

          <label className="field">
            <span>{t('handouts.textLabel')}</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              maxLength={HANDOUT_TEXT_MAX}
              placeholder={t('handouts.textPlaceholder')}
            />
          </label>
        </>
      )}

      <fieldset className="fields">
        <legend>{t('handouts.shareWith')}</legend>
        <div className="segmented segmented--full" role="radiogroup" aria-label={t('handouts.shareWith')}>
          {audiences.map((a) => (
            <button
              key={a.value}
              type="button"
              role="radio"
              aria-checked={audience === a.value}
              className={audience === a.value ? 'is-active' : ''}
              onClick={() => setAudience(a.value)}
            >
              {a.label}
            </button>
          ))}
        </div>
        {audience === 'gm' && <p className="hint">{t('handouts.draftHint')}</p>}
        {audience === 'all' && <p className="hint">{t('handouts.allHint')}</p>}
        {audience === 'players' &&
          (players.length ? (
            <div className="handout-editor__players">
              {players.map((p) => (
                <label key={p.userId} className="check">
                  <input type="checkbox" checked={userIds.includes(p.userId)} onChange={(e) => toggleUser(p.userId, e.target.checked)} />
                  {p.name}
                </label>
              ))}
            </div>
          ) : (
            <p className="hint">{t('handouts.noPlayersYet')}</p>
          ))}
      </fieldset>

      {error && <p className="form-error">{error}</p>}
      <div className="button-row">
        <button type="submit" className="btn btn--primary" disabled={busy || !title.trim() || !dirty}>
          {busy ? t('handouts.saving') : handout ? (dirty ? t('handouts.saveChanges') : t('handouts.saved')) : t('handouts.createHandout')}
        </button>
        {handout && (
          <button type="button" className="btn btn--ghost" onClick={remove}>
            {t('common.delete')}
          </button>
        )}
      </div>

      {handout && (
        <fieldset className="fields">
          <legend>{t('handouts.tableScreens')}</legend>
          {onTable ? (
            <button type="button" className="btn" onClick={() => send({ type: 'showcase:clear' })}>
              {t('handouts.backToMap')}
            </button>
          ) : (
            <>
              <label className="check">
                <input type="checkbox" checked={toPlayers} onChange={(e) => setToPlayers(e.target.checked)} />
                {t('handouts.alsoToPlayers')}
              </label>
              <button type="button" className="btn" onClick={() => send({ type: 'showcase:show', handoutId: handout.id, toPlayers })}>
                {t('handouts.showOnTable')}
              </button>
              {dirty && <p className="hint">{t('handouts.saveFirstHint')}</p>}
            </>
          )}
        </fieldset>
      )}
    </form>
  );
}

/** Pushes any image straight to the table without making a handout of it. */
function QuickShow({ campaignId, send }: { campaignId: string; send: Send }) {
  const { t } = useI18n();
  const [file, setFile] = useState<File | null>(null);
  const [caption, setCaption] = useState('');
  const [toPlayers, setToPlayers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);

  const show = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(undefined);
    try {
      const up = await uploadFile(campaignId, file);
      if (up.kind !== 'image') throw new Error('Choose an image file');
      send({ type: 'showcase:show', fileId: up.id, title: caption.trim() || undefined, toPlayers });
      setFile(null);
      setCaption('');
      if (fileInput.current) fileInput.current.value = '';
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="handout-editor quick-show" onSubmit={show}>
      <h3>{t('handouts.quickShowTitle')}</h3>
      <p className="hint">{t('handouts.quickShowHint')}</p>
      <label className="file-input">
        <input ref={fileInput} type="file" accept={IMAGE_ACCEPT} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        <span>{file ? file.name : t('handouts.chooseImage')}</span>
      </label>
      <input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={120} placeholder={t('handouts.captionPlaceholder')} aria-label={t('handouts.captionPlaceholder')} />
      <label className="check">
        <input type="checkbox" checked={toPlayers} onChange={(e) => setToPlayers(e.target.checked)} />
        {t('handouts.alsoToPlayers')}
      </label>
      {error && <p className="form-error">{error}</p>}
      <div className="button-row">
        <button type="submit" className="btn btn--primary" disabled={!file || busy}>
          {busy ? t('scenes.uploading') : t('handouts.showOnTable')}
        </button>
      </div>
    </form>
  );
}

// ---------- players ----------

function HandoutJournal({ handouts, active, send }: { handouts: HandoutView[]; active: boolean; send: Send }) {
  const { t, locale } = useI18n();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = handouts.find((h) => h.id === openId);

  useEffect(() => {
    if (active && open?.unread) send({ type: 'handout:read', handoutId: open.id });
  }, [active, open?.id, open?.unread, send]);

  return (
    <div className={`handouts${open ? ' handouts--open' : ''}`}>
      <div className="handouts__side">
        <div className="handouts__head">
          <h2>{t('handouts.title')}</h2>
        </div>
        {handouts.length === 0 ? (
          <p className="hint">{t('handouts.emptyPlayer')}</p>
        ) : (
          <ul className="handouts__list">
            {handouts.map((h) => (
              <li key={h.id}>
                <button type="button" className={`handout-item${h.id === openId ? ' is-active' : ''}`} onClick={() => setOpenId(h.id)}>
                  {h.imageUrl ? <img src={h.imageUrl} alt="" className="handout-item__thumb" /> : <span className="handout-item__thumb handout-item__thumb--text" aria-hidden="true" />}
                  <span className="handout-item__body">
                    <span className="handout-item__title">{h.title}</span>
                    <span className="handout-item__meta">{formatDate(h.sharedAt, locale)}</span>
                  </span>
                  {h.unread && <span className="handout-item__unread" aria-label="unread" />}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="handouts__main">
        {open ? (
          <article className="handout-card">
            <button type="button" className="btn btn--ghost btn--sm handouts__back" onClick={() => setOpenId(null)}>
              {t('handouts.allBack')}
            </button>
            <h2 className="handout-card__title">{open.title}</h2>
            {open.imageUrl && (
              <a href={open.imageUrl} target="_blank" rel="noreferrer" className="handout-card__image-link">
                <img src={open.imageUrl} alt={open.title} className="handout-card__image" />
              </a>
            )}
            <HandoutText text={open.text} />
          </article>
        ) : (
          handouts.length > 0 && <p className="hint handouts__placeholder">{t('handouts.choosePrompt')}</p>
        )}
      </div>
    </div>
  );
}
