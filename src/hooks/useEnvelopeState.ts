import { useSyncExternalStore } from 'react';

/**
 * Whether each guest's Home envelope is sealed, shared by the envelope and the menu's Welcome item.
 * `opening` means it was opened but the opening hasn't played to the end yet (for example, Welcome
 * was clicked on another page and Home is about to play it).
 *
 * Kept in memory on purpose: navigating around the site keeps an envelope open, but a fresh visit
 * starts sealed so the opening plays again. With reduced motion, envelopes start open.
 */
export type EnvelopeState = 'sealed' | 'opening' | 'open';

const states = new Map<string, EnvelopeState>();
const listeners = new Set<() => void>();

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function getEnvelopeState(recipient: string): EnvelopeState {
  return states.get(recipient) ?? (prefersReducedMotion() ? 'open' : 'sealed');
}

function setEnvelopeState(recipient: string, state: EnvelopeState) {
  if (getEnvelopeState(recipient) === state) return;
  states.set(recipient, state);
  listeners.forEach((listener) => listener());
}

/** Opens a sealed envelope; Home plays the opening (instantly with reduced motion). */
export function openEnvelope(recipient: string) {
  if (getEnvelopeState(recipient) !== 'sealed') return;
  setEnvelopeState(recipient, prefersReducedMotion() ? 'open' : 'opening');
}

/** Called by the envelope once its opening has finished. */
export function markEnvelopeOpened(recipient: string) {
  if (getEnvelopeState(recipient) === 'opening') setEnvelopeState(recipient, 'open');
}

export function sealEnvelope(recipient: string) {
  setEnvelopeState(recipient, 'sealed');
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Router state that asks Home to open the envelope once it has appeared. `AppRoutes` waits for the
 * page-transition splash to finish first, so the opening isn't hidden behind it.
 */
export interface OpenEnvelopeState {
  openEnvelope: true;
}

export function wantsEnvelopeOpen(state: unknown): state is OpenEnvelopeState {
  return (state as OpenEnvelopeState | null)?.openEnvelope === true;
}

export function useEnvelopeState(recipient: string): EnvelopeState {
  return useSyncExternalStore(
    subscribe,
    () => getEnvelopeState(recipient),
    () => 'sealed',
  );
}
