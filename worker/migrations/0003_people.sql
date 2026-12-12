-- Invitations now list each person by name, and a reply says which of them are coming.
-- The old tables were still empty when this was made.
DROP TABLE rsvps;
DROP TABLE invites;

CREATE TABLE invites (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,              -- how the invitation is greeted, like "Amy & Ben Lee"
  people TEXT NOT NULL,            -- JSON list: {"id": "a1", "name": "Amy Lee", "guest": false}
                                   -- guest is true when we don't know their name yet
  created_at TEXT NOT NULL         -- UTC
);

-- One reply for each invitation. Replying again replaces it.
CREATE TABLE replies (
  code TEXT PRIMARY KEY,
  coming TEXT NOT NULL,            -- JSON: the id of each person coming, with the name given for a guest
  diet TEXT NOT NULL,
  note TEXT NOT NULL,
  replied_at TEXT NOT NULL         -- UTC
);
