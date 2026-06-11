// 数据库迁移: 添加用户认证表和登录安全表
const Database = require('better-sqlite3');
const path = require('path');

function runMigration(dbPath = null) {
  const dbPathResolved = dbPath || path.join(__dirname, '../../data', 'skills.db');
  const db = new Database(dbPathResolved);
  
  try {
    // 创建 users 表
    db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_login TEXT DEFAULT NULL,
        login_attempts INTEGER DEFAULT 0,
        locked_until TEXT DEFAULT NULL
      );
    `);

    // 创建 sessions 表
    db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id INTEGER NOT NULL,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id)
      );
    `);

    // 创建 login_attempts 表 (用于跟踪登录失败)
    db.exec(`
      CREATE TABLE IF NOT EXISTS login_attempts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ip_address TEXT NOT NULL,
        username TEXT NOT NULL,
        attempted_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    // 创建索引
    db.exec(`CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_login_attempts_ip ON login_attempts(ip_address);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_login_attempts_time ON login_attempts(attempted_at);`);

    // 为 api_keys 表添加 session_id 关联字段 (可选)
    const columns = db.pragma('table_info(api_keys)');
    const hasOwnerId = columns.some(col => col.name === 'owner_id');
    if (!hasOwnerId) {
      db.exec(`ALTER TABLE api_keys ADD COLUMN owner_id INTEGER DEFAULT NULL REFERENCES users(id)`);
    }

    console.log('用户认证表迁移完成');
  } catch (error) {
    console.error('用户认证表迁移失败:', error);
    throw error;
  } finally {
    db.close();
  }
}

if (require.main === module) {
  runMigration();
}

module.exports = { runMigration };
