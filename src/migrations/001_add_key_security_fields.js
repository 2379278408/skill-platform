// 数据库迁移: 添加密钥安全相关字段和文档版本表
const Database = require('better-sqlite3');
const path = require('path');

function runMigration(dbPath = null) {
  const dbPathResolved = dbPath || path.join(__dirname, '../../data', 'skills.db');
  const db = new Database(dbPathResolved);
  
  try {
    // 检查 api_keys 表是否需要添加 must_change 字段
    const columns = db.pragma('table_info(api_keys)');
    const hasMustChange = columns.some(col => col.name === 'must_change');
    
    if (!hasMustChange) {
      console.log('添加 must_change 字段到 api_keys 表...');
      db.exec(`ALTER TABLE api_keys ADD COLUMN must_change INTEGER DEFAULT 0`);
      
      // 设置默认管理员密钥为必须修改
      db.exec(`UPDATE api_keys SET must_change = 1 WHERE api_key = 'sk_admin_default_key_change_me'`);
      console.log('已标记默认管理员密钥需要强制修改');
    }

    // 创建文档版本历史表
    db.exec(`
      CREATE TABLE IF NOT EXISTS doc_versions (
        version_id TEXT PRIMARY KEY,
        doc_id TEXT NOT NULL,
        content TEXT NOT NULL,
        title TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        created_by TEXT DEFAULT 'system',
        change_summary TEXT DEFAULT ''
      );
    `);
    
    db.exec(`CREATE INDEX IF NOT EXISTS idx_doc_versions_doc_id ON doc_versions(doc_id);`);
    db.exec(`CREATE INDEX IF NOT EXISTS idx_doc_versions_created ON doc_versions(created_at DESC);`);
    
    console.log('文档版本历史表创建完成');

    console.log('数据库迁移完成');
  } catch (error) {
    console.error('数据库迁移失败:', error);
    throw error;
  } finally {
    db.close();
  }
}

// 如果直接运行此脚本
if (require.main === module) {
  runMigration();
}

module.exports = { runMigration };
