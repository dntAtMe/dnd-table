import { useEffect } from 'react';
import { useI18n } from '../lib/i18n';

interface ShortcutItem {
  keys: string[];
  label: string;
}

interface Props {
  isGm: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ isGm, onClose }: Props) {
  const { t } = useI18n();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === '?') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const groups: { title: string; items: ShortcutItem[] }[] = [
    {
      title: t('shortcuts.navigation'),
      items: [
        { keys: ['⌘/Ctrl', 'K'], label: t('shortcuts.quickSearch') },
        { keys: ['1', '–', '5'], label: t('shortcuts.switchTabs') },
        { keys: ['['], label: isGm ? t('shortcuts.toggleLeftGm') : t('shortcuts.toggleLeftPlayer') },
        { keys: [']'], label: t('shortcuts.toggleRight') },
        { keys: ['?'], label: t('shortcuts.showHide') },
      ],
    },
    {
      title: t('shortcuts.battleMap'),
      items: [
        { keys: ['V'], label: t('shortcuts.move') },
        { keys: ['M'], label: t('shortcuts.measure') },
        { keys: ['P'], label: t('shortcuts.ping') },
        { keys: ['A'], label: t('shortcuts.area') },
        { keys: ['F'], label: t('shortcuts.fit') },
        { keys: ['Esc'], label: t('shortcuts.esc') },
        ...(isGm ? [{ keys: ['Del'], label: t('shortcuts.del') }] : []),
      ],
    },
  ];

  return (
    <>
      <div className="qs-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="shortcuts-modal" role="dialog" aria-modal="true" aria-label={t('shortcuts.title')}>
        <header className="shortcuts-modal__head">
          <h2>{t('shortcuts.title')}</h2>
          <button type="button" className="kb-icon-btn" onClick={onClose} aria-label={t('common.close')}>
            ✕
          </button>
        </header>
        <div className="shortcuts-modal__body">
          {groups.map((g) => (
            <section key={g.title} className="shortcuts-group">
              <h3>{g.title}</h3>
              <dl className="shortcuts-list">
                {g.items.map((item) => (
                  <div key={item.label} className="shortcuts-list__row">
                    <dt>{item.label}</dt>
                    <dd>
                      {item.keys.map((k, idx) =>
                        k === '–' ? (
                          <span key={idx} className="shortcuts-sep">
                            –
                          </span>
                        ) : (
                          <kbd key={idx}>{k}</kbd>
                        ),
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
