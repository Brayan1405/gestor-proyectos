/* ============================================================
   Base de datos
============================================================ */
CREATE DATABASE IF NOT EXISTS gestor_ie
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE gestor_ie;

SET NAMES utf8mb4;
SET time_zone = '+00:00';

/* ============================================================
   FASE 1 — Núcleo (usuarios, cuentas, categorías, transacciones)
============================================================ */
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  api_key       VARCHAR(128) UNIQUE NULL,
  currency      CHAR(3) NOT NULL DEFAULT 'PEN',
  date_format   VARCHAR(20) NOT NULL DEFAULT 'DD/MM/YYYY',
  timezone      VARCHAR(64) NOT NULL DEFAULT 'America/Lima',
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS accounts (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  user_id         INT NOT NULL,
  name            VARCHAR(100) NOT NULL,
  type            ENUM('cash','bank','card','other') NOT NULL DEFAULT 'cash',
  initial_balance DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_accounts_user_name (user_id, name),
  KEY idx_accounts_user (user_id),
  CONSTRAINT fk_accounts_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS categories (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  name       VARCHAR(100) NOT NULL,
  kind       ENUM('IN','OUT') NOT NULL,
  color      CHAR(7) NOT NULL DEFAULT '#0d6efd',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_categories_user_name_kind (user_id, name, kind),
  KEY idx_categories_user (user_id),
  CONSTRAINT fk_categories_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS transactions (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  account_id  INT NOT NULL,
  category_id INT NOT NULL,
  tdate       DATE NOT NULL,
  ttype       ENUM('IN','OUT') NOT NULL,
  amount      DECIMAL(12,2) NOT NULL,
  note        VARCHAR(255) NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_tx_user_date (user_id, tdate),
  KEY idx_tx_user_acc (user_id, account_id),
  KEY idx_tx_user_cat (user_id, category_id),
  CONSTRAINT fk_tx_user      FOREIGN KEY (user_id) REFERENCES users(id)       ON DELETE CASCADE,
  CONSTRAINT fk_tx_account   FOREIGN KEY (account_id)  REFERENCES accounts(id)  ON DELETE CASCADE,
  CONSTRAINT fk_tx_category  FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/* ==================== Vistas usadas por el backend ==================== */
CREATE OR REPLACE VIEW v_account_balance AS
SELECT
  a.user_id,
  a.id  AS account_id,
  a.name AS account_name,
  a.type,
  (a.initial_balance
     + COALESCE(SUM(CASE WHEN t.ttype='IN'  THEN t.amount ELSE 0 END),0)
     - COALESCE(SUM(CASE WHEN t.ttype='OUT' THEN t.amount ELSE 0 END),0)
  ) AS current_balance
FROM accounts a
LEFT JOIN transactions t
  ON t.account_id = a.id AND t.user_id = a.user_id
GROUP BY a.user_id, a.id, a.name, a.type, a.initial_balance;

CREATE OR REPLACE VIEW v_monthly_summary AS
SELECT
  user_id,
  DATE_FORMAT(tdate, '%Y-%m') AS ym,
  ttype,
  SUM(amount) AS total
FROM transactions
GROUP BY user_id, ym, ttype;

/* ============================================================
   FASE 2 — Presupuestos, Metas, Transferencias
============================================================ */
CREATE TABLE IF NOT EXISTS budgets (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NOT NULL,
  category_id INT NOT NULL,
  ym          CHAR(7) NOT NULL,          -- 'YYYY-MM'
  amount      DECIMAL(12,2) NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_budgets_user_cat_ym (user_id, category_id, ym),
  KEY idx_budgets_user_ym (user_id, ym),
  CONSTRAINT fk_budgets_user     FOREIGN KEY (user_id)     REFERENCES users(id)      ON DELETE CASCADE,
  CONSTRAINT fk_budgets_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS goals (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  user_id        INT NOT NULL,
  name           VARCHAR(100) NOT NULL,          -- << requerido por tu backend
  target_amount  DECIMAL(12,2) NOT NULL,
  current_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  deadline       DATE NULL,
  priority       ENUM('LOW','MED','HIGH') NOT NULL DEFAULT 'MED',
  note           TEXT NULL,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_goals_user (user_id),
  CONSTRAINT fk_goals_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS goal_contributions (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  goal_id    INT NOT NULL,
  amount     DECIMAL(12,2) NOT NULL,
  cdate      DATE NOT NULL,
  note       VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_gc_user (user_id),
  KEY idx_gc_goal (goal_id),
  KEY idx_gc_date (cdate),
  CONSTRAINT fk_gc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_gc_goal FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS transfers (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  user_id          INT NOT NULL,
  from_account_id  INT NOT NULL,
  to_account_id    INT NOT NULL,
  amount           DECIMAL(12,2) NOT NULL,
  tdate            DATE NOT NULL,
  note             VARCHAR(255) NULL,
  out_tx_id        INT NOT NULL,
  in_tx_id         INT NOT NULL,
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_transfers_user_date (user_id, tdate),
  CONSTRAINT fk_transfers_user  FOREIGN KEY (user_id)         REFERENCES users(id)      ON DELETE CASCADE,
  CONSTRAINT fk_transfers_from  FOREIGN KEY (from_account_id) REFERENCES accounts(id)   ON DELETE CASCADE,
  CONSTRAINT fk_transfers_to    FOREIGN KEY (to_account_id)   REFERENCES accounts(id)   ON DELETE CASCADE,
  CONSTRAINT fk_transfers_outtx FOREIGN KEY (out_tx_id)       REFERENCES transactions(id) ON DELETE CASCADE,
  CONSTRAINT fk_transfers_intx  FOREIGN KEY (in_tx_id)        REFERENCES transactions(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/* ============================================================
   FASE 3 — Conciliación, Recurrentes, Adjuntos, Import/Export CSV
   (CSV no requiere tablas; añadimos conciliación y recurrentes + adjuntos)
============================================================ */
CREATE TABLE IF NOT EXISTS reconciliations (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  user_id          INT NOT NULL,
  account_id       INT NOT NULL,
  statement_date   DATE NOT NULL,
  opening_balance  DECIMAL(12,2) NOT NULL,
  closing_balance  DECIMAL(12,2) NOT NULL,
  status           ENUM('OPEN','CLOSED') NOT NULL DEFAULT 'OPEN',
  created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_recon_user_acc_date (user_id, account_id, statement_date),
  KEY idx_recon_user (user_id),
  CONSTRAINT fk_recon_user    FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
  CONSTRAINT fk_recon_account FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reconciliation_items (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  reconciliation_id INT NOT NULL,
  transaction_id    INT NOT NULL,
  cleared           TINYINT(1) NOT NULL DEFAULT 0,
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_recon_tx (reconciliation_id, transaction_id),
  KEY idx_recon_items_recon (reconciliation_id),
  CONSTRAINT fk_recon_items_recon FOREIGN KEY (reconciliation_id) REFERENCES reconciliations(id) ON DELETE CASCADE,
  CONSTRAINT fk_recon_items_tx    FOREIGN KEY (transaction_id)    REFERENCES transactions(id)   ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS recurring_templates (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT NOT NULL,
  name         VARCHAR(120) NOT NULL,
  schedule     VARCHAR(60) NOT NULL,    -- p.ej. 'MONTHLY', 'WEEKLY', 'CRON: 0 0 1 * *'
  next_run     DATE NOT NULL,
  ttype        ENUM('IN','OUT') NOT NULL,
  amount       DECIMAL(12,2) NOT NULL,
  account_id   INT NOT NULL,
  category_id  INT NOT NULL,
  note         VARCHAR(255) NULL,
  active       TINYINT(1) NOT NULL DEFAULT 1,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_rectpl_user (user_id),
  CONSTRAINT fk_rectpl_user     FOREIGN KEY (user_id)     REFERENCES users(id)      ON DELETE CASCADE,
  CONSTRAINT fk_rectpl_account  FOREIGN KEY (account_id)  REFERENCES accounts(id)   ON DELETE CASCADE,
  CONSTRAINT fk_rectpl_category FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS attachments (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  user_id        INT NOT NULL,
  transaction_id INT NULL,
  goal_id        INT NULL,
  file_name      VARCHAR(190) NOT NULL,
  mime_type      VARCHAR(100) NOT NULL,
  size_bytes     INT NOT NULL,
  storage_path   VARCHAR(255) NOT NULL, -- ruta local o URL
  uploaded_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_att_user (user_id),
  KEY idx_att_tx (transaction_id),
  KEY idx_att_goal (goal_id),
  CONSTRAINT fk_att_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_att_tx   FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE SET NULL,
  CONSTRAINT fk_att_goal FOREIGN KEY (goal_id) REFERENCES goals(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/* ============================================================
   FASE 4 — Gráficas, Filtros avanzados, Etiquetas, Multi-moneda básico
============================================================ */
CREATE TABLE IF NOT EXISTS tags (
  id      INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name    VARCHAR(60) NOT NULL,
  UNIQUE KEY uq_tags_user_name (user_id, name),
  KEY idx_tags_user (user_id),
  CONSTRAINT fk_tags_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS transaction_tags (
  transaction_id INT NOT NULL,
  tag_id         INT NOT NULL,
  PRIMARY KEY (transaction_id, tag_id),
  KEY idx_tt_tag (tag_id),
  CONSTRAINT fk_tt_tx  FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
  CONSTRAINT fk_tt_tag FOREIGN KEY (tag_id)         REFERENCES tags(id)          ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/* Multi-moneda básico: catálogo y tipos de cambio (opcional para reportes) */
CREATE TABLE IF NOT EXISTS currencies (
  code   CHAR(3) PRIMARY KEY,
  name   VARCHAR(60) NOT NULL,
  symbol VARCHAR(10) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO currencies (code, name, symbol) VALUES
('PEN','Sol peruano','S/'),('USD','Dólar estadounidense','$'),('EUR','Euro','€');

CREATE TABLE IF NOT EXISTS fx_rates (
  id        BIGINT AUTO_INCREMENT PRIMARY KEY,
  base      CHAR(3) NOT NULL,
  quote     CHAR(3) NOT NULL,
  rate      DECIMAL(18,8) NOT NULL,
  rate_date DATE NOT NULL,
  UNIQUE KEY uq_fx (base, quote, rate_date),
  CONSTRAINT fk_fx_base  FOREIGN KEY (base)  REFERENCES currencies(code),
  CONSTRAINT fk_fx_quote FOREIGN KEY (quote) REFERENCES currencies(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/* ============================================================
   FASE 5 — Roles/Permisos, Auditoría, Backups (metadatos)
============================================================ */
CREATE TABLE IF NOT EXISTS roles (
  id   INT AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(40) NOT NULL UNIQUE,  -- 'admin', 'viewer', etc.
  name VARCHAR(80) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_roles (
  user_id INT NOT NULL,
  role_id INT NOT NULL,
  PRIMARY KEY (user_id, role_id),
  CONSTRAINT fk_ur_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ur_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_logs (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NULL,
  action      VARCHAR(60) NOT NULL,         -- 'CREATE','UPDATE','DELETE','LOGIN', etc.
  entity_type VARCHAR(60) NOT NULL,         -- 'transaction','account','goal', ...
  entity_id   BIGINT NULL,
  payload     JSON NULL,                    -- detalles (MariaDB lo maneja como LONGTEXT)
  ip          VARCHAR(64) NULL,
  user_agent  VARCHAR(255) NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_user (user_id),
  KEY idx_audit_entity (entity_type, entity_id),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS backups (
  id          BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT NULL,
  storage_url VARCHAR(255) NOT NULL,   -- dónde quedó el archivo
  size_bytes  BIGINT NOT NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_backups_user (user_id),
  CONSTRAINT fk_backups_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/* ============================================================
   FASE 6 — Integraciones, Notificaciones, PWA (PWA no requiere DB)
============================================================ */
CREATE TABLE IF NOT EXISTS integrations (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT NOT NULL,
  provider     VARCHAR(60) NOT NULL,     -- 'google','dropbox','slack', etc.
  access_token TEXT NOT NULL,
  refresh_token TEXT NULL,
  expires_at   DATETIME NULL,
  extra        JSON NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_integrations_user_provider (user_id, provider),
  CONSTRAINT fk_integrations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notifications (
  id           BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id      INT NOT NULL,
  ntype        VARCHAR(40) NOT NULL,     -- 'goal_alert','budget_over','report_ready', etc.
  channel      ENUM('INAPP','EMAIL','PUSH') NOT NULL DEFAULT 'INAPP',
  payload      JSON NULL,
  scheduled_at DATETIME NULL,
  sent_at      DATETIME NULL,
  status       ENUM('PENDING','SENT','ERROR') NOT NULL DEFAULT 'PENDING',
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_notif_user (user_id),
  KEY idx_notif_status (status, scheduled_at),
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

/* ============================================================
   Semillas mínimas (opcional)
============================================================ */
INSERT IGNORE INTO roles (id, slug, name) VALUES
(1, 'admin', 'Administrador'),
(2, 'viewer', 'Solo lectura');
