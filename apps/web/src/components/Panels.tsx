import type { DisplayInfo, Member } from '@dnd/protocol';
import { useState, type FormEvent } from 'react';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';

export function PartyList({ members }: { members: Member[] }) {
  const { t } = useI18n();
  return (
    <ul className="party">
      {members.map((m) => (
        <li key={m.userId} className={`party__member${m.online ? ' is-online' : ''}`}>
          <span className="presence-dot" aria-label={m.online ? t('common.online') : t('common.offline')} />
          <span className="party__name">{m.name}</span>
          {m.role === 'gm' && <span className="badge badge--gm">{t('common.gm')}</span>}
        </li>
      ))}
    </ul>
  );
}

export function InviteCode({ code }: { code: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard needs HTTPS or localhost; the code is on screen anyway.
    }
  };
  return (
    <div className="invite">
      <span className="code">{code}</span>
      <button type="button" className="btn btn--ghost btn--sm" onClick={copy}>
        {copied ? t('common.copied') : t('common.copy')}
      </button>
    </div>
  );
}

export function DisplaysPanel({ campaignId, displays }: { campaignId: string; displays: DisplayInfo[] }) {
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const pair = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await api(`/api/campaigns/${campaignId}/displays`, { body: { code } });
      setCode('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const unpair = async (id: string) => {
    try {
      await api(`/api/campaigns/${campaignId}/displays/${id}`, { method: 'DELETE' });
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="displays">
      {displays.length > 0 && (
        <ul className="displays__list">
          {displays.map((d) => (
            <li key={d.id} className={d.online ? 'is-online' : ''}>
              <span className="presence-dot" aria-label={d.online ? t('common.connected') : t('common.offline')} />
              <span>{d.name}</span>
              <button type="button" className="btn btn--ghost btn--sm" onClick={() => unpair(d.id)}>
                {t('displays.disconnect')}
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="inline-form" onSubmit={pair}>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="ABC123"
          maxLength={8}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-label={t('displays.codeLabel')}
        />
        <button type="submit" className="btn" disabled={busy || code.trim().length < 4}>
          {t('displays.connect')}
        </button>
      </form>
      {error && <p className="form-error">{error}</p>}
      <p className="hint">
        {t('displays.hintBefore')}
        <strong>/table</strong>
        {t('displays.hintAfter')}
      </p>
    </div>
  );
}
