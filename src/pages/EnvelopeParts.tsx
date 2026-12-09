import type { CSSProperties, ReactNode } from 'react';
import {
  DetailsTag,
  EnvelopeArt,
  Napkin,
  PlaceCard,
  SealFace,
  Sprig,
  Toile,
  WelcomeLetter,
} from '../components/EnvelopeSpread';
import { HeadlineLetterpress, HeadlinePostmark, HeadlineRibbon, Postmark } from '../components/HeadlineIdeas';
import { PhotoAlbum } from '../components/PhotoAlbum';
import { PhotoStack } from '../components/PhotoStack';
import { RsvpStamp } from '../components/RsvpStamp';
import { DEFAULT_WEEKEND_POLAROID_DATE, DEFAULT_WEEKEND_POLAROID_PUBLIC_ID, HOME_GALLERY_PUBLIC_IDS } from '../config/homePhotos';
import { WELCOME_DEFAULTS } from '../guests/shared';
import { useGuest } from '../hooks/useGuest';
import { resolveAsset } from '../utils/asset';

const goldenGateMask = { '--ornament-mask': `url(${resolveAsset('/golden-gate.png')})` } as CSSProperties;

const photos = [
  { publicId: DEFAULT_WEEKEND_POLAROID_PUBLIC_ID, dateText: DEFAULT_WEEKEND_POLAROID_DATE, alt: 'Emily and Arden' },
  ...HOME_GALLERY_PUBLIC_IDS.map((publicId) => ({ publicId, alt: '' })),
];

/** The album gets the guest's own polaroids first, as Home's stack does. */
function useAlbumPhotos() {
  const guest = useGuest();
  const own = guest?.polaroids ?? [];
  const seen = new Set<string>();
  return [...own.map(({ publicId, dateText }) => ({ publicId, dateText, alt: '' })), ...photos].filter(
    ({ publicId }) => !seen.has(publicId) && seen.add(publicId),
  );
}

function Part({ n, name, note, wide, open, stage, children }: {
  n: number;
  name: string;
  note: string;
  wide?: boolean;
  open?: boolean;
  /** A stage variant (envelope-parts__stage--…). */
  stage?: string;
  children: ReactNode;
}) {
  return (
    <section className={`envelope-parts__part${wide ? ' envelope-parts__part--wide' : ''}`}>
      <div
        className={`envelope-parts__stage${stage ? ` envelope-parts__stage--${stage}` : ''}`}
        data-phase={open ? 'open' : undefined}
      >
        {children}
      </div>
      <h2 className="envelope-parts__name">
        <span>{n}.</span> {name}
      </h2>
      <p className="envelope-parts__note">{note}</p>
    </section>
  );
}

/**
 * A mock page (not in the menu) laying out each piece of Home's welcome envelope and spread on its
 * own, numbered, so they can be reviewed one by one. Uses the signed-in guest's letter and name.
 */
export default function EnvelopeParts() {
  const guest = useGuest();
  const albumPhotos = useAlbumPhotos();
  const name = guest ? `${guest.first} ${guest.last}` : 'Guest Name';
  return (
    <main className="envelope-parts" style={goldenGateMask}>
      <header className="envelope-parts__header">
        <h1>The envelope, piece by piece</h1>
        <p>Each piece of Home’s welcome envelope and what comes out of it, on its own.</p>
      </header>
      <div className="envelope-parts__grid">
        <Part n={1} name="Envelope, sealed" note="Toile-lined envelope; double rule on the flap, “Click here” in Parisienne, sage wax seal.">
          <EnvelopeArt />
        </Part>
        <Part n={2} name="Envelope, open" note="As it rests in the spread: flap up, liner showing, the seal cracked." open>
          <EnvelopeArt />
        </Part>
        <Part n={3} name="Liner toile" note="Ivory Golden Gate sketch in staggered rows on sage, inside the flap and pocket.">
          <div className="envelope-parts__swatch">
            <Toile />
          </div>
        </Part>
        <Part n={4} name="Wax seal" note="Sage wax, pressed E&A; on the envelope (it cracks in two) and on the place card.">
          <span className="envelope-parts__seal">
            <SealFace />
          </span>
        </Part>
        <Part
          n={5}
          name="Welcome letter"
          note="Heavy card, scooped corners, a double rule following them. The guest’s own message."
          wide
        >
          <WelcomeLetter
            greeting={guest?.welcomeGreetingText ?? WELCOME_DEFAULTS.greeting}
            body={guest?.welcomeBodyText ?? WELCOME_DEFAULTS.body}
            signature={guest?.welcomeSignatureText ?? WELCOME_DEFAULTS.signature}
          />
        </Part>
        <Part n={6} name="Place card" note="The guest’s name in script with a dotted rule, pressed with the seal; comes out with the letter.">
          <PlaceCard name={name} />
        </Part>
        <Part n={7} name="Linen napkin" note="Pale sage linen folded in four, hemstitched, E&A worked in one corner. Sits under the letter.">
          <Napkin />
        </Part>
        <Part n={8} name="Olive sprig" note="Olive leaves, a side shoot, small white blossoms and a tendril. Lies across the letter’s corner.">
          <Sprig />
        </Part>
        <Part n={9} name="“The details” tag" note="Card-stock luggage tag on red twine; links to the Schedule.">
          <DetailsTag interactive />
        </Part>
        <Part n={10} name="Polaroids and RSVP stamp" note="The existing polaroid stack (tap to shuffle) and RSVP stamp, unchanged.">
          <div className="letter-envelope__photos">
            <PhotoStack photos={photos} />
            <RsvpStamp interactive />
          </div>
        </Part>
        <Part
          n={11}
          name="Idea: photo album instead of the polaroids"
          note="The same photos in a ring-bound album, one to a page, held by photo corners. Click to turn the page: it goes up over the rings and round to the back."
          wide
        >
          <PhotoAlbum photos={albumPhotos} />
        </Part>
        <Part
          n={12}
          name="Headline idea A: sage ribbon"
          note="“We’re getting” in engraved small caps over “married!” in the place card’s script, in sage ink; the ribbon kept, in sage satin."
          wide
          stage="headline"
        >
          <HeadlineRibbon />
          <EnvelopeArt />
        </Part>
        <Part
          n={13}
          name="Headline idea B: letterpress (chosen, now on Home)"
          note="The same title; no ribbon. The place and date in small caps between the two towers of a little Golden Gate Bridge, its deck running out either side as the rule."
          wide
          stage="headline"
        >
          <HeadlineLetterpress />
          <EnvelopeArt />
        </Part>
        <Part
          n={14}
          name="Headline idea C: postmark"
          note="The same title; the place and date move to a postmark inked over the sealed envelope’s corner, with wavy cancellation lines, as if it came in the post."
          wide
          stage="headline"
        >
          <HeadlinePostmark />
          <div className="hl-posted">
            <EnvelopeArt />
            <Postmark />
          </div>
        </Part>
      </div>
    </main>
  );
}
