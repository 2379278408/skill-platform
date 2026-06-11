const puppeteer = require('puppeteer');
(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.goto('http://localhost:3000/login', { waitUntil: 'networkidle0' });
  await page.type('#username', 'admin');
  await page.type('#password', 'admin123');
  await page.click('button[type="submit"]');
  await new Promise(r => setTimeout(r, 3000));
  console.log('URL after login:', page.url());
  
  const hasUserMenu = await page.evaluate(() => document.getElementById('userMenu') !== null);
  console.log('Has #userMenu:', hasUserMenu);
  
  // 导航到首页
  await page.goto('http://localhost:3000/', { waitUntil: 'networkidle0' });
  await new Promise(r => setTimeout(r, 1000));
  console.log('URL after goto /:', page.url());
  const hasStats = await page.evaluate(() => document.querySelector('.stats-row') !== null);
  console.log('Has stats:', hasStats);
  
  // 检查是否被重定向
  if (page.url().includes('/login')) {
    console.log('REDIRECTED TO LOGIN - session not maintained');
  }
  
  await browser.close();
})();
