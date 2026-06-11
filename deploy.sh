#!/bin/bash

# 技能平台部署脚本
set -e

echo "=== 技能平台部署脚本 ==="
echo ""

# 检查Docker是否安装
if ! command -v docker &> /dev/null; then
    echo "❌ 错误: 未找到Docker，请先安装Docker"
    echo "   安装指南: https://docs.docker.com/get-docker/"
    exit 1
fi

if ! command -v docker-compose &> /dev/null; then
    echo "❌ 错误: 未找到docker-compose，请先安装docker-compose"
    echo "   安装指南: https://docs.docker.com/compose/install/"
    exit 1
fi

echo "✅ Docker环境检查通过"

# 创建必要目录
echo "创建必要目录..."
mkdir -p data uploads logs

# 检查.env文件
if [ ! -f .env ]; then
    echo "创建默认.env文件..."
    cp .env.example .env
    echo "已创建 .env 文件，请编辑并设置安全参数:"
    echo "  - COOKIE_SECRET (必需): 设置一个安全的随机字符串"
    echo "  - CORS_ORIGIN (可选): 设置允许的来源"
    echo ""
    echo "完成配置后重新运行此脚本。"
    exit 0
fi

# 检查必需的环境变量
if [ -z "$(grep '^COOKIE_SECRET=' .env | cut -d'=' -f2)" ]; then
    echo "错误: .env 文件中必须设置 COOKIE_SECRET"
    echo "请编辑 .env 文件并设置安全的 COOKIE_SECRET"
    exit 1
fi

# 停止旧容器 (如果存在)
echo "停止旧容器..."
docker-compose down || true

# 构建并启动
echo "构建并启动服务..."
docker-compose up -d --build

# 等待服务启动
echo "等待服务启动..."
sleep 5

# 检查服务状态
if docker-compose ps | grep -q "Up"; then
    echo ""
    echo "✅ 技能平台已成功启动!"
    echo "访问地址: http://localhost:3000"
    echo "管理后台: http://localhost:3000/admin"
    echo "API文档: http://localhost:3000/api/v1"
    echo ""
    echo "默认管理员API密钥: sk_admin_default_key_change_me"
    echo "请记得在API密钥管理中修改!"
else
    echo "❌ 服务启动失败，请检查日志:"
    docker-compose logs
    exit 1
fi
