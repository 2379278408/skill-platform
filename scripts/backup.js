#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

// 配置
const PROJECT_ROOT = path.join(__dirname, '..');
const BACKUPS_DIR = path.join(PROJECT_ROOT, 'backups');
const DATABASE_PATH = path.join(PROJECT_ROOT, 'data', 'skill_platform.db');
const UPLOADS_DIR = path.join(PROJECT_ROOT, 'uploads');
const DOCS_DIR = path.join(PROJECT_ROOT, 'public', 'docs');

// 创建备份目录
if (!fs.existsSync(BACKUPS_DIR)) {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

/**
 * 创建数据库备份
 */
function backupDatabase() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(BACKUPS_DIR, `database-${timestamp}.db`);
  
  if (fs.existsSync(DATABASE_PATH)) {
    try {
      fs.copyFileSync(DATABASE_PATH, backupPath);
      console.log(`数据库备份成功: ${backupPath}`);
      return true;
    } catch (error) {
      console.error('数据库备份失败:', error.message);
      return false;
    }
  } else {
    console.warn('数据库文件不存在，跳过备份');
    return false;
  }
}

/**
 * 创建上传文件备份
 */
function backupUploads() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(BACKUPS_DIR, `uploads-${timestamp}.tar.gz`);
  
  if (fs.existsSync(UPLOADS_DIR)) {
    return new Promise((resolve) => {
      const tarCmd = `tar -czf "${backupPath}" -C "${PROJECT_ROOT}" uploads`;
      exec(tarCmd, (error, stdout, stderr) => {
        if (error) {
          console.error('上传文件备份失败:', error.message);
          resolve(false);
        } else {
          console.log(`上传文件备份成功: ${backupPath}`);
          resolve(true);
        }
      });
    });
  } else {
    console.warn('上传目录不存在，跳过备份');
    return Promise.resolve(false);
  }
}

/**
 * 创建文档备份
 */
function backupDocs() {
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(BACKUPS_DIR, `docs-${timestamp}.tar.gz`);
  
  if (fs.existsSync(DOCS_DIR)) {
    return new Promise((resolve) => {
      const tarCmd = `tar -czf "${backupPath}" -C "${PROJECT_ROOT}/public" docs`;
      exec(tarCmd, (error, stdout, stderr) => {
        if (error) {
          console.error('文档备份失败:', error.message);
          resolve(false);
        } else {
          console.log(`文档备份成功: ${backupPath}`);
          resolve(true);
        }
      });
    });
  } else {
    console.warn('文档目录不存在，跳过备份');
    return Promise.resolve(false);
  }
}

/**
 * 清理旧备份（保留最近7天的备份）
 */
function cleanupOldBackups() {
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  
  try {
    const files = fs.readdirSync(BACKUPS_DIR);
    let cleanedCount = 0;
    
    files.forEach(file => {
      const filePath = path.join(BACKUPS_DIR, file);
      const stats = fs.statSync(filePath);
      
      if (stats.mtime < sevenDaysAgo) {
        fs.unlinkSync(filePath);
        cleanedCount++;
      }
    });
    
    if (cleanedCount > 0) {
      console.log(`清理了 ${cleanedCount} 个旧备份文件`);
    }
  } catch (error) {
    console.error('清理旧备份失败:', error.message);
  }
}

/**
 * 执行完整备份
 */
async function performBackup() {
  console.log('开始执行系统备份...');
  
  const dbSuccess = backupDatabase();
  const uploadsSuccess = await backupUploads();
  const docsSuccess = await backupDocs();
  
  // 清理旧备份
  cleanupOldBackups();
  
  const totalSuccess = [dbSuccess, uploadsSuccess, docsSuccess].filter(Boolean).length;
  const totalCount = 3;
  
  console.log(`备份完成: ${totalSuccess}/${totalCount} 项成功`);
  
  if (totalSuccess === 0) {
    process.exit(1);
  }
}

// 如果直接运行此脚本，则执行备份
if (require.main === module) {
  performBackup().catch(error => {
    console.error('备份过程中发生错误:', error);
    process.exit(1);
  });
}

module.exports = { performBackup };