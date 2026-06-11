// 数据库迁移: 添加系统设置表和用户管理员字段
const Database = require('better-sqlite3');
const path = require('path');

function runMigration(dbPath = null) {
  const dbPathResolved = dbPath || path.join(__dirname, '../../data', 'skills.db');
  const db = new Database(dbPathResolved);
  
  try {
    // 为 users 表添加 is_admin 字段
    const userColumns = db.pragma('table_info(users)');
    const hasIsAdmin = userColumns.some(col => col.name === 'is_admin');
    if (!hasIsAdmin) {
      db.exec(`ALTER TABLE users ADD COLUMN is_admin INTEGER DEFAULT 0`);
      console.log('已添加 is_admin 字段到 users 表');
    }

    // 创建系统设置表
    db.exec(`
      CREATE TABLE IF NOT EXISTS system_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        allow_registration INTEGER DEFAULT 1,
        password_min_length INTEGER DEFAULT 6,
        password_require_uppercase INTEGER DEFAULT 0,
        password_require_numbers INTEGER DEFAULT 0,
        password_require_special INTEGER DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);

    // 插入默认设置
    const settingsCount = db.prepare('SELECT COUNT(*) as count FROM system_settings').get();
    if (settingsCount.count === 0) {
      db.prepare(`
        INSERT INTO system_settings (id, allow_registration, password_min_length)
        VALUES (1, 1, 6)
      `).run();
      console.log('已创建默认系统设置');
    }

    // 创建索引
    db.exec(`CREATE INDEX IF NOT EXISTS idx_users_is_admin ON users(is_admin);`);

    console.log('系统设置表迁移完成');
  } catch (error) {
    console.error('系统设置表迁移失败:', error);
    throw error;
  } finally {
    db.close();
  }
}

if (require.main === module) {
  runMigration();
}

module.exports = { runMigration };