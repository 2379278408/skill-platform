# 新功能测试指南

## 修改的文件列表

### 后端文件

| 文件 | 修改类型 | 说明 |
|------|---------|------|
| `src/migrations/001_add_key_security_fields.js` | 新增 | 数据库迁移脚本，添加 `must_change` 字段和 `doc_versions` 表 |
| `src/config/database.js` | 修改 | 集成数据库迁移，初始化时自动运行 |
| `src/middleware/auth.js` | 修改 | 认证中间件添加 `must_change` 标记 |
| `src/middleware/docPermission.js` | 新增 | 文档权限控制中间件 |
| `src/index.js` | 修改 | 添加文档权限控制、版本历史API、密钥修改API |
| `src/models/index.js` | 修改 | 添加 crypto 模块导入 |

### 前端文件

| 文件 | 修改类型 | 说明 |
|------|---------|------|
| `public/js/main.js` | 修改 | 添加密钥强制修改、自动保存、重试机制、版本历史功能 |
| `public/css/style.css` | 修改 | 添加新功能相关样式 |
| `public/index.html` | 修改 | 添加版本历史按钮、自动保存状态指示器、优化空状态 |

### 测试文件

| 文件 | 修改类型 | 说明 |
|------|---------|------|
| `test/new-features.test.js` | 新增 | 新功能单元测试 |

---

## 功能测试方法

### 1. API密钥强制修改（高优先级）

**测试步骤：**

1. 启动服务：
   ```bash
   npm start
   ```

2. 访问 http://localhost:3000

3. 由于默认密钥 `sk_admin_default_key_change_me` 被标记为 `must_change = 1`，页面加载后会自动弹出"首次登录 - 修改 API 密钥"弹窗

4. 输入新密钥（至少16位）和描述，点击"确认修改"

5. 验证：
   - 新密钥保存到 localStorage
   - 页面自动刷新
   - 再次访问不再弹出修改弹窗

**API 测试：**
```bash
# 检查密钥状态
curl -H "X-API-Key: sk_admin_default_key_change_me" http://localhost:3000/api/v1/auth/key-status

# 修改密钥
curl -X POST http://localhost:3000/api/v1/auth/change-key \
  -H "X-API-Key: sk_admin_default_key_change_me" \
  -H "Content-Type: application/json" \
  -d '{"new_key": "sk_new_custom_key_12345678", "description": "新管理员密钥"}'
```

---

### 2. 文档权限控制（高优先级）

**测试步骤：**

1. 创建一个只有 `read` 权限的 API 密钥：
   ```bash
   curl -X POST http://localhost:3000/api/v1/keys \
     -H "X-API-Key: sk_admin_default_key_change_me" \
     -H "Content-Type: application/json" \
     -d '{"description": "只读密钥", "permissions": ["read"]}'
   ```

2. 使用只读密钥访问文档列表（应该成功）：
   ```bash
   curl -H "X-API-Key: <只读密钥>" http://localhost:3000/api/v1/docs
   ```

3. 使用只读密钥尝试创建文档（应该返回 403）：
   ```bash
   curl -X PUT http://localhost:3000/api/v1/docs/test-doc \
     -H "X-API-Key: <只读密钥>" \
     -H "Content-Type: application/json" \
     -d '{"content": "# 测试", "title": "测试文档"}'
   ```

**权限级别：**
| 权限 | 可操作 |
|------|--------|
| `read` | 查看文档列表、查看文档内容、查看版本历史 |
| `write` | read + 创建/更新文档、回滚版本 |
| `delete` | read + 删除文档 |
| `admin` | 所有权限 |

---

### 3. 自动保存（中优先级）

**测试步骤：**

1. 访问文档页面
2. 创建或打开一个文档
3. 修改内容，状态显示"未保存"
4. 等待 30 秒，观察状态自动变为"自动保存"
5. 刷新页面，验证内容已保存

**配置参数：**
```javascript
// public/js/main.js 中可调整
docAutoSaveEnabled: true,        // 是否启用自动保存
docAutoSaveInterval: 30000       // 自动保存间隔（毫秒），默认30秒
```

---

### 4. 网络错误重试机制（中优先级）

**测试步骤：**

1. 打开浏览器开发者工具 -> Network 面板
2. 模拟网络慢速（Slow 3G）
3. 执行任何 API 操作（如加载技能列表）
4. 如果请求失败，会自动重试最多 3 次
5. 错误消息会显示"请求失败 (已重试3次): ..."

**配置参数：**
```javascript
// public/js/main.js 中可调整
networkRetryCount: 3,    // 最大重试次数
networkRetryDelay: 1000  // 重试延迟基数（毫秒）
```

---

### 5. 文档版本历史（低优先级）

**测试步骤：**

1. 打开一个文档
2. 修改内容并保存几次
3. 点击文档编辑器头部的"历史"按钮
4. 查看版本历史列表，包含：
   - 保存时间
   - 操作人
   - 变更说明
5. 点击"查看"可以预览历史版本内容
6. 点击"回滚"可以恢复到该版本（需确认）

**API 测试：**
```bash
# 获取版本历史
curl -H "X-API-Key: <密钥>" http://localhost:3000/api/v1/docs/<doc-id>/versions

# 查看特定版本
curl -H "X-API-Key: <密钥>" http://localhost:3000/api/v1/docs/<doc-id>/versions/<version-id>

# 回滚到特定版本
curl -X POST http://localhost:3000/api/v1/docs/<doc-id>/versions/<version-id>/rollback \
  -H "X-API-Key: <密钥>"
```

---

### 6. 空状态优化（低优先级）

**测试步骤：**

1. 访问仪表板（无技能包时）
2. 查看"最近活动"区域，显示增强版空状态：
   - 图标
   - 标题
   - 说明文字
   - 操作按钮（上传技能包）

3. 访问技能包页面（无技能包时）
4. 访问 API 密钥页面（无密钥时）

---

## 运行所有测试

```bash
npm test
```

## 注意事项

1. **向后兼容**：所有现有 API 接口签名未修改，只是添加了新的端点
2. **数据库迁移**：首次启动时自动运行，添加新字段和表
3. **默认密钥**：新安装的数据库会自动标记默认密钥需要修改
4. **权限控制**：不影响现有功能，只是为文档 API 添加了权限检查
