#!/bin/bash
# 双击运行：自动清理旧进程，启动本机双通道信令服务并自动打开网页
cd "$(dirname "$0")" || exit 1
printf '\033]0;北欧圣诞夜 · 手机镜头\007'
pkill -f "serve_cam\.py" 2>/dev/null || true
sleep 0.3
python3 serve_cam.py --open
echo
echo "服务已结束，可以关闭这个窗口。"
read -r -p "按回车关闭…" _
