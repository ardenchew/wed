import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent } from 'react';
import { EVENT_TIME_ZONE } from '../config/events';
import { ApiError } from '../api/client';
import { RulePoppy } from './Headline';
import { NotchedFrame } from './NotchedFrame';
import { RsvpCheers } from './RsvpCheers';
import { statusLabel } from '../rsvp/labels';
import {
  DIETARY_MAX_LENGTH,
  formatPhone,
  normalizePhone,
  rsvpStatus,
  type GuestRsvpUpdate,
  type PartyMemberRsvp,
  type PartyRsvpResponse,
  type RsvpStatus,
  type RsvpUpdateRequest,
} from '../rsvp/shared';
import { resolveAsset } from '../utils/asset';

/** The Schedule's day card again: its scooped corners, two hairlines, and the vine along the top. */
const CARD_NOTCH = 22;
const CARD_RULES = [0.5, 5.5];
const vineMask = { '--vine-mask': `url(${resolveAsset('/vine-frame.svg')})` } as CSSProperties;

type Step = 'review' | 'who' | 'respond' | 'done';
type Mode = 'all' | 'perEvent';

interface Draft {
  /** Event slug → answer; `undefined` = not answered. */
  responses: Record<string, boolean | undefined>;
  phone: string;
  /** Whether the "Dietary restrictions" option is ticked (it reveals the text field). */
  hasDietary: boolean;
  dietary: string;
}

interface RsvpModalProps {
  data: PartyRsvpResponse | null;
  loading: boolean;
  loadError: ApiError | null;
  onRetry: () => void;
  onSave: (update: RsvpUpdateRequest) => Promise<PartyRsvpResponse>;
  onSignInAgain: () => void;
  onClose: () => void;
}

const eventWhenFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: EVENT_TIME_ZONE,
});

function formatEventWhen(startTime: string): string {
  const parts = eventWhenFormatter.formatToParts(new Date(startTime));
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  const minute = get('minute');
  const time = `${get('hour')}${minute === '00' ? '' : `:${minute}`}${get('dayPeriod').toLowerCase()}`;
  return `${get('weekday')}, ${get('month')} ${get('day')} · ${time}`;
}

function StatusChip({ member }: { member: Pick<PartyMemberRsvp, 'events' | 'responses'> }) {
  const status: RsvpStatus = rsvpStatus(member);
  return <span className={`rsvp-chip rsvp-chip--${status}`}>{statusLabel(member)}</span>;
}

function isMixed(member: PartyMemberRsvp): boolean {
  const answers = new Set(member.events.map((slug) => member.responses[slug]));
  return answers.size > 1;
}

/** Whether a guest has answered for at least one of their events. */
function hasAnswered(member: PartyMemberRsvp): boolean {
  return member.events.some((slug) => member.responses[slug] !== undefined);
}

/** In "all events" mode: true / false when every event has that answer, otherwise undefined. */
function allChoice(draft: Draft, events: string[]): boolean | undefined {
  const first = draft.responses[events[0]];
  return events.every((slug) => draft.responses[slug] === first) ? first : undefined;
}

function attendsAny(member: PartyMemberRsvp, draft: Draft): boolean {
  return member.events.some((slug) => draft.responses[slug] === true);
}

function initialDrafts(party: PartyMemberRsvp[]): Record<string, Draft> {
  return Object.fromEntries(
    party.map((member) => [
      member.slug,
      {
        responses: { ...member.responses },
        phone: member.phone ? formatPhone(member.phone) : '',
        hasDietary: Boolean(member.dietary),
        dietary: member.dietary ?? '',
      },
    ]),
  );
}

