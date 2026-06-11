const puppeteer = require('puppeteer');

const BASE_URL = 'https://3000-22ed5489abb4c8e6.monkeycode-ai.online';

let passCount = 0;
let failCount = 0;
const results = [];

function log(type, message) {
  const icon = type === 'PASS' ? '✓' : type === 'FAIL' ? '✗' : 'ℹ';
  console.log(`  ${icon} ${message}`);
  results.push({ type, message });
  if (type === 'PASS') passCount++;
  if (type === 'FAIL') failCount++;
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
  console.log('\n=== SkillHub 核心功能测试 ===\n');

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    // 1. 登录功能测试
    console.log('\n--- 1. 登录功能测试 ---');
    
    await test('登录页面可访问', async () => {
      await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle0' });
      const title = await page.title();
      if (!title.includes('登录')) throw new Error(`页面标题: ${title}`);
    });

    await test('正确密码登录成功', async () => {
      await page.type('#username', 'admin');
      await page.type('#password', 'admin123');
      await page.click('#loginBtn');
      await page.waitForNavigation({ waitUntil: 'networkidle0', timeout: 10000 });
      const url = page.url();
      if (url === `${BASE_URL}/login`) throw new Error('登录失败');
    });

    // 2. 仪表板功能测试
    console.log('\n--- 2. 仪表板功能测试 ---');

    await test('仪表板页面加载', async () => {
      await page.goto(`${BASE_URL}/index.html`, { waitUntil: 'networkidle0' });
      await page.waitForSelector('#pageTitle', { timeout: 5000 });
    });

    await test('统计数据显示', async () => {
      const statSkills = await page.$('#statSkills');
      const statKeys = await page.$('#statKeys');
      if (!statSkills || !statKeys) throw new Error('统计元素缺失');
    });

    // 3. 技能包功能测试
    console.log('\n--- 3. 技能包功能测试 ---');

    await test('技能包列表可加载', async () => {
      const data = await page.evaluate(async () => {
        const res = await fetch('/api/v1/skills', { credentials: 'include' });
        return res.json();
      });
      if (!data.success) throw new Error('技能包API失败');
    });

    // 4. API密钥管理测试
    console.log('\n--- 4. API密钥管理测试 ---');

    await test('API密钥列表加载', async () => {
      const data = await page.evaluate(async () => {
        const res = await fetch('/api/v1/keys', { credentials: 'include' });
        return res.json();
      });
      if (!data.success) throw new Error('API密钥API失败');
    });

    // 5. 文档管理测试
    console.log('\n--- 5. 文档管理测试 ---');

    await test('文档列表加载', async () => {
      const data = await page.evaluate(async () => {
        const res = await fetch('/api/v1/docs', { credentials: 'include' });
        return res.json();
      });
      if (!data.success) throw new Error('文档API失败');
    });

    await test('文档内容可获取', async () => {
      const docs = await page.evaluate(async () => {
        const res = await fetch('/api/v1/docs', { credentials: 'include' });
        const data = await res.json();
        return data.data;
      });
      if (docs && docs.length > 0) {
        const docData = await page.evaluate(async (docId) => {
          const res = await fetch(`/api/v1/docs/${docId}`, { credentials: 'include' });
          return res.json();
        }, docs[0].id);
        if (!docData.success || !docData.data.content) throw new Error('文档内容获取失败');
      }
    });

    // 6. FTP文件服务测试
    console.log('\n--- 6. FTP文件服务测试 ---');

    await test('FTP文件列表加载', async () => {
      const data = await page.evaluate(async () => {
        const res = await fetch('/api/v1/ftp/list', { credentials: 'include' });
        return res.json();
      });
      if (!data.success) throw new Error('FTP API失败');
    });

    await test('FTP文件预览API可用', async () => {
      const data = await page.evaluate(async () => {
        const res = await fetch('/api/v1/ftp/list', { credentials: 'include' });
        const listData = await res.json();
        if (listData.data && listData.data.files && listData.data.files.length > 0) {
          const file = listData.data.files.find(f => /\.(txt|md|json|js|css|html|xml|log|csv)$/i.test(f.name));
          if (file) {
            const previewRes = await fetch(`/api/v1/ftp/preview/${encodeURIComponent(file.name)}`, { credentials: 'include' });
            return previewRes.json();
          }
        }
        return null;
      });
      // 如果有可预览文件，检查响应
      if (data !== null && !data.success) {
        throw new Error('FTP预览API失败');
      }
    });

    // 7. 系统设置测试
    console.log('\n--- 7. 系统设置测试 ---');

    await test('系统设置页面可访问', async () => {
      await page.goto(`${BASE_URL}/system-settings.html`, { waitUntil: 'networkidle0', timeout: 10000 });
      const title = await page.title();
      if (!title.includes('系统设置')) throw new Error(`页面标题: ${title}`);
    });

    // 8. 用户功能测试
    console.log('\n--- 8. 用户功能测试 ---');

    await test('用户信息可获取', async () => {
      const data = await page.evaluate(async () => {
        const res = await fetch('/api/v1/auth/me', { credentials: 'include' });
        return res.json();
      });
      if (!data.success || !data.data.username) throw new Error('用户信息获取失败');
    });

    // 9. 主题切换测试
    console.log('\n--- 9. 界面功能测试 ---');

    await test('主题切换可用', async () => {
      const themeToggle = await page.$('#themeToggle');
      if (themeToggle) {
        await themeToggle.click();
        await new Promise(r => setTimeout(r, 500));
      }
    });

    // 10. API密钥认证测试
    console.log('\n--- 10. API密钥认证测试 ---');

    await test('使用API密钥获取技能列表', async () => {
      const response = await page.evaluate(async () => {
        const res = await fetch('/api/v1/skills', {
          headers: { 'X-API-Key': 'sk_admin_default_key_change_me' }
        });
        return res.json();
      });
      if (!response.success) throw new Error(`API响应: ${JSON.stringify(response)}`);
    });

    // 11. 健康检查测试
    console.log('\n--- 11. 健康检查测试 ---');

    await test('健康检查端点正常', async () => {
      const response = await page.evaluate(async () => {
        const res = await fetch('/health');
        return res.json();
      });
      if (response.status !== 'ok') throw new Error(`健康检查: ${JSON.stringify(response)}`);
    });

    // 12. 错误处理测试
    console.log('\n--- 12. 错误处理测试 ---');

    await test('不存在的路由返回404', async () => {
      const response = await page.evaluate(async () => {
        const res = await fetch('/api/v1/nonexistent');
        return { status: res.status };
      });
      if (response.status !== 404) throw new Error(`状态码: ${response.status}`);
    });

    await test('未认证请求返回401', async () => {
      const newPage = await browser.newPage();
      const response = await newPage.evaluate(async (baseUrl) => {
        const res = await fetch(`${baseUrl}/api/v1/keys`);
        return { status: res.status };
      }, BASE_URL);
      await newPage.close();
      if (response.status !== 401) throw new Error(`状态码: ${response.status}`);
    });

  } catch (error) {
    console.error('\n测试执行错误:', error.message);
  } finally {
    await browser.close();
  }

  // 输出测试结果
  console.log('\n\n=== 测试结果汇总 ===');
  console.log(`总计: ${passCount + failCount} 项`);
  console.log(`通过: ${passCount} ✓`);
  console.log(`失败: ${failCount} ✗`);
  
  if (failCount > 0) {
    console.log('\n失败详情:');
    results.filter(r => r.type === 'FAIL').forEach(r => {
      console.log(`  ✗ ${r.message}`);
    });
  } else {
    console.log('\n✓ 所有核心功能测试通过！');
  }

  console.log('\n=== 核心功能测试完成 ===\n');
  
  process.exit(failCount > 0 ? 1 : 0);
})();
