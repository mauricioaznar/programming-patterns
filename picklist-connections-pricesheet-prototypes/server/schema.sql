-- Resembles the real schema's shape. Names are ours.

CREATE TABLE IF NOT EXISTS attribute_definitions (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,                       -- the list name
  kind        TEXT NOT NULL CHECK (kind IN ('good', 'service')),
  data_type   TEXT NOT NULL DEFAULT 'dropdown'
              CHECK (data_type IN ('dropdown', 'boolean', 'date', 'number')),
  sort_order  INT  NOT NULL                               -- connections go low -> high
);

-- Values for attribute definitions of data_type 'dropdown'.
CREATE TABLE IF NOT EXISTS picklist_values (
  id                      SERIAL PRIMARY KEY,
  attribute_definition_id INT  NOT NULL REFERENCES attribute_definitions(id) ON DELETE CASCADE,
  code                    TEXT NOT NULL,
  label                   TEXT NOT NULL,
  sort_order              INT  NOT NULL DEFAULT 0,
  active                  BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE (attribute_definition_id, code)
);

-- Directed edge between two values of different lists.
CREATE TABLE IF NOT EXISTS picklist_value_connections (
  id            SERIAL PRIMARY KEY,
  from_value_id INT NOT NULL REFERENCES picklist_values(id) ON DELETE CASCADE,
  to_value_id   INT NOT NULL REFERENCES picklist_values(id) ON DELETE CASCADE,
  UNIQUE (from_value_id, to_value_id),
  CHECK (from_value_id <> to_value_id)
);

CREATE TABLE IF NOT EXISTS pricesheets (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  price      NUMERIC(12, 2) NOT NULL,
  currency   TEXT NOT NULL,
  valid_from DATE NOT NULL,
  valid_to   DATE
);

-- One value per list per pricesheet; bucket says whether it constrains the price.
CREATE TABLE IF NOT EXISTS pricesheet_selections (
  pricesheet_id           INT  NOT NULL REFERENCES pricesheets(id) ON DELETE CASCADE,
  attribute_definition_id INT  NOT NULL REFERENCES attribute_definitions(id),
  picklist_value_id       INT  NOT NULL REFERENCES picklist_values(id),
  bucket                  TEXT NOT NULL CHECK (bucket IN ('price', 'non_price')),
  PRIMARY KEY (pricesheet_id, attribute_definition_id)
);

-- List -> list link. By default the child is a sublist: it only appears once any value of
-- the parent list is picked. A list with several parents appears when any is picked.
CREATE TABLE IF NOT EXISTS attribute_definition_connections (
  parent_attribute_definition_id INT NOT NULL REFERENCES attribute_definitions(id) ON DELETE CASCADE,
  child_attribute_definition_id  INT NOT NULL REFERENCES attribute_definitions(id) ON DELETE CASCADE,
  PRIMARY KEY (parent_attribute_definition_id, child_attribute_definition_id),
  CHECK (parent_attribute_definition_id <> child_attribute_definition_id)
);

-- Values inherit list links: every parent value connects to every child value.
-- unlocks = TRUE also makes the child a sublist (hidden until the parent has a pick).
ALTER TABLE attribute_definition_connections
  ADD COLUMN IF NOT EXISTS unlocks BOOLEAN NOT NULL DEFAULT TRUE;

-- Seed version: when the seed's shape changes, the db is wiped and reseeded.
CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
