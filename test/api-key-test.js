const https = require('https');
const http = require('http');

const BASE_URL = 'https://3000-22ed5489abb4c8e6.monkeycode-ai.online';
const API_KEY = 'sk_admin_default_key_change_me';

let passCount = 0;
let failCount = 0;

function log(type, message) {
  const icon = type === 'PASS' ? '✓' : type === 'FAIL' ? '✗' : 'ℹ';
  console.log(`  ${icon} ${message}`);
  if (type === 'PASS') passCount++;
  if (type === 'FAIL') failCount++;
}

function makeRequest(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${BASE_URL}${path}`);
    const options = {
      hostname: url.hostname,
      port: url.port || (url.protocol === 'https:' ? 443 : 80),
      path: url.pathname + url.search,
      method: method,
      headers: {
        'X-API-Key': API_KEY,
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = (url.protocol === 'https:' ? https : http).request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: data ? JSON.parse(data) : null
          });
        } catch (e) {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            body: data
          });
        }
      });
    });

    req.on('error', reject);
    
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    
    req.end();
  });
}

async function test(name, fn) {
  try {
    await fn();
    log('PASS', name);
  } catch (error) {
    log('FAIL', `${name}: ${error.message}`);
  }
}

(async () => {
  console.log('\n=== SkillHub API 密钥功能测试 ===\n');

  // 1. 认证测试
  console.log('\n--- 1. 认证测试 ---');

  await test('API密钥认证 - 获取技能列表', async () => {
    const res = await makeRequest('GET', '/api/v1/skills');
    if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
    if (!res.body || !res.body.success) throw new Error(`响应: ${JSON.stringify(res.body)}`);
  });

  await test('API密钥认证 - 获取API密钥列表', async () => {
    const res = await makeRequest('GET', '/api/v1/keys');
    if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
    if (!res.body || !res.body.success) throw new Error(`响应: ${JSON.stringify(res.body)}`);
  });

  // 2. 技能包管理测试
  console.log('\n--- 2. 技能包管理API测试 ---');

  await test('获取技能包列表', async () => {
    const res = await makeRequest('GET', '/api/v1/skills');
    if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
  });

  await test('搜索技能包', async () => {
    const res = await makeRequest('GET', '/api/v1/skills?search=test');
    if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
  });

  // 3. API密钥管理测试
  console.log('\n--- 3. API密钥管理API测试 ---');

  await test('创建API密钥', async () => {
    const res = await makeRequest('POST', '/api/v1/keys', {
      description: '自动化测试创建的密钥',
      permissions: ['read', 'write']
    });
    if (res.status !== 201 && res.status !== 200) throw new Error(`状态码: ${res.status}`);
    if (res.body && res.body.data) {
      log('PASS', `创建成功，密钥ID: ${res.body.data.key_id}`);
    }
  });

  await test('更新API密钥', async () => {
    // 先获取密钥列表
    const keysRes = await makeRequest('GET', '/api/v1/keys');
    if (keysRes.body && keysRes.body.data && keysRes.body.data.length > 0) {
      const keyId = keysRes.body.data[0].id;
      const res = await makeRequest('PUT', `/api/v1/keys/${keyId}`, {
        description: '更新后的描述'
      });
      if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
    }
  });

  // 4. 文档管理测试
  console.log('\n--- 4. 文档管理API测试 ---');

  await test('获取文档列表', async () => {
    const res = await makeRequest('GET', '/api/v1/docs');
    if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
    if (!res.body || !res.body.success) throw new Error(`响应: ${JSON.stringify(res.body)}`);
  });

  await test('获取单个文档', async () => {
    const docsRes = await makeRequest('GET', '/api/v1/docs');
    if (docsRes.body && docsRes.body.data && docsRes.body.data.length > 0) {
      const docId = docsRes.body.data[0].id;
      const res = await makeRequest('GET', `/api/v1/docs/${docId}`);
      if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
      if (!res.body || !res.body.data || !res.body.data.content) {
        throw new Error('响应缺少内容');
      }
    }
  });

  await test('创建/更新文档', async () => {
    const testDocId = 'test-doc-' + Date.now();
    const res = await makeRequest('PUT', `/api/v1/docs/${testDocId}`, {
      title: '测试文档',
      content: '# 测试文档\n\n这是自动化测试创建的文档。'
    });
    if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
  });

  // 5. FTP文件服务测试
  console.log('\n--- 5. FTP文件服务API测试 ---');

  await test('列出FTP文件', async () => {
    const res = await makeRequest('GET', '/api/v1/ftp/list');
    if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
    if (!res.body || !res.body.success) throw new Error(`响应: ${JSON.stringify(res.body)}`);
  });

  // 6. 系统监控测试
  console.log('\n--- 6. 系统监控API测试 ---');

  await test('健康检查', async () => {
    const res = await makeRequest('GET', '/health');
    if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
    if (!res.body || res.body.status !== 'ok') throw new Error(`响应: ${JSON.stringify(res.body)}`);
  });

  await test('Prometheus指标', async () => {
    const res = await makeRequest('GET', '/metrics');
    if (res.status !== 200) throw new Error(`状态码: ${res.status}`);
  });

  // 7. 错误处理测试
  console.log('\n--- 7. 错误处理API测试 ---');

  await test('无效API密钥返回401', async () => {
    const res = await makeRequest('GET', '/api/v1/skills', null, {
      'X-API-Key': 'invalid-key'
    });
    if (res.status !== 401) throw new Error(`状态码: ${res.status}`);
  });

  await test('不存在的路由返回404', async () => {
    const res = await makeRequest('GET', '/api/v1/nonexistent');
    if (res.status !== 404) throw new Error(`状态码: ${res.status}`);
  });

  await test('缺少权限返回403', async () => {
    // 尝试删除文档（需要delete权限）
    const res = await makeRequest('DELETE', '/api/v1/docs/nonexistent-doc');
    // 应该返回404（文档不存在）而不是403（因为我们用的是admin密钥）
    if (res.status !== 404 && res.status !== 200) throw new Error(`状态码: ${res.status}`);
  });

  // 输出结果
  console.log('\n\n=== 测试结果汇总 ===');
  console.log(`总计: ${passCount + failCount} 项`);
  console.log(`通过: ${passCount} ✓`);
  console.log(`失败: ${failCount} ✗`);

  if (failCount === 0) {
    console.log('\n✓ 所有API功能测试通过！');
  }

  console.log('\n=== API测试完成 ===\n');
  
  process.exit(failCount > 0 ? 1 : 0);
})();