function ChoiceButtons({
  name,
  value,
  onChange,
  yesLabel,
  noLabel,
  labelledBy,
}: {
  name: string;
  value: boolean | undefined;
  onChange: (value: boolean) => void;
  yesLabel: string;
  noLabel: string;
  labelledBy: string;
}) {
  return (
    <div className="rsvp-choice" role="radiogroup" aria-labelledby={labelledBy}>
      {[true, false].map((option) => (
        <label
          key={String(option)}
          className={`rsvp-choice__option${value === option ? ' is-selected' : ''}${
            option ? ' rsvp-choice__option--yes' : ' rsvp-choice__option--no'
          }`}
        >
          <input
            type="radio"
            name={name}
            checked={value === option}
            onChange={() => onChange(option)}
          />
          {option ? yesLabel : noLabel}
        </label>
      ))}
    </div>
  );
}

interface RsvpFlowProps {
  data: PartyRsvpResponse;
  formId: string;
  saving: boolean;
  setSaving: (saving: boolean) => void;
  onSave: (update: RsvpUpdateRequest) => Promise<PartyRsvpResponse>;
  onClose: () => void;
}

/** The form itself. Mounted only once the party has loaded, so its state seeds from `data`. */
function RsvpFlow({ data, formId, saving, setSaving, onSave, onClose }: RsvpFlowProps) {
  const party = data.party;
  const self = data.self;
  // The API sends the details of every event anyone in the party is invited to.
  const eventsBySlug = useMemo(() => new Map(data.events.map((event) => [event.slug, event])), [data.events]);
  const eventName = (slug: string) => eventsBySlug.get(slug)?.name ?? 'this event';
  const firstStep: Step = party.length > 1 ? 'who' : 'respond';
  // Once anyone in the party has answered, open on what they said rather than the start of the
  // form, so nobody wonders whether their RSVP went through.
  // Any answer counts, even a lone "no" with the other events left blank (which rsvpStatus still
  // calls pending).
  const answered = party.some(hasAnswered);
  const [step, setStep] = useState<Step>(answered ? 'review' : firstStep);
  const [selected, setSelected] = useState<Set<string>>(() => new Set([self]));
  const [mode, setMode] = useState<Mode>(() => {
    const me = party.find((member) => member.slug === self);
    return me && isMixed(me) ? 'perEvent' : 'all';
  });
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => initialDrafts(party));
  const [error, setError] = useState<{ message: string; guest?: string } | null>(null);
  /** The form was opened on one guest from the review list, so Back returns there, not to "who". */
  const [editingOne, setEditingOne] = useState(false);

  const selectedMembers = party.filter((member) => selected.has(member.slug));

  const toggleSelected = (slug: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });
  };

  const updateDraft = (slug: string, change: (draft: Draft) => Draft) => {
    setDrafts((current) => ({ ...current, [slug]: change(current[slug]) }));
    if (error?.guest === slug) setError(null);
  };

  const setAll = (member: PartyMemberRsvp, attending: boolean) =>
    updateDraft(member.slug, (draft) => ({
      ...draft,
      responses: Object.fromEntries(member.events.map((slug) => [slug, attending])),
    }));

  const setOne = (member: PartyMemberRsvp, event: string, attending: boolean) =>
    updateDraft(member.slug, (draft) => ({
      ...draft,
      responses: { ...draft.responses, [event]: attending },
    }));

  /** Back to the saved answers, letting go of any unsaved changes in the form. */
  const backToReview = () => {
    setError(null);
    setDrafts(initialDrafts(party));
    setSelected(new Set([self]));
    setEditingOne(false);
    setStep('review');
  };

  /** Straight from the review list to one guest's answers. */
  const editMember = (member: PartyMemberRsvp) => {
    setError(null);
    setSelected(new Set([member.slug]));
    setMode(isMixed(member) ? 'perEvent' : 'all');
    setEditingOne(true);
    setStep('respond');
  };

  const goToRespond = () => {
    setError(null);
    // Event-by-event is the only way to show someone's mixed answers faithfully.
    if (selectedMembers.some(isMixed)) setMode('perEvent');
    setStep('respond');
  };

  /** First selected guest who is attending something but has no valid phone number yet. */
  const missingPhoneFor = selectedMembers.find((member) => {
    const draft = drafts[member.slug];
    return attendsAny(member, draft) && !normalizePhone(draft.phone);
  });

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const guests: GuestRsvpUpdate[] = [];
    for (const member of selectedMembers) {
      const draft = drafts[member.slug];
      const name = member.first;
      let responses: Record<string, boolean>;
      if (mode === 'all') {
        const choice = allChoice(draft, member.events);
        if (choice === undefined) {
          setError({ message: `Choose whether ${name} is attending.`, guest: member.slug });
          return;
        }
        responses = Object.fromEntries(member.events.map((slug) => [slug, choice]));
      } else {
        responses = Object.fromEntries(
          member.events
            .filter((slug) => draft.responses[slug] !== undefined)
            .map((slug) => [slug, draft.responses[slug] as boolean]),
        );
        if (Object.keys(responses).length === 0) {
          setError({ message: `Answer at least one event for ${name}.`, guest: member.slug });
          return;
        }
      }

      const attending = Object.values(responses).some(Boolean);
      const phone = draft.phone.trim();
      if (attending && !phone) {
        setError({ message: `Add a phone number for ${name}.`, guest: member.slug });
        return;
      }
      if (phone && !normalizePhone(phone)) {
        setError({ message: `That phone number for ${name} doesn’t look right.`, guest: member.slug });
        return;
      }
      guests.push({
        slug: member.slug,
        responses,
        ...(phone ? { phone } : {}),
        // Only asked of guests who are attending; a decline leaves any stored answer alone.
        // Unticking the option clears any stored answer.
        ...(attending ? { dietary: draft.hasDietary ? draft.dietary.trim() : '' } : {}),
      });
    }

    setSaving(true);
    try {
      const result = await onSave({ guests });
      setDrafts(initialDrafts(result.party));
      setStep('done');
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null;
      setError({
        message: apiError?.message ?? 'Something went wrong. Please try again.',
        guest: apiError?.guest,
      });
    } finally {
      setSaving(false);
    }
  };

  if (step === 'review') {
    const pending = party.filter((member) => !hasAnswered(member));
    const lead =
      party.length === 1
        ? 'You’ve RSVP’d.'
        : pending.length === 0
          ? 'Your party has RSVP’d.'
          : 'Here’s where your party’s RSVP stands.';
    const change = () => {
      setError(null);
      // Finishing: start with whoever still hasn't answered.
      if (pending.length > 0) setSelected(new Set(pending.map((member) => member.slug)));
      setStep(firstStep);
    };
    return (
      <div className="rsvp-modal__done">
        <p className="rsvp-modal__lead">{lead}</p>
        <ul className="rsvp-summary">
          {party.map((member) => {
            const attending = member.events.some((slug) => member.responses[slug] === true);
            return (
              <li key={member.slug} className="rsvp-summary__member">
                {/* The whole entry opens this guest's answers (the button stretches over it). */}
                <button
                  type="button"
                  className="rsvp-summary__row rsvp-summary__row--plain rsvp-summary__edit"
                  onClick={() => editMember(member)}
                  aria-label={`Edit ${member.first} ${member.last}’s RSVP`}
                >
                  <span className="rsvp-summary__name">
                    {member.first} {member.last}
                    {party.length > 1 && member.slug === self && (
                      <span className="rsvp-party__you"> (you)</span>
                    )}
                    <svg className="rsvp-summary__pencil" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
                    </svg>
                  </span>
                  <StatusChip member={member} />
                </button>
                {/* Their status says what they answered; below it, the details they gave. */}
                <dl className="rsvp-summary__details">
                  {attending && member.dietary && (
                    <div className="rsvp-summary__detail">
                      <dt>Dietary</dt>
                      <dd>{member.dietary}</dd>
                    </div>
                  )}
                  {member.phone && (
                    <div className="rsvp-summary__detail">
                      <dt>Mobile</dt>
                      <dd>{formatPhone(member.phone)}</dd>
                    </div>
                  )}
                </dl>
              </li>
            );
          })}
        </ul>
        <div className="rsvp-modal__footer">
          {pending.length > 0 ? (
            <>
              <button type="button" className="rsvp-button" onClick={onClose}>
                Close
              </button>
              <button type="button" className="rsvp-button rsvp-button--primary" onClick={change}>
                Finish RSVP
              </button>
            </>
          ) : (
            <>
              <button type="button" className="rsvp-button" onClick={change}>
                Change response
              </button>
              <button type="button" className="rsvp-button rsvp-button--primary" onClick={onClose}>
                Done
              </button>
            </>
          )}
        </div>
      </div>
    );
  }

  if (step === 'done') {
    const saved = party.filter((member) => selected.has(member.slug));
    // "See you soon" only fits if someone just saved is coming to something; a party that
    // declined everything gets the plain thank-you, with no glasses.
    const coming = saved.some((member) => member.events.some((slug) => member.responses[slug] === true));
    return (
      <div className="rsvp-modal__done">
        {coming ? (
          <div className="rsvp-confirm">
            <RsvpCheers />
            <h3 className="rsvp-confirm__title">See you soon!</h3>
            <p className="rsvp-confirm__note">Your RSVP is saved.</p>
          </div>
        ) : (
          <p className="rsvp-modal__lead">Thank you! Your RSVP is saved.</p>
        )}
        <ul className="rsvp-summary">
          {saved.map((member) => (
            <li key={member.slug} className="rsvp-summary__row">
              <span className="rsvp-summary__name">
                {member.first} {member.last}
              </span>
              <StatusChip member={member} />
            </li>
          ))}
        </ul>
        <p className="rsvp-modal__hint">You can change it any time from the Schedule page.</p>
        <div className="rsvp-modal__footer">
          <button type="button" className="rsvp-button rsvp-button--primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    );
  }

  if (step === 'who') {
    return (
      <>
        <p className="rsvp-modal__lead">Who are you responding for?</p>
        <ul className="rsvp-party">
          {party.map((member) => (
            <li key={member.slug}>
              <label className={`rsvp-party__row${selected.has(member.slug) ? ' is-selected' : ''}`}>
                <input
                  type="checkbox"
                  checked={selected.has(member.slug)}
                  onChange={() => toggleSelected(member.slug)}
                />
                <span className="rsvp-party__name">
                  {member.first} {member.last}
                  {member.slug === self && <span className="rsvp-party__you"> (you)</span>}
                </span>
                <StatusChip member={member} />
              </label>
            </li>
          ))}
        </ul>
        <div className="rsvp-modal__footer">
          {answered && (
            <button type="button" className="rsvp-button" onClick={backToReview}>
              Back
            </button>
          )}
          <button
            type="button"
            className="rsvp-button rsvp-button--primary"
            disabled={selected.size === 0}
            onClick={goToRespond}
          >
            Continue
          </button>
        </div>
      </>
    );
  }

  return (
    <form id={formId} onSubmit={handleSubmit} noValidate>
      <div className="rsvp-mode" role="radiogroup" aria-label="How would you like to respond?">
        {(
          [
            ['all', 'All events'],
            ['perEvent', 'Event by event'],
          ] as const
        ).map(([value, label]) => (
          <label key={value} className={`rsvp-mode__option${mode === value ? ' is-selected' : ''}`}>
            <input
              type="radio"
              name={`${formId}-mode`}
              checked={mode === value}
              onChange={() => setMode(value)}
            />
            {label}
          </label>
        ))}
      </div>

      {selectedMembers.map((member) => {
        const draft = drafts[member.slug];
        const headingId = `${formId}-${member.slug}`;
        const choice = allChoice(draft, member.events);
        const attendingAny = attendsAny(member, draft);
        const phoneValue = draft.phone.trim();
        const phoneInvalid = phoneValue !== '' && !normalizePhone(phoneValue);
        const hasError = error?.guest === member.slug;
        return (
          <fieldset
            key={member.slug}
            className={`rsvp-guest${hasError ? ' has-error' : ''}`}
            aria-describedby={hasError ? `${formId}-error` : undefined}
          >
            <legend className="rsvp-guest__name" id={headingId}>
              {member.first} {member.last}
              {member.slug === self && <span className="rsvp-party__you"> (you)</span>}
            </legend>

            {mode === 'all' ? (
              <>
                <ChoiceButtons
                  name={`${formId}-${member.slug}-all`}
                  value={choice}
                  onChange={(value) => setAll(member, value)}
                  yesLabel="Joyfully accepts"
                  noLabel="Regretfully declines"
                  labelledBy={headingId}
                />
                <p className="rsvp-guest__hint">
                  {member.events.length === 1
                    ? `For ${eventName(member.events[0])}.`
                    : `For all ${member.events.length} events ${member.first} is invited to.`}
                  {choice === undefined && member.events.some((slug) => draft.responses[slug] !== undefined)
                    ? ' Answers currently differ by event — choosing here replaces them all.'
                    : ''}
                </p>
              </>
            ) : (
              <ul className="rsvp-events">
                {member.events.map((slug) => {
                  const eventLabelId = `${headingId}-${slug}`;
                  const details = eventsBySlug.get(slug);
                  return (
                    <li key={slug} className="rsvp-events__row">
                      <div className="rsvp-events__label" id={eventLabelId}>
                        <span className="rsvp-events__name">{eventName(slug)}</span>
                        {details && <span className="rsvp-events__when">{formatEventWhen(details.start_time)}</span>}
                      </div>
                      <ChoiceButtons
                        name={`${formId}-${member.slug}-${slug}`}
                        value={draft.responses[slug]}
                        onChange={(value) => setOne(member, slug, value)}
                        yesLabel="Yes"
                        noLabel="No"
                        labelledBy={eventLabelId}
                      />
                    </li>
                  );
                })}
              </ul>
            )}

            {attendingAny && (
              <label className={`rsvp-phone${phoneInvalid ? ' is-invalid' : ''}`}>
                <span className="rsvp-phone__label">
                  Mobile number
                  <span className="rsvp-phone__required" aria-hidden="true">
                    {' '}
                    *
                  </span>
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete={member.slug === self ? 'tel' : 'off'}
                  value={draft.phone}
                  required
                  aria-required="true"
                  aria-invalid={phoneInvalid || phoneValue === ''}
                  aria-describedby={phoneInvalid ? `${headingId}-phone-hint` : undefined}
                  onChange={(e) => {
                    const phone = e.target.value;
                    updateDraft(member.slug, (current) => ({ ...current, phone }));
                  }}
                />
                {phoneInvalid && (
                  <span className="rsvp-phone__hint" id={`${headingId}-phone-hint`}>
                    Enter a full phone number, e.g. 415 555 0123.
                  </span>
                )}
              </label>
            )}

            {attendingAny && (
              <div className="rsvp-dietary">
                <label className="rsvp-dietary__toggle">
                  <input
                    type="checkbox"
                    checked={draft.hasDietary}
                    onChange={(e) => {
                      const hasDietary = e.target.checked;
                      updateDraft(member.slug, (current) => ({ ...current, hasDietary }));
                      // Ticking it reveals the field; put the cursor there once it renders.
                      if (hasDietary) {
                        requestAnimationFrame(() =>
                          document.getElementById(`${headingId}-dietary`)?.focus(),
                        );
                      }
                    }}
                  />
                  Dietary restrictions
                </label>
                {draft.hasDietary && (
                  <input
                    id={`${headingId}-dietary`}
                    className="rsvp-dietary__input"
                    type="text"
                    autoComplete="off"
                    maxLength={DIETARY_MAX_LENGTH}
                    aria-label={`Dietary restrictions for ${member.first}`}
                    value={draft.dietary}
                    onChange={(e) => {
                      const dietary = e.target.value;
                      updateDraft(member.slug, (current) => ({ ...current, dietary }));
                    }}
                  />
                )}
              </div>
            )}
          </fieldset>
        );
      })}

      {error && (
        <p className="rsvp-modal__error" id={`${formId}-error`} role="alert">
          {error.message}
        </p>
      )}

      <div className="rsvp-modal__footer">
        {/* Back to choosing who, or, for a guest on their own or one opened from the review list,
            back to the saved answers. */}
        {(party.length > 1 || answered) && (
          <button
            type="button"
            className="rsvp-button"
            onClick={() => {
              if (party.length > 1 && !editingOne) {
                setError(null);
                setStep('who');
              } else {
                backToReview();
              }
            }}
            disabled={saving}
          >
            Back
          </button>
        )}
        {missingPhoneFor && (
          <p className="rsvp-modal__footer-note" id={`${formId}-save-note`}>
            Add a mobile number for {missingPhoneFor.first} to save.
          </p>
        )}
        <button
          type="submit"
          className="rsvp-button rsvp-button--primary"
          disabled={saving || Boolean(missingPhoneFor)}
          aria-describedby={missingPhoneFor ? `${formId}-save-note` : undefined}
        >
          {saving ? 'Saving…' : 'Save RSVP'}
        </button>
      </div>
    </form>
  );
}

