# 推送到 GitHub 私有库 · Octo Graduation

本地仓库已初始化：
D:\大四作业\毕业设计\工作台\codex\网站
分支：main
提交：Initial commit: Octo Graduation mindmap projection site

## 一次性登录（在本机终端执行）

```powershell
& "C:\Program Files\GitHub CLI\gh.exe" auth login
```

选 GitHub.com → HTTPS → Login with a web browser。

## 创建私有库并推送

仓库名建议用无空格 slug：`Octo-Graduation`（显示名可写 Octo Graduation）

```powershell
cd "D:\大四作业\毕业设计\工作台\codex\网站"
& "C:\Program Files\GitHub CLI\gh.exe" repo create Octo-Graduation --private --source=. --remote=origin --push --description "Octo Graduation · thesis projection sites (mindmap first)"
```

若你想用带空格的显示名，可在网页 Settings 里改 Repository name 的展示；API 名仍建议 `Octo-Graduation`。

## 本地预览导图站

```powershell
cd "D:\大四作业\毕业设计\工作台\codex\网站\导图"
python -m http.server 8765
```

打开 http://localhost:8765/