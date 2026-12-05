import { useI18n } from '../lib/i18n';

/** Compact per-device language toggle (EN / PL). */
export function LanguageToggle({ className = '' }: { className?: string }) {
  const { locale, toggleLocale, t } = useI18n();
  return (
    <button
      type="button"
      className={`lang-toggle ${className}`.trim()}
      onClick={toggleLocale}
      aria-label={t('common.switchLanguage')}
      title={locale === 'pl' ? 'Polski · kliknij, aby przełączyć na English' : 'English · click to switch to Polski'}
    >
      {locale.toUpperCase()}
    </button>
  );
}