export function RsvpModal({
  data,
  loading,
  loadError,
  onRetry,
  onSave,
  onSignInAgain,
  onClose,
}: RsvpModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const formId = useId();
  const titleId = `${formId}-title`;
  const [saving, setSaving] = useState(false);

  // Open as a modal on mount; the parent unmounts this component to close it.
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

  // Clicks on the backdrop land on the <dialog> itself; clicks inside land on its children.
  const handleDialogClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget && !saving) onClose();
  };

  let body;
  if (data) {
    body = (
      <RsvpFlow
        data={data}
        formId={formId}
        saving={saving}
        setSaving={setSaving}
        onSave={onSave}
        onClose={onClose}
      />
    );
  } else if (loadError) {
    body = (
      <div className="rsvp-modal__message">
        <p>{loadError.message}</p>
        {loadError.status === 401 ? (
          <button type="button" className="rsvp-button rsvp-button--primary" onClick={onSignInAgain}>
            Sign in again
          </button>
        ) : (
          <button type="button" className="rsvp-button rsvp-button--primary" onClick={onRetry}>
            Try again
          </button>
        )}
      </div>
    );
  } else {
    body = (
      <div className="rsvp-modal__message" aria-live="polite">
        <p>{loading ? 'Loading your RSVP…' : 'Preparing your RSVP…'}</p>
      </div>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      className="rsvp-modal rsvp-card"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      onClick={handleDialogClick}
    >
      <div className="rsvp-modal__panel">
        <span className="rsvp-card__paper" aria-hidden="true">
          <NotchedFrame notch={CARD_NOTCH} insets={CARD_RULES} />
        </span>
        <span className="schedule__day-card-vine schedule__day-card-vine--top" aria-hidden="true">
          <span className="schedule__day-card-vine-art" style={vineMask} />
        </span>
        <header className="rsvp-modal__header">
          <h2 className="rsvp-modal__title" id={titleId}>
            <RulePoppy flip />
            RSVP
            <RulePoppy />
          </h2>
          <button
            type="button"
            className="rsvp-modal__close"
            aria-label="Close"
            onClick={onClose}
            disabled={saving}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </header>
        <div className="rsvp-modal__body">{body}</div>
      </div>
    </dialog>
  );
}
