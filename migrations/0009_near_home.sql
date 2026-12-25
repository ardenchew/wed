-- Some guests aren't staying at a home in `stays`, but want to be close to it. A guest with a
-- `near_slug` sees that home on the Travel map as a landmark (no invitation to stay, and they're
-- never sent its address), with the best hotel for walking there starred on the Lodging tab.
-- `stay_slug` wins if a guest somehow has both.
ALTER TABLE guests ADD COLUMN near_slug TEXT REFERENCES stays(slug);

-- The hotel to star for them: an id from NEARBY_HOTELS in src/config/travel.ts. Set straight in
-- the database, like the stays themselves, so this public repository doesn't say what's near them.
ALTER TABLE stays ADD COLUMN best_hotel TEXT;
