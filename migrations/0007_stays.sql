-- Homes some guests are invited to stay in, instead of a hotel. A guest with a stay sees it first
-- on the Travel page's Lodging tab ("You're kindly invited to stay..."), with the hotels still
-- listed. Only the guests assigned to a stay are ever sent its address.
--
-- The rows themselves are private (real home addresses) and this repository is public, so they're
-- added straight to the database, not here. Guests are assigned on the admin page.
CREATE TABLE stays (
  slug       TEXT PRIMARY KEY,
  -- As the map's house tag and the card's title: "Emily and Arden's home".
  name       TEXT NOT NULL,
  -- The card's first line: "You're kindly invited to stay with Emily and Arden."
  invitation TEXT NOT NULL,
  address    TEXT NOT NULL,
  lat        REAL NOT NULL,
  lng        REAL NOT NULL
);

ALTER TABLE guests ADD COLUMN stay_slug TEXT REFERENCES stays(slug);
