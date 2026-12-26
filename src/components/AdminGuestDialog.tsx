import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { ApiError } from '../api/client';
import { EVENT_TIME_ZONE } from '../config/events';
import type { AdminEvent } from '../events/shared';
import {
  displayName,
  GUEST_LIMITS,
  WELCOME_DEFAULTS,
  welcomeGreeting,
  validateGuestInput,
  type AdminGuest,
  type GuestInput,
  type GuestStay,
} from '../guests/shared';
import { statusLabel } from '../rsvp/labels';
import { AdminPolaroidList } from './AdminPolaroidList';
import { HomeAddressField, type HomeLookup } from './HomeAddressField';
import { formatPhone, rsvpStatus } from '../rsvp/shared';
import { matchesSearch } from '../utils/search';

interface AdminGuestDialogProps {
  /** The guest being edited, or null to add a new one. */
  guest: AdminGuest | null;
  /** Everyone, for the party picker. */
  guests: AdminGuest[];
  /** Every event in schedule order, for the invitations. */
  events: AdminEvent[];
  /** Homes a guest can be invited to stay in; null while loading. */
  stays: GuestStay[] | null;
  onSave: (input: GuestInput) => Promise<unknown>;
  onClearRsvp: () => Promise<void>;
  onDelete: () => Promise<void>;
  onClose: () => void;
}

const whenFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: EVENT_TIME_ZONE,
});

const updatedFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});

/** Everyone except this guest, by first name, for the party checklist. */
function partyCandidates(guests: AdminGuest[], self: AdminGuest | null): AdminGuest[] {
  return guests
    .filter((guest) => guest.slug !== self?.slug)
    .sort((a, b) => displayName(a).localeCompare(displayName(b)));
}

function initialInput(guest: AdminGuest | null, guests: AdminGuest[]): GuestInput {
  return {
    first: guest?.first ?? '',
    last: guest?.last ?? '',
    nickname: guest?.nickname ?? '',
    password: guest?.password ?? '',
    welcomeGreetingText: guest?.welcomeGreetingText ?? '',
    welcomeBodyText: guest?.welcomeBodyText ?? '',
    welcomeSignatureText: guest?.welcomeSignatureText ?? '',
    polaroids: guest?.polaroids.length ? guest.polaroids : [],
    events: guest?.events ?? [],
    partyMembers: guest?.partyId
      ? guests
          .filter((other) => other.partyId === guest.partyId && other.slug !== guest.slug)
          .map((other) => other.slug)
      : [],
    homeAddress: guest?.homeAddress ?? '',
    homeLocation: guest?.homeLocation ?? null,
    stay: guest?.stay?.slug ?? '',
    nearHome: guest?.nearHome?.slug ?? '',
  };
}

