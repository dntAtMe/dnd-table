import type { ClientMessage, LogEntry, Visibility } from '@dnd/protocol';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { RichText } from './knowledge/RichText';
import { RollView } from './RollView';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

export type LogFilter = 'all' | 'roll' | 'chat';

function Entry({
  entry,
  mine,
  onReroll,
}: {
  entry: LogEntry;
  mine: boolean;
  onReroll?: (entry: Extract<LogEntry, { kind: 'roll' }>) => void;
}) {
  const natClass = entry.kind === 'roll' && entry.roll.natural ? ` entry--${entry.roll.natural}` : '';
  return (
    <li className={`entry entry--${entry.kind}${entry.visibility === 'gm' ? ' entry--hidden' : ''}${mine ? ' entry--mine' : ''}${natClass}`}>
      <div className="entry__meta">
        <span className={`entry__author${entry.author.role === 'gm' ? ' entry__author--gm' : ''}`}>{entry.author.name}</span>
        {entry.kind === 'roll' && entry.label && (
          <span className="entry__label">
            <RichText text={entry.label} inline />
          </span>
        )}
        {entry.visibility === 'gm' && (
          <span className="badge badge--hidden" title="Only the author and the GM can see this">
            {entry.author.role === 'gm' ? 'Hidden' : 'To GM'}
          </span>
        )}
        <span className="entry__tail">
          {entry.kind === 'roll' && onReroll && (
            <button
              type="button"
              className="entry__reroll"
              onClick={() => onReroll(entry)}
              title={`Roll ${entry.roll.expression} again`}
              aria-label={`Roll ${entry.label ?? entry.roll.expression} again`}
            >
              <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 10a6 6 0 1 1-1.6-4.1" />
                <path d="M16 4v3.5h-3.5" />
              </svg>
            </button>
          )}
          <time className="entry__time" dateTime={entry.at}>
            {timeFormat.format(new Date(entry.at))}
          </time>
        </span>
      </div>
      {entry.kind === 'roll' ? (
        <>
          <div className="entry__expr">{entry.roll.expression}</div>
          <RollView roll={entry.roll} />
        </>
      ) : (
        <p className="entry__text">
          <RichText text={entry.text} inline />
        </p>
      )}
    </li>
  );
}

interface Props {
  log: LogEntry[];
  myUserId?: string;
  isGm: boolean;
  filter?: LogFilter;
  onSend?: (msg: ClientMessage) => void;
}

/** Scrolling roll & chat log. Sticks to the bottom unless the reader has scrolled up. */
export function LogFeed({ log, myUserId, isGm, filter = 'all', onSend }: Props) {
  const listRef = useRef<HTMLOListElement>(null);
  const stick = useRef(true);
  const [text, setText] = useState('');
  const [visibility, setVisibility] = useState<Visibility>('public');

  const visible = useMemo(() => (filter === 'all' ? log : log.filter((e) => e.kind === filter)), [log, filter]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [visible]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const onScroll = () => {
      stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
    };
    el.addEventListener('scroll', onScroll);
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !onSend) return;
    onSend({ type: 'chat', text: text.trim(), visibility });
    setText('');
    stick.current = true;
  };

  const reroll = onSend
    ? (entry: Extract<LogEntry, { kind: 'roll' }>) => {
        onSend({
          type: 'roll',
          expr: entry.roll.expression,
          label: entry.label ?? undefined,
          visibility: entry.visibility,
        });
        stick.current = true;
      }
    : undefined;

  return (
    <div className="log">
      <ol className="log__list" ref={listRef}>
        {visible.length === 0 && (
          <li className="log__empty">
            {log.length === 0 ? 'No rolls yet. Pick up the dice!' : filter === 'roll' ? 'No rolls yet.' : 'No chat messages yet.'}
          </li>
        )}
        {visible.map((entry) => (
          <Entry key={entry.id} entry={entry} mine={entry.author.userId === myUserId} onReroll={reroll} />
        ))}
      </ol>
      {onSend && (
        <form className="log__chat" onSubmit={submit}>
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={visibility === 'gm' ? (isGm ? 'Private note…' : 'Whisper to the GM…') : 'Say something…'}
            maxLength={1000}
            aria-label="Message"
          />
          <button
            type="button"
            className={`toggle toggle--sm${visibility === 'gm' ? ' toggle--on' : ''}`}
            onClick={() => setVisibility((v) => (v === 'gm' ? 'public' : 'gm'))}
            title={isGm ? 'Only you will see it' : 'Only you and the GM will see it'}
            aria-pressed={visibility === 'gm'}
          >
            {isGm ? 'Hidden' : 'To GM'}
          </button>
          <button type="submit" className="btn btn--primary btn--sm" disabled={!text.trim()}>
            Send
          </button>
        </form>
      )}
    </div>
  );
}
