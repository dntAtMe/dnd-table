import type { CampaignSummary, ServerConfig, User } from '@dnd/protocol';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { LanguageToggle } from '../components/LanguageToggle';
import { api, errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { useI18n } from '../lib/i18n';

function AuthForm() {
  const { setUser } = useAuth();
  const { t } = useI18n();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [config, setConfig] = useState<ServerConfig>();
  const [form, setForm] = useState({ username: '', displayName: '', password: '', signupCode: '' });
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<ServerConfig>('/api/config').then(setConfig).catch(() => {});
  }, []);

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value })),
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      const body =
        mode === 'login'
          ? { username: form.username, password: form.password }
          : { ...form, signupCode: form.signupCode || undefined };
      const res = await api<{ user: User }>(`/api/auth/${mode}`, { body });
      setUser(res.user);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth">
      <div className="auth__lang">
        <LanguageToggle />
      </div>
      <div className="brand brand--lg">
        <img src="/favicon.svg" alt="" width={40} height={40} />
        <h1>dnd-table</h1>
      </div>
      <p className="auth__tagline">{t('auth.tagline')}</p>
      <div className="card">
        <div className="segmented segmented--full" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'is-active' : ''} onClick={() => setMode('login')}>
            {t('auth.signIn')}
          </button>
          <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'is-active' : ''} onClick={() => setMode('register')}>
            {t('auth.createAccount')}
          </button>
        </div>
        <form className="stack" onSubmit={submit}>
          <label>
            {t('auth.username')}
            <input {...field('username')} autoComplete="username" autoCapitalize="none" required />
          </label>
          {mode === 'register' && (
            <label>
              {t('auth.displayName')}
              <input {...field('displayName')} placeholder={t('auth.displayNamePlaceholder')} required maxLength={40} />
            </label>
          )}
          <label>
            {t('auth.password')}
            <input
              {...field('password')}
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={mode === 'register' ? 8 : undefined}
              required
            />
          </label>
          {mode === 'register' && config?.signupCodeRequired && (
            <label>
              {t('auth.signupCode')}
              <input {...field('signupCode')} placeholder={t('auth.askYourGm')} required />
            </label>
          )}
          {error && <p className="form-error">{error}</p>}
          <button type="submit" className="btn btn--primary" disabled={busy}>
            {mode === 'login' ? t('auth.signIn') : t('auth.createAccount')}
          </button>
        </form>
      </div>
      <Link className="table-link" to="/table">
        {t('auth.tableLink')}
      </Link>
    </div>
  );
}

function Campaigns({ user }: { user: User }) {
  const { logout } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [campaigns, setCampaigns] = useState<CampaignSummary[]>();
  const [name, setName] = useState('');
  const [invite, setInvite] = useState('');
  const [error, setError] = useState<string>();

  useEffect(() => {
    api<CampaignSummary[]>('/api/campaigns').then(setCampaigns).catch((err) => setError(errorMessage(err)));
  }, []);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const { id } = await api<{ id: string }>('/api/campaigns', { body: { name } });
      navigate(`/c/${id}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const join = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const { id } = await api<{ id: string }>('/api/campaigns/join', { body: { inviteCode: invite } });
      navigate(`/c/${id}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="home">
      <header className="topbar">
        <div className="brand">
          <img src="/favicon.svg" alt="" width={24} height={24} />
          <span>dnd-table</span>
        </div>
        <div className="topbar__right">
          <LanguageToggle />
          <span className="muted">{user.displayName}</span>
          <button type="button" className="btn btn--ghost btn--sm" onClick={logout}>
            {t('home.signOut')}
          </button>
        </div>
      </header>

      <main className="home__main">
        <h2>{t('home.yourCampaigns')}</h2>
        {campaigns === undefined ? (
          <p className="muted">{t('common.loading')}</p>
        ) : campaigns.length === 0 ? (
          <p className="muted">{t('home.noCampaigns')}</p>
        ) : (
          <ul className="campaigns">
            {campaigns.map((c) => (
              <li key={c.id}>
                <Link to={`/c/${c.id}`} className="campaign-card">
                  <span className="campaign-card__name">{c.name}</span>
                  <span className="campaign-card__meta">
                    <span className={`badge ${c.role === 'gm' ? 'badge--gm' : ''}`}>{c.role === 'gm' ? t('common.gm') : t('common.player')}</span>
                    {c.memberCount === 1 ? t('home.memberOne', { count: c.memberCount }) : t('home.memberMany', { count: c.memberCount })}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        {error && <p className="form-error">{error}</p>}

        <div className="home__forms">
          <form className="card stack" onSubmit={create}>
            <h3>{t('home.startCampaign')}</h3>
            <p className="muted">{t('home.youllBeGm')}</p>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('home.campaignNamePlaceholder')} maxLength={80} required />
            <button type="submit" className="btn btn--primary">
              {t('home.create')}
            </button>
          </form>
          <form className="card stack" onSubmit={join}>
            <h3>{t('home.joinCampaign')}</h3>
            <p className="muted">{t('home.enterInviteCode')}</p>
            <input
              value={invite}
              onChange={(e) => setInvite(e.target.value.toUpperCase())}
              placeholder="ABC123"
              className="code-input"
              maxLength={12}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              required
            />
            <button type="submit" className="btn">
              {t('home.join')}
            </button>
          </form>
        </div>

        <Link className="table-link" to="/table">
          {t('auth.tableLink')}
        </Link>
      </main>
    </div>
  );
}

export function Home() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const next = params.get('next');

  useEffect(() => {
    if (user && next?.startsWith('/')) navigate(next, { replace: true });
  }, [user, next, navigate]);

  if (user === undefined) return <div className="page-loading">{t('common.loading')}</div>;
  return user ? <Campaigns user={user} /> : <AuthForm />;
}
