import { useOpenRsvp } from "../hooks/useOpenRsvp";
import { useRsvp } from "../hooks/useRsvp";
import { rsvpStatus } from "../rsvp/shared";

interface RsvpStampProps {
  /** False while it's still tucked in the envelope: shown, but not clickable or focusable. */
  interactive: boolean;
}

/** Hand-drawn ink marks: slightly uneven strokes, like a rubber stamp or a pen. */
const marks = {
  yes: <path d="M7.5 20.5c2.2 1.6 4.3 3.9 6 6.6 3.1-6.4 7.6-12.2 13.4-17.4" />,
  no: (
    <path d="M9 9.5c4.6 4.2 9.3 9 14.2 14.6M23.4 9c-4.8 4.4-9.6 9.6-14.6 15.4" />
  ),
};

/**
 * A postage stamp stuck on the corner of Home's polaroid stack. Until the guest has answered (or
 * if their RSVP can't be loaded) it asks them to RSVP; once they have, it stays as "RSVP'd" with
 * a check (attending any event) or an X (declined everything) and a small "edit" hint. Like
 * the site's other RSVP buttons, it opens the RSVP modal on the Schedule page.
 */
export function RsvpStamp({ interactive }: RsvpStampProps) {
  const { myRsvp, loading } = useRsvp();
  const openRsvp = useOpenRsvp();
  // Hidden while loading, so an answered guest never sees the plain stamp flash first.
  if (!myRsvp && loading) return null;

  const status = myRsvp ? rsvpStatus(myRsvp) : "pending";
  // Attending some-but-not-all events counts as yes, as on the Schedule page's indicator.
  const answer = status === "pending" ? null : status === "no" ? "no" : "yes";

  return (
    <button
      type="button"
      className="rsvp-stamp"
      onClick={openRsvp}
      tabIndex={interactive ? undefined : -1}
      aria-hidden={interactive ? undefined : true}
      aria-label={answer ? `RSVP’d ${answer} – edit your RSVP` : undefined}
      data-interactive={interactive || undefined}
    >
      <span className="rsvp-stamp__paper" aria-hidden="true" />
      {answer ? (
        <span className="rsvp-stamp__face" aria-hidden="true">
          <span className="rsvp-stamp__label rsvp-stamp__label--done">
            RSVP’d
          </span>
          <svg className="rsvp-stamp__mark" viewBox="0 0 32 32">
            {marks[answer]}
          </svg>
          <span className="rsvp-stamp__edit">
            <svg viewBox="0 0 24 24">
              <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />
            </svg>
            edit
          </span>
        </span>
      ) : (
        <span className="rsvp-stamp__face">
          <span className="rsvp-stamp__label">RSVP</span>
        </span>
      )}
    </button>
  );
}
