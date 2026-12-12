CREATE TABLE rsvps (
  id TEXT PRIMARY KEY,             -- made by the form, so a retry never saves the same reply twice
  created_at TEXT NOT NULL,        -- UTC
  name TEXT NOT NULL,
  attending INTEGER NOT NULL,      -- 1 yes, 0 no
  guests TEXT NOT NULL,            -- JSON list of the other people in the group
  diet TEXT NOT NULL,
  note TEXT NOT NULL
);
