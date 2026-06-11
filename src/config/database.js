'use strict';

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

class DatabaseManager {
  constructor(dbPath = null) {
    this.dbPath = dbPath || path.join(__dirname, '../../data', 'skills.db');
    
    // Ensure data directory exists
    const dataDir = path.dirname(this.dbPath);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    
    this.initializeDatabase();
    this.runMigrations();
  }

  initializeDatabase() {
    // Create tables if they don't exist
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS skills (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        version TEXT NOT NULL,
        description TEXT,
        author TEXT,
        tags TEXT,
        filename TEXT,
        file_hash TEXT,
        download_count INTEGER DEFAULT 0,
        dependencies TEXT DEFAULT '[]',
        compatibility TEXT DEFAULT '[]',
        entry_points TEXT DEFAULT '[]',
        notes TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        UNIQUE(name, version)
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS uploads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        skill_id INTEGER,
        filename TEXT NOT NULL,
        original_name TEXT NOT NULL,
        size INTEGER NOT NULL,
        mime_type TEXT,
        upload_path TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (skill_id) REFERENCES skills(id) ON DELETE CASCADE
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS api_keys (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        key_id TEXT UNIQUE NOT NULL,
        key_value TEXT UNIQUE NOT NULL,
        description TEXT,
        permissions TEXT DEFAULT 'read',
        active INTEGER DEFAULT 1,
        must_change INTEGER DEFAULT 0,
        owner_id INTEGER DEFAULT NULL REFERENCES users(id),
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_used TEXT DEFAULT NULL
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        is_admin INTEGER DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_login TEXT DEFAULT NULL,
        login_attempts INTEGER DEFAULT 0,
        locked_until TEXT DEFAULT NULL
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id)
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS login_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ip_address TEXT NOT NULL,
        username TEXT NOT NULL,
        attempted_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS system_settings (
        id INTEGER PRIMARY KEY DEFAULT 1,
        allow_registration INTEGER DEFAULT 1,
        password_min_length INTEGER DEFAULT 6,
        max_login_attempts INTEGER DEFAULT 5,
        lockout_duration INTEGER DEFAULT 15,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS doc_versions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        doc_id TEXT NOT NULL,
        version_id TEXT UNIQUE NOT NULL,
        title TEXT,
        content TEXT,
        change_summary TEXT,
        created_by TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS ftp_files (
        filename TEXT PRIMARY KEY,
        original_name TEXT,
        size INTEGER,
        mime_type TEXT,
        notes TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS ai_usage_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        api_key_id TEXT,
        endpoint TEXT NOT NULL,
        method TEXT NOT NULL,
        response_time INTEGER,
        status_code INTEGER,
        user_agent TEXT,
        ip_address TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (api_key_id) REFERENCES api_keys(key_id)
      );
    `);

    // Create indexes
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_skills_name ON skills(name);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_skills_version ON skills(version);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_api_keys_key_id ON api_keys(key_id);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_api_keys_key_value ON api_keys(key_value);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts(ip_address);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_login_attempts_time ON login_attempts(attempted_at);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_doc_versions_doc_id ON doc_versions(doc_id);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_doc_versions_created ON doc_versions(created_at DESC);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_ai_usage_api_key ON ai_usage_logs(api_key_id);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_ai_usage_endpoint ON ai_usage_logs(endpoint);`);
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON ai_usage_logs(created_at DESC);`);
  }

  runMigrations() {
    // Add missing columns if they don't exist
    try {
      const columns = this.db.pragma('table_info(skills)');
      const columnNames = columns.map(col => col.name);
      
      if (!columnNames.includes('dependencies')) {
        this.db.exec(`ALTER TABLE skills ADD COLUMN dependencies TEXT DEFAULT '[]';`);
      }
      if (!columnNames.includes('compatibility')) {
        this.db.exec(`ALTER TABLE skills ADD COLUMN compatibility TEXT DEFAULT '[]';`);
      }
      if (!columnNames.includes('entry_points')) {
        this.db.exec(`ALTER TABLE skills ADD COLUMN entry_points TEXT DEFAULT '[]';`);
      }
      if (!columnNames.includes('notes')) {
        this.db.exec(`ALTER TABLE skills ADD COLUMN notes TEXT DEFAULT '';`);
      }
      if (!columnNames.includes('file_size')) {
        this.db.exec(`ALTER TABLE skills ADD COLUMN file_size INTEGER DEFAULT 0;`);
      }
      if (!columnNames.includes('is_active')) {
        this.db.exec(`ALTER TABLE skills ADD COLUMN is_active INTEGER DEFAULT 1;`);
      }
      if (!columnNames.includes('download_url')) {
        this.db.exec(`ALTER TABLE skills ADD COLUMN download_url TEXT DEFAULT '';`);
      }
      if (!columnNames.includes('updated_at')) {
        this.db.exec(`ALTER TABLE skills ADD COLUMN updated_at TEXT DEFAULT (datetime('now'));`);
      }
      if (!columnNames.includes('file_path')) {
        this.db.exec(`ALTER TABLE skills ADD COLUMN file_path TEXT DEFAULT '';`);
      }
    } catch (e) {
      // Schema migration warning: already exists or not needed
    }

    // Add ftp_files notes column if missing
    try {
      const ftpColumns = this.db.pragma('table_info(ftp_files)');
      const ftpColumnNames = ftpColumns.map(col => col.name);
      
      if (!ftpColumnNames.includes('notes')) {
        this.db.exec(`ALTER TABLE ftp_files ADD COLUMN notes TEXT DEFAULT '';`);
      }
    } catch (e) {
      // Schema migration warning: already exists or not needed
    }

    // Add uploads columns if missing
    try {
      const uploadColumns = this.db.pragma('table_info(uploads)');
      const uploadColumnNames = uploadColumns.map(col => col.name);
      
      if (!uploadColumnNames.includes('upload_id')) {
        this.db.exec(`ALTER TABLE uploads ADD COLUMN upload_id TEXT;`);
      }
      if (!uploadColumnNames.includes('file_name')) {
        this.db.exec(`ALTER TABLE uploads ADD COLUMN file_name TEXT;`);
      }
      if (!uploadColumnNames.includes('file_size')) {
        this.db.exec(`ALTER TABLE uploads ADD COLUMN file_size INTEGER;`);
      }
      if (!uploadColumnNames.includes('content_type')) {
        this.db.exec(`ALTER TABLE uploads ADD COLUMN content_type TEXT;`);
      }
      if (!uploadColumnNames.includes('source')) {
        this.db.exec(`ALTER TABLE uploads ADD COLUMN source TEXT DEFAULT 'manual';`);
      }
      if (!uploadColumnNames.includes('status')) {
        this.db.exec(`ALTER TABLE uploads ADD COLUMN status TEXT DEFAULT 'pending';`);
      }
      if (!uploadColumnNames.includes('updated_at')) {
        this.db.exec(`ALTER TABLE uploads ADD COLUMN updated_at TEXT DEFAULT (datetime('now'));`);
      }
      if (!uploadColumnNames.includes('skill_id')) {
        this.db.exec(`ALTER TABLE uploads ADD COLUMN skill_id INTEGER;`);
      }
      if (!uploadColumnNames.includes('file_hash')) {
        this.db.exec(`ALTER TABLE uploads ADD COLUMN file_hash TEXT;`);
      }
    } catch (e) {
      // Schema migration warning: already exists or not needed
    }

    // Add api_keys must_change column if missing
    try {
      const apiKeyColumns = this.db.pragma('table_info(api_keys)');
      const apiKeyColumnNames = apiKeyColumns.map(col => col.name);
      
      if (!apiKeyColumnNames.includes('must_change')) {
        this.db.exec(`ALTER TABLE api_keys ADD COLUMN must_change INTEGER DEFAULT 0;`);
      }
      if (!apiKeyColumnNames.includes('revoked_at')) {
        this.db.exec(`ALTER TABLE api_keys ADD COLUMN revoked_at TEXT DEFAULT NULL;`);
      }
    } catch (e) {
      // Schema migration warning: already exists or not needed
    }

    // Add users is_admin column if missing
    try {
      const userColumns = this.db.pragma('table_info(users)');
      const userColumnNames = userColumns.map(col => col.name);
      
      if (!userColumnNames.includes('is_admin')) {
        this.db.exec(`ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0;`);
      }
    } catch (e) {
      // Schema migration warning: already exists or not needed
    }

    // Insert default system settings if not exists
    try {
      const settingsExists = this.db.prepare('SELECT COUNT(*) as count FROM system_settings WHERE id = 1').get();
      if (settingsExists.count === 0) {
        this.db.prepare(`
          INSERT INTO system_settings (id, allow_registration, password_min_length, max_login_attempts, lockout_duration)
          VALUES (?, ?, ?, ?, ?)
        `).run(1, 1, 6, 5, 15);
      }
    } catch (e) {
      // Schema migration warning: already exists or not needed
    }

    // Insert default admin user if not exists
    try {
      const adminExists = this.db.prepare('SELECT COUNT(*) as count FROM users WHERE username = ?').get('admin');
      if (adminExists.count === 0) {
        const bcrypt = require('bcryptjs');
        const hash = bcrypt.hashSync('admin123', 10);
        this.db.prepare(`
          INSERT INTO users (username, email, password_hash, is_admin)
          VALUES (?, ?, ?, ?)
        `).run('admin', 'admin@example.com', hash, 1);
      }
    } catch (e) {
      // Schema migration warning: already exists or not needed
    }

    // Insert default API key if not exists
    try {
      const keyExists = this.db.prepare('SELECT COUNT(*) as count FROM api_keys WHERE key_value = ?').get('sk_admin_default_key_change_me');
      if (keyExists.count === 0) {
        this.db.prepare(`
          INSERT INTO api_keys (key_id, key_value, description, permissions, must_change)
          VALUES (?, ?, ?, ?, ?)
        `).run('key_default', 'sk_admin_default_key_change_me', '默认管理员密钥', 'admin', 1);
      }
    } catch (e) {
      // Schema migration warning: already exists or not needed
    }
  }

  getDb() {
    return this.db;
  }

  close() {
    if (this.db) {
      this.db.close();
    }
  }
}

module.exports = DatabaseManager;
