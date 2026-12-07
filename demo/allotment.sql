-- The demo's sample database: a made-up allotment society (plots, members, harvests), nothing real. Loaded into its own
-- database ("allotment") of the demo's PostgreSQL; the web app reads it as the user allotment_reader, which may only read.
CREATE TABLE members (
  id integer PRIMARY KEY,
  name text NOT NULL,
  joined date NOT NULL,
  role text NOT NULL
);
CREATE TABLE plots (
  id integer PRIMARY KEY,
  number text NOT NULL,
  size_m2 integer NOT NULL,
  rent numeric(6,2) NOT NULL,
  holder_id integer REFERENCES members(id)
);
CREATE TABLE harvests (
  id integer PRIMARY KEY,
  plot_id integer NOT NULL REFERENCES plots(id),
  crop text NOT NULL,
  kg numeric(6,1) NOT NULL,
  harvested_on date NOT NULL
);
INSERT INTO members (id, name, joined, role) VALUES
  (1, 'Ada Hale', '2019-03-02', 'Chair'),
  (2, 'Ben Moss', '2020-05-14', 'Treasurer'),
  (3, 'Cleo Park', '2021-04-10', 'Member'),
  (4, 'Dev Rowan', '2022-02-20', 'Member'),
  (5, 'Esme Lake', '2023-06-01', 'Secretary'),
  (6, 'Finn Hart', '2024-03-15', 'Member');
INSERT INTO plots (id, number, size_m2, rent, holder_id) VALUES
  (1, 'A1', 125, 40.00, 1),
  (2, 'A2', 125, 40.00, 2),
  (3, 'B1', 250, 70.00, 3),
  (4, 'B2', 250, 70.00, 4),
  (5, 'C1', 60, 25.00, 5),
  (6, 'C2', 60, 25.00, 6),
  (7, 'C3', 60, 25.00, NULL);
INSERT INTO harvests (id, plot_id, crop, kg, harvested_on) VALUES
  (1, 1, 'Potatoes', 42.5, '2026-08-20'),
  (2, 1, 'Beans', 8.0, '2026-07-30'),
  (3, 2, 'Tomatoes', 18.2, '2026-08-15'),
  (4, 3, 'Potatoes', 61.0, '2026-08-22'),
  (5, 3, 'Onions', 12.4, '2026-07-18'),
  (6, 4, 'Squash', 25.7, '2026-09-10'),
  (7, 5, 'Beans', 5.5, '2026-07-28'),
  (8, 6, 'Tomatoes', 9.9, '2026-08-12'),
  (9, 2, 'Potatoes', 30.0, '2026-08-25'),
  (10, 4, 'Onions', 14.1, '2026-07-20');
