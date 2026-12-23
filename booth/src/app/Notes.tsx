import type { JSX } from 'preact';

/** Something a load wants to say. `check` marks what a student has to look at, not just know. */
export interface Note {
  readonly text: string;
  readonly check: boolean;
}

export const info = (text: string): Note => ({ text, check: false });
export const check = (text: string): Note => ({ text, check: true });

export const LIGHTING_FAILED =
  "The lighting didn't load, so your picture will look different. In the Scene tab, pick another Environment, then this one again. Still here? Tell your teacher.";

/** What to check comes first; otherwise the order they were written in. */
export function inOrder(notes: readonly Note[]): Note[] {
  return [...notes.filter((n) => n.check), ...notes.filter((n) => !n.check)];
}

/** "1 note", "5 notes, 2 to check" */
export function countNotes(notes: readonly Note[]): string {
  const toCheck = notes.filter((n) => n.check).length;
  return `${notes.length} ${notes.length === 1 ? 'note' : 'notes'}${toCheck ? `, ${toCheck} to check` : ''}`;
}

interface Props {
  /** Changes with every load, so the same note from a second load is a new one to a screen reader. */
  loadId: number;
  loadNotes: readonly Note[];
  lightingFailed: boolean;
  open: boolean;
  onToggle: (open: boolean) => void;
}

/**
 * The notes, at the top of the settings column: in view on every tab, and never at the picture's
 * expense. Hiding them leaves the count and a button. The two status regions are always in the
 * page and never hidden, only emptied: a screen reader can miss text in a region that has just
 * appeared.
 */
export function Notes({ loadId, loadNotes, lightingFailed, open, onToggle }: Props): JSX.Element {
  const lighting = lightingFailed ? [check(LIGHTING_FAILED)] : [];
  const all = [...lighting, ...loadNotes];
  const shown = open && all.length > 0;
  return (
    <div class={`notes${all.length === 0 ? ' none' : ''}`} data-testid="notes">
      {all.length > 0 && (
        <div class="notes-bar">
          <strong data-testid="notes-count">{countNotes(all)}</strong>
          <button type="button" aria-expanded={open} aria-controls="notes-list" onClick={() => onToggle(!open)}>
            {open ? 'Hide notes' : 'Show notes'}
          </button>
        </div>
      )}
      {/* Focusable while open, so the keyboard can scroll a long list. */}
      <div id="notes-list" class="notes-list" {...(shown ? { role: 'group', 'aria-label': 'Notes', tabIndex: 0 } : {})}>
        <div role="status">{open && lighting.map((n) => <NoteText key="lighting" note={n} />)}</div>
        <div role="status">{open && inOrder(loadNotes).map((n, i) => <NoteText key={`${loadId}-${i}`} note={n} />)}</div>
      </div>
    </div>
  );
}

function NoteText({ note }: { note: Note }): JSX.Element {
  return note.check ? (
    <p class="note check-this">
      <strong>Check this:</strong> {note.text}
    </p>
  ) : (
    <p>{note.text}</p>
  );
}
