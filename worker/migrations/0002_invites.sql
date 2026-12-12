-- One row for each invitation. A reply is stored in rsvps with its id set to the
-- invitation's code, so each invitation has one reply and replying again updates it.
CREATE TABLE invites (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,              -- who it is for, like "The Lee Family"
  seats INTEGER NOT NULL,          -- how many people it covers
  created_at TEXT NOT NULL         -- UTC
);
