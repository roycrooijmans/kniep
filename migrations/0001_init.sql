-- Core schema. All monetary amounts are integer euro cents.

CREATE TABLE households (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES households(id),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE accounts (
  id INTEGER PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES households(id),
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('checking', 'savings')),
  in_budget INTEGER NOT NULL DEFAULT 1 CHECK (in_budget IN (0, 1)),
  opening_balance_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES households(id),
  parent_id INTEGER REFERENCES categories(id),
  name TEXT NOT NULL,
  carryover INTEGER NOT NULL DEFAULT 0 CHECK (carryover IN (0, 1)),
  target_cents INTEGER,
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
);

CREATE TABLE category_rules (
  id INTEGER PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES households(id),
  match_pattern TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id)
);

CREATE TABLE import_batches (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  imported_at TEXT NOT NULL DEFAULT (datetime('now')),
  row_count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE transactions (
  id INTEGER PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES households(id),
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  date TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense', 'transfer')),
  category_id INTEGER REFERENCES categories(id),
  description TEXT,
  source TEXT NOT NULL CHECK (source IN ('manual', 'import')),
  import_batch_id INTEGER REFERENCES import_batches(id),
  transfer_pair_id INTEGER REFERENCES transactions(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_transactions_account_date ON transactions(account_id, date);
CREATE INDEX idx_transactions_household_date ON transactions(household_id, date);

CREATE TABLE budget_templates (
  id INTEGER PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES households(id),
  name TEXT NOT NULL
);

CREATE TABLE budget_template_lines (
  id INTEGER PRIMARY KEY,
  template_id INTEGER NOT NULL REFERENCES budget_templates(id),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  amount_cents INTEGER NOT NULL,
  priority INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE budget_months (
  id INTEGER PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES households(id),
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  based_on_template_id INTEGER REFERENCES budget_templates(id),
  UNIQUE (household_id, year, month)
);

CREATE TABLE budget_month_lines (
  id INTEGER PRIMARY KEY,
  budget_month_id INTEGER NOT NULL REFERENCES budget_months(id),
  category_id INTEGER NOT NULL REFERENCES categories(id),
  allocated_cents INTEGER NOT NULL DEFAULT 0,
  funded_cents INTEGER NOT NULL DEFAULT 0,
  priority INTEGER NOT NULL DEFAULT 0,
  UNIQUE (budget_month_id, category_id)
);

CREATE TABLE planned_items (
  id INTEGER PRIMARY KEY,
  household_id INTEGER NOT NULL REFERENCES households(id),
  description TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  category_id INTEGER REFERENCES categories(id),
  recurrence TEXT NOT NULL CHECK (recurrence IN ('monthly', 'once')),
  next_due_date TEXT NOT NULL,
  archived INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1))
);