export function AdminGuestDialog({
  guest,
  guests,
  events,
  stays,
  onSave,
  onClearRsvp,
  onDelete,
  onClose,
}: AdminGuestDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [input, setInput] = useState<GuestInput>(() => initialInput(guest, guests));
  const [busy, setBusy] = useState<'save' | 'clear-rsvp' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [homeLookup, setHomeLookup] = useState<HomeLookup>('idle');
  const candidates = useMemo(() => partyCandidates(guests, guest), [guests, guest]);
  const [partyQuery, setPartyQuery] = useState('');
  const shownCandidates = useMemo(
    () => candidates.filter((candidate) => matchesSearch(candidate, partyQuery)),
    [candidates, partyQuery],
  );
  // Ticked people, in list order, so a filter never hides who's already in the party.
  const partyPicked = candidates.filter((candidate) => input.partyMembers.includes(candidate.slug));
  const eventsBySlug = useMemo(() => new Map(events.map((event) => [event.slug, event])), [events]);
  const name = guest ? displayName(guest) : 'New guest';

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      root.style.overflow = previousOverflow;
    };
  }, []);

  const set = <K extends keyof GuestInput>(key: K, value: GuestInput[K]) => {
    setInput((current) => ({ ...current, [key]: value }));
    setError(null);
  };

  const toggleEvent = (slug: string, checked: boolean) =>
    set('events', checked ? [...input.events, slug] : input.events.filter((event) => event !== slug));

  const setPartyMember = (slug: string, ticked: boolean) =>
    set(
      'partyMembers',
      ticked ? [...input.partyMembers, slug] : input.partyMembers.filter((member) => member !== slug),
    );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const checked = validateGuestInput(
      input,
      new Set(eventsBySlug.keys()),
      stays ? new Set(stays.map((stay) => stay.slug)) : undefined,
    );
    if ('error' in checked) {
      setError(checked.error);
      return;
    }
    // An address the map hasn't found would just quietly mean no plane: say so instead.
    if (checked.value.homeAddress && !checked.value.homeLocation && homeLookup !== 'unavailable') {
      setError(
        homeLookup === 'looking' || homeLookup === 'idle'
          ? 'Still finding the home address on the map. Try saving again in a moment.'
          : 'Couldn’t find the home address on the map. Check it, or leave it blank.',
      );
      return;
    }
    setBusy('save');
    try {
      await onSave(checked.value);
      onClose();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.');
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    if (!guest) return;
    const confirmed = window.confirm(
      `Remove ${displayName(guest)}? This also deletes their RSVP and can’t be undone.`,
    );
    if (!confirmed) return;
    setBusy('delete');
    try {
      await onDelete();
      onClose();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.');
      setBusy(null);
    }
  };

  // The dialog stays open, so any other edits in progress aren't lost.
  const handleClearRsvp = async () => {
    if (!guest) return;
    const confirmed = window.confirm(
      `Remove ${displayName(guest)}’s RSVP? This also clears their phone number and dietary restrictions and can’t be undone. They’ll stay on the guest list and can RSVP again.`,
    );
    if (!confirmed) return;
    setBusy('clear-rsvp');
    setError(null);
    try {
      await onClearRsvp();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Something went wrong. Please try again.');
    }
    setBusy(null);
  };

  const close = () => {
    if (!busy) onClose();
  };

  const handleDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) close();
  };

  const rsvp = guest?.rsvp;
  const answered = rsvp && Object.keys(rsvp.responses).length > 0;

  return (
    <dialog
      ref={dialogRef}
      className="rsvp-modal admin-dialog"
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={handleDialogClick}
    >
      <div className="rsvp-modal__panel">
        <header className="rsvp-modal__header">
          <h2 className="rsvp-modal__title" id={`${id}-title`}>
            {name}
          </h2>
          <button
            type="button"
            className="rsvp-modal__close"
            aria-label="Close"
            onClick={close}
            disabled={Boolean(busy)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>

        <div className="rsvp-modal__body">
          <form onSubmit={handleSubmit} noValidate>
            <section className="admin-form__section">
              <h3 className="admin-form__heading">Guest</h3>
              <div className="admin-form__row">
                <label className="admin-field">
                  <span>First name *</span>
                  <input
                    value={input.first}
                    maxLength={GUEST_LIMITS.name}
                    onChange={(e) => set('first', e.target.value)}
                    required
                  />
                </label>
                <label className="admin-field">
                  <span>Last name *</span>
                  <input
                    value={input.last}
                    maxLength={GUEST_LIMITS.name}
                    onChange={(e) => set('last', e.target.value)}
                    required
                  />
                </label>
              </div>
              <div className="admin-form__row">
                <label className="admin-field">
                  <span>Nickname</span>
                  <input
                    value={input.nickname}
                    maxLength={GUEST_LIMITS.nickname}
                    onChange={(e) => set('nickname', e.target.value)}
                  />
                </label>
                <label className="admin-field">
                  <span>Password *</span>
                  <input
                    value={input.password}
                    maxLength={GUEST_LIMITS.password}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(e) => set('password', e.target.value)}
                    required
                  />
                </label>
              </div>
              <HomeAddressField
                address={input.homeAddress}
                location={input.homeLocation}
                onChange={(homeAddress, homeLocation) => {
                  setInput((current) => ({ ...current, homeAddress, homeLocation }));
                  setError(null);
                }}
                onLookup={setHomeLookup}
              />
              {stays && stays.length > 0 && (
                <label className="admin-field">
                  <span>Staying at</span>
                  <select value={input.stay} onChange={(e) => set('stay', e.target.value)}>
                    <option value="">Their own arrangements (hotels)</option>
                    {stays.map((stay) => (
                      <option key={stay.slug} value={stay.slug}>
                        {stay.name}
                      </option>
                    ))}
                  </select>
                  <span className="admin-field__note">
                    Their Lodging tab invites them to stay there, with the hotels as other options.
                  </span>
                </label>
              )}
              {stays && stays.length > 0 && !input.stay && (
                <label className="admin-field">
                  <span>Wants to be near</span>
                  <select value={input.nearHome} onChange={(e) => set('nearHome', e.target.value)}>
                    <option value="">Nowhere in particular</option>
                    {stays.map((stay) => (
                      <option key={stay.slug} value={stay.slug}>
                        {stay.name}
                      </option>
                    ))}
                  </select>
                  <span className="admin-field__note">
                    Their map shows this home, without inviting them to stay, and stars the best hotel
                    for walking there.
                  </span>
                </label>
              )}
              <fieldset className="admin-party">
                <legend>Party</legend>
                <p className="admin-form__note">
                  {input.partyMembers.length === 0
                    ? 'On their own. Tick anyone who should be in their party — party members can RSVP for each other.'
                    : `With ${input.partyMembers.length} other${input.partyMembers.length === 1 ? '' : 's'} — party members can RSVP for each other.`}
                </p>
                {partyPicked.length > 0 && (
                  <ul className="admin-party__picked" aria-label="In their party">
                    {partyPicked.map((member) => (
                      <li key={member.slug} className="admin-party__chip">
                        {displayName(member)}
                        <button
                          type="button"
                          className="admin-party__chip-remove"
                          aria-label={`Remove ${displayName(member)} from the party`}
                          onClick={() => setPartyMember(member.slug, false)}
                        >
                          <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                            <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
                          </svg>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="admin-party__search">
                  <input
                    type="search"
                    className="admin__search admin-party__search-input"
                    placeholder="Find a guest"
                    aria-label="Find a guest for their party"
                    value={partyQuery}
                    onChange={(e) => setPartyQuery(e.target.value)}
                    onKeyDown={(e) => {
                      // Enter would submit the whole form; Escape would close the dialog.
                      if (e.key === 'Enter') e.preventDefault();
                      if (e.key === 'Escape' && partyQuery) {
                        e.preventDefault();
                        e.stopPropagation();
                        setPartyQuery('');
                      }
                    }}
                  />
                  {partyQuery && (
                    <button
                      type="button"
                      className="admin-party__clear"
                      aria-label="Clear search"
                      onClick={() => setPartyQuery('')}
                    >
                      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                        <path d="M4.5 4.5l7 7M11.5 4.5l-7 7" />
                      </svg>
                    </button>
                  )}
                </div>
                <div className="admin-party__list">
                  {shownCandidates.length === 0 && <p className="admin-form__note">No matches.</p>}
                  {shownCandidates.map((candidate) => {
                    const ticked = input.partyMembers.includes(candidate.slug);
                    // Someone in a different party moves over when ticked.
                    const elsewhere =
                      candidate.partyId && (!guest || candidate.partyId !== guest.partyId)
                        ? guests
                            .filter((g) => g.partyId === candidate.partyId && g.slug !== candidate.slug)
                            .map(displayName)
                        : [];
                    return (
                      <label key={candidate.slug} className="admin-check">
                        <input
                          type="checkbox"
                          checked={ticked}
                          onChange={(e) => setPartyMember(candidate.slug, e.target.checked)}
                        />
                        <span>
                          {displayName(candidate)}
                          {elsewhere.length > 0 && (
                            <span className="admin-check__meta">
                              {ticked ? ' · moves from ' : ' · with '}
                              {elsewhere.join(', ')}
                            </span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>
              {guest?.isAdmin && <p className="admin-form__note">Admin — can open this page.</p>}
            </section>

            <section className="admin-form__section">
              <h3 className="admin-form__heading">Invited to</h3>
              <div className="admin-events">
                {events.length === 0 && <p className="admin-form__note">No events yet — add them under Events.</p>}
                {events.map((event) => (
                  <label key={event.slug} className="admin-check">
                    <input
                      type="checkbox"
                      checked={input.events.includes(event.slug)}
                      onChange={(e) => toggleEvent(event.slug, e.target.checked)}
                    />
                    <span>
                      {event.name}
                      <span className="admin-check__meta">
                        {' '}
                        · {whenFormatter.format(new Date(event.start_time))}
                        {!event.rsvp_required && ' · no RSVP'}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </section>

            <section className="admin-form__section">
              <h3 className="admin-form__heading">Welcome message</h3>
              <label className="admin-field">
                <span>Greeting</span>
                <input
                  value={input.welcomeGreetingText}
                  maxLength={GUEST_LIMITS.welcomeGreeting}
                  placeholder={welcomeGreeting({ first: input.first, nickname: input.nickname })}
                  onChange={(e) => set('welcomeGreetingText', e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>Message</span>
                <textarea
                  rows={4}
                  value={input.welcomeBodyText}
                  maxLength={GUEST_LIMITS.welcomeBody}
                  placeholder={WELCOME_DEFAULTS.body}
                  onChange={(e) => set('welcomeBodyText', e.target.value)}
                />
              </label>
              <label className="admin-field">
                <span>Signature</span>
                <input
                  value={input.welcomeSignatureText}
                  maxLength={GUEST_LIMITS.welcomeSignature}
                  placeholder={WELCOME_DEFAULTS.signature}
                  onChange={(e) => set('welcomeSignatureText', e.target.value)}
                />
              </label>
              <p className="admin-form__note">Left blank, the Home page uses the default text shown in grey.</p>
            </section>

            <section className="admin-form__section">
              <h3 className="admin-form__heading">Polaroids</h3>
              <p className="admin-form__note">
                Cloudinary image ids, e.g. <code>wed/guests/debbie_kwan/1</code>. The first is the
                Home page polaroid; the rest join the gallery.
                {input.polaroids.length > 1 && ' Drag the handles to change the order.'}
              </p>
              <AdminPolaroidList
                polaroids={input.polaroids}
                onChange={(polaroids) => set('polaroids', polaroids)}
              />
              {input.polaroids.length < GUEST_LIMITS.polaroids && (
                <button
                  type="button"
                  className="admin-link"
                  onClick={() => set('polaroids', [...input.polaroids, { publicId: '', dateText: '' }])}
                >
                  + Add polaroid
                </button>
              )}
            </section>

            {guest && rsvp && (
              <section className="admin-form__section">
                <h3 className="admin-form__heading">
                  RSVP{' '}
                  <span className={`rsvp-chip rsvp-chip--${rsvpStatus(rsvp)}`}>
                    {statusLabel(rsvp)}
                  </span>
                </h3>
                {answered ? (
                  <>
                    <ul className="admin-rsvp">
                      {rsvp.events.map((slug) => (
                        <li key={slug}>
                          <span>{eventsBySlug.get(slug)?.name ?? slug}</span>
                          <span className={`admin-rsvp__answer admin-rsvp__answer--${String(rsvp.responses[slug])}`}>
                            {rsvp.responses[slug] === true
                              ? 'Attending'
                              : rsvp.responses[slug] === false
                                ? 'Not attending'
                                : 'No answer'}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <dl className="admin-rsvp__details">
                      <dt>Mobile</dt>
                      <dd>{rsvp.phone ? formatPhone(rsvp.phone) : '—'}</dd>
                      <dt>Dietary</dt>
                      <dd>{rsvp.dietary || '—'}</dd>
                      {rsvp.updatedAt && (
                        <>
                          <dt>Updated</dt>
                          <dd>
                            {updatedFormatter.format(new Date(rsvp.updatedAt))}
                            {rsvp.updatedBy && rsvp.updatedBy !== guest.slug
                              ? ` by ${displayName(guests.find((g) => g.slug === rsvp.updatedBy) ?? { first: rsvp.updatedBy, last: '' })}`
                              : ''}
                          </dd>
                        </>
                      )}
                    </dl>
                  </>
                ) : (
                  <p className="admin-form__note">No response yet.</p>
                )}
                {/* Saved even when no current event has an answer (e.g. they've since been uninvited). */}
                {rsvp.updatedAt && (
                  <button
                    type="button"
                    className="admin-link admin-rsvp__remove"
                    onClick={handleClearRsvp}
                    disabled={Boolean(busy)}
                  >
                    {busy === 'clear-rsvp' ? 'Removing…' : 'Remove RSVP'}
                  </button>
                )}
              </section>
            )}

            {error && (
              <p className="rsvp-modal__error" role="alert">
                {error}
              </p>
            )}

            <div className="rsvp-modal__footer admin-dialog__footer">
              {guest && !guest.isAdmin && (
                <button
                  type="button"
                  className="rsvp-button admin-dialog__delete"
                  onClick={handleDelete}
                  disabled={Boolean(busy)}
                >
                  {busy === 'delete' ? 'Removing…' : 'Remove guest'}
                </button>
              )}
              <button type="button" className="rsvp-button" onClick={close} disabled={Boolean(busy)}>
                Cancel
              </button>
              <button type="submit" className="rsvp-button rsvp-button--primary" disabled={Boolean(busy)}>
                {busy === 'save' ? 'Saving…' : guest ? 'Save' : 'Add guest'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </dialog>
  );
}
