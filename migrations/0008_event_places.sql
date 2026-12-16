-- Where each event is, for the Travel page's itinerary map. The admin page looks the address up on
-- a map and stores where it found it. No address, no pin (the event is still listed).
ALTER TABLE events ADD COLUMN address TEXT;
ALTER TABLE events ADD COLUMN lat REAL;
ALTER TABLE events ADD COLUMN lng REAL;

-- The venues already on the schedule (public places). The bus pick-up has no address yet: it's
-- listed without a pin until one is added on the admin page.
UPDATE events SET address = '1 Dr Carlton B Goodlett Pl, San Francisco, CA 94102', lat = 37.77929, lng = -122.41925
  WHERE slug = 'courthouse' AND address IS NULL;
UPDATE events SET address = '199 Gough St, San Francisco, CA 94102', lat = 37.77487, lng = -122.42281
  WHERE slug = 'immediate_family_dinner' AND address IS NULL;
UPDATE events SET address = '3331 St Helena Hwy N, St Helena, CA 94574', lat = 38.53556, lng = -122.52917
  WHERE slug = 'wine_tasting' AND address IS NULL;
UPDATE events SET address = '7377 St Helena Hwy, Napa, CA 94558', lat = 38.41574, lng = -122.38563
  WHERE slug = 'vineyard_dinner' AND address IS NULL;
