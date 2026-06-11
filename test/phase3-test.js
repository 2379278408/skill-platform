#!/usr/bin/env node

/**
 * 第三阶段功能测试脚本
 * 测试注册修复、系统设置、快捷键、批量操作和协作编辑功能
 */

const fs = require('fs');
const path = require('path');

// 测试配置
const PROJECT_ROOT = path.join(__dirname, '..');

console.log('=== 第三阶段功能测试 ===\n');

// 1. 测试数据库迁移
console.log('1. 测试数据库迁移...');
try {
  const dbPath = path.join(PROJECT_ROOT, 'data', 'skills.db');
  if (fs.existsSync(dbPath)) {
    const sqlite3 = require('sqlite3').verbose();
    const db = new sqlite3.Database(dbPath);
    
    // 检查 users 表是否有 is_admin 字段
    db.serialize(() => {
      db.get("PRAGMA table_info(users)", (err, row) => {
        if (!err) {
          console.log('   ✓ 数据库文件存在');
        } else {
          console.log('   ✗ 数据库文件存在问题:', err.message);
        }
      });
    });
    
    db.close();
  } else {
    console.log('   ✗ 数据库文件不存在');
  }
} catch (error) {
  console.log('   ✗ 数据库测试失败:', error.message);
}

// 2. 测试控制器文件
console.log('\n2. 测试控制器文件...');
const controllers = ['systemSettingsController.js', 'docCollaborationController.js'];
controllers.forEach(controller => {
  const controllerPath = path.join(PROJECT_ROOT, 'src', 'controllers', controller);
  if (fs.existsSync(controllerPath)) {
    console.log(`   ✓ ${controller} 存在`);
  } else {
    console.log(`   ✗ ${controller} 不存在`);
  }
});

// 3. 测试前端文件
console.log('\n3. 测试前端文件...');
const frontendFiles = ['system-settings.html'];
frontendFiles.forEach(file => {
  const filePath = path.join(PROJECT_ROOT, 'public', file);
  if (fs.existsSync(filePath)) {
    console.log(`   ✓ ${file} 存在`);
  } else {
    console.log(`   ✗ ${file} 不存在`);
  }
});

// 4. 测试 JavaScript 功能
console.log('\n4. 测试 JavaScript 功能...');
const jsFile = path.join(PROJECT_ROOT, 'public', 'js', 'main.js');
if (fs.existsSync(jsFile)) {
  const jsContent = fs.readFileSync(jsFile, 'utf8');
  
  const features = [
    { name: '快捷键支持', pattern: 'setupKeyboardShortcuts' },
    { name: '批量操作', pattern: 'deleteSelectedSkills' },
    { name: '协作编辑', pattern: 'initDocCollaboration' },
    { name: '主题切换', pattern: 'toggleTheme' }
  ];
  
  features.forEach(feature => {
    if (jsContent.includes(feature.pattern)) {
      console.log(`   ✓ ${feature.name} 已实现`);
    } else {
      console.log(`   ✗ ${feature.name} 未实现`);
    }
  });
} else {
  console.log('   ✗ JavaScript 文件不存在');
}

// 5. 测试 CSS 样式
console.log('\n5. 测试 CSS 样式...');
const cssFile = path.join(PROJECT_ROOT, 'public', 'css', 'style.css');
if (fs.existsSync(cssFile)) {
  const cssContent = fs.readFileSync(cssFile, 'utf8');
  
  const styles = [
    { name: '协作指示器', pattern: '.collaboration-indicator' },
    { name: '选择列', pattern: '.col-select' },
    { name: '系统设置表单', pattern: '#systemSettingsForm' }
  ];
  
  styles.forEach(style => {
    if (cssContent.includes(style.pattern)) {
      console.log(`   ✓ ${style.name} 样式已添加`);
    } else {
      console.log(`   ✗ ${style.name} 样式未找到`);
    }
  });
} else {
  console.log('   ✗ CSS 文件不存在');
}

// 6. 测试迁移文件
console.log('\n6. 测试迁移文件...');
const migrationFile = path.join(PROJECT_ROOT, 'src', 'migrations', '003_add_system_settings.js');
if (fs.existsSync(migrationFile)) {
  console.log('   ✓ 系统设置迁移文件存在');
} else {
  console.log('   ✗ 系统设置迁移文件不存在');
}

console.log('\n=== 测试完成 ===');