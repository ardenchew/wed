-- Some events don't ask guests to RSVP (e.g. the bus pick-up): they still show on the schedule
-- of everyone invited, but the RSVP form, statuses and counts leave them out.
ALTER TABLE events ADD COLUMN rsvp_required INTEGER NOT NULL DEFAULT 1 CHECK (rsvp_required IN (0, 1));

UPDATE events SET rsvp_required = 0 WHERE slug = 'bus_pick_up';
