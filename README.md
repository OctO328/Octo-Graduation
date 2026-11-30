# Octo Graduation

私有课题站点：[OctO328/Octo-Graduation](https://github.com/OctO328/Octo-Graduation)

FigJam 手改 · 本仓库网页投影，可持续 push 更新。

## 怎么看网页

1. **本地**（推荐开发时）
   ```powershell
   cd 导图
   python -m http.server 8765
   ```
   http://127.0.0.1:8765/

2. **GitHub Pages 在线**（开启后）
   https://octo328.github.io/Octo-Graduation/

3. **仓库页**只是代码，不是渲染站点：
   https://github.com/OctO328/Octo-Graduation

## 怎么持续更新到 GitHub
```powershell
cd "D:\大四作业\毕业设计\工作台\codex\网站"
powershell -File .\scripts\update-and-push.ps1 -Message "update: 你的说明"
```
会：同步 导图→docs → commit → push。

## 目录
- `导图/` 编辑这里
- `docs/` Pages 发布（勿手改，用脚本同步）
- `scripts/update-and-push.ps1`
- `如何更新.md`