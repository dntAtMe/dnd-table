import { useEffect } from 'react';

interface ShortcutItem {
  keys: string[];
  label: string;
}

interface Props {
  isGm: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ isGm, onClose }: Props) {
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
      title: 'Navigation',
      items: [
        { keys: ['⌘/Ctrl', 'K'], label: 'Quick search compendium & wiki' },
        { keys: ['1', '–', '5'], label: 'Switch tabs (Map, Characters, Combat, Handouts, Compendium)' },
        { keys: ['['], label: isGm ? 'Toggle left sidebar (Scenes / Party / Sound)' : 'Toggle Party sidebar' },
        { keys: [']'], label: 'Toggle Dice & Log sidebar' },
        { keys: ['?'], label: 'Show or hide shortcuts' },
      ],
    },
    {
      title: 'Battle Map',
      items: [
        { keys: ['V'], label: 'Move & select tokens' },
        { keys: ['M'], label: 'Measure distance' },
        { keys: ['P'], label: 'Ping location' },
        { keys: ['A'], label: 'Area of effect template' },
        { keys: ['F'], label: 'Fit map to view' },
        { keys: ['Esc'], label: 'Deselect token or close popup' },
        ...(isGm ? [{ keys: ['Del'], label: 'Remove selected token or template' }] : []),
      ],
    },
  ];

  return (
    <>
      <div className="qs-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="shortcuts-modal" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
        <header className="shortcuts-modal__head">
          <h2>Keyboard shortcuts</h2>
          <button type="button" className="kb-icon-btn" onClick={onClose} aria-label="Close shortcuts">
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
