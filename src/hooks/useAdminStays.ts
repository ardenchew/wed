import { useEffect, useState } from 'react';
import { fetchAdminStays } from '../api/guests';
import type { GuestStay } from '../guests/shared';
import { useUser } from './useUser';

/**
 * The homes guests can be invited to stay in, for the admin page. Null until loaded (or if they
 * can't be): the guest dialog then leaves each guest's stay as it was.
 */
export function useAdminStays(): GuestStay[] | null {
  const { user, password } = useUser();
  const slug = user?.slug;
  const [stays, setStays] = useState<GuestStay[] | null>(null);

  useEffect(() => {
    if (!slug || !password) return;
    let cancelled = false;
    fetchAdminStays({ slug, password }).then(
      (loaded) => {
        if (!cancelled) setStays(loaded);
      },
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [slug, password]);

  return stays;
}
