-- A guest's home address, for the Travel page's opening flight: a little plane flies from their
-- home to SFO. The admin page looks the address up on a map and stores where it is (rounded to
-- about 100m); guests only ever get their own home's location, rounded further. No address, no
-- flight.
ALTER TABLE guests ADD COLUMN home_address TEXT;
ALTER TABLE guests ADD COLUMN home_lat REAL;
ALTER TABLE guests ADD COLUMN home_lng REAL;
