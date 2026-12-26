import type { ApiEvent } from '../src/events/shared';
import { displayName } from '../src/guests/shared';
import { formatPhone, type PartyMemberRsvp, type PartyRsvpResponse } from '../src/rsvp/shared';
import type { Env } from './http';

const FROM = { name: 'Wedding RSVPs', email: 'rsvp@emilyandarden.com' };

const answerText = (answer: boolean | undefined) => (answer === undefined ? 'no answer' : answer ? 'yes' : 'no');

/** `yes` for a first answer, `yes → no` for a changed one. */
const change = (before: string | null, after: string) => (before === null ? after : `${before} → ${after}`);

/** One line per thing that differs between a guest's saved RSVP before and after; empty if nothing does. */
function memberChanges(before: PartyMemberRsvp, after: PartyMemberRsvp, events: ApiEvent[]): string[] {
  const lines: string[] = [];
  for (const event of events) {
    const [was, now] = [before.responses[event.slug], after.responses[event.slug]];
    if (was !== now) lines.push(`${event.name}: ${change(was === undefined ? null : answerText(was), answerText(now))}`);
  }
  if (before.dietary !== after.dietary) {
    lines.push(`Dietary: ${change(before.dietary, after.dietary ?? 'none')}`);
  }
  if (before.phone !== after.phone) {
    lines.push(`Phone: ${change(before.phone && formatPhone(before.phone), after.phone ? formatPhone(after.phone) : 'none')}`);
  }
  return lines;
}

/** The email describing a save, or null if it changed nothing. */
export function rsvpEmail(
  before: PartyMemberRsvp[],
  { self, party, events }: PartyRsvpResponse,
): { subject: string; text: string } | null {
  const previous = new Map(before.map((member) => [member.slug, member]));
  const sections: string[] = [];
  let isUpdate = false;
  for (const member of party) {
    const old = previous.get(member.slug);
    const lines = old ? memberChanges(old, member, events) : [];
    if (!old || lines.length === 0) continue;
    if (old.updatedAt) isUpdate = true;
    sections.push([displayName(member), ...lines.map((line) => `  ${line}`)].join('\n'));
  }
  const submitter = party.find((member) => member.slug === self);
  if (sections.length === 0 || !submitter) return null;

  const name = displayName(submitter);
  return {
    subject: isUpdate ? `${name} updated their RSVP` : `${name} RSVP’d`,
    text: `${sections.join('\n\n')}\n\nSubmitted by ${name}.\n`,
  };
}

/**
 * Emails everyone in NOTIFY_EMAILS about a saved RSVP. Never throws: the RSVP is already saved, so a
 * failed email is only logged. Each address is sent separately so one failing doesn't stop the others.
 */
export async function notifyRsvp(env: Env, before: PartyMemberRsvp[], after: PartyRsvpResponse): Promise<void> {
  try {
    const recipients = (env.NOTIFY_EMAILS ?? '')
      .split(',')
      .map((address) => address.trim())
      .filter(Boolean);
    const email = rsvpEmail(before, after);
    if (!email || recipients.length === 0) return;

    const results = await Promise.allSettled(recipients.map((to) => env.EMAIL.send({ from: FROM, to, ...email })));
    for (const result of results) {
      if (result.status === 'rejected') console.error('RSVP email failed', result.reason);
    }
  } catch (error) {
    console.error('RSVP email failed', error);
  }
}
