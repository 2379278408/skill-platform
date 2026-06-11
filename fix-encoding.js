const fs = require('fs');
const path = require('path');

const ftpDir = path.join(__dirname, 'uploads', 'ftp');

// 读取所有文件
const files = fs.readdirSync(ftpDir);

console.log('检查并修复文件名编码...');

files.forEach(filename => {
  // 检查是否包含乱码特征（如 ã, è¾ 等）
  if (filename.includes('ã') || filename.includes('è') || filename.includes('æ')) {
    try {
      // 尝试将文件名从Latin1/ISO-8859-1解码为UTF-8
      const buffer = Buffer.from(filename, 'binary');
      const decodedName = buffer.toString('utf8');
      
      // 如果解码后的名字与原名字不同，说明确实有编码问题
      if (decodedName !== filename) {
        const oldPath = path.join(ftpDir, filename);
        const newPath = path.join(ftpDir, decodedName);
        
        // 检查目标文件是否已存在
        if (!fs.existsSync(newPath)) {
          console.log(`重命名: ${filename} -> ${decodedName}`);
          fs.renameSync(oldPath, newPath);
        } else {
          console.log(`跳过: ${decodedName} 已存在`);
        }
      }
    } catch (error) {
      console.log(`跳过文件 ${filename}: ${error.message}`);
    }
  }
});

console.log('编码修复完成！');