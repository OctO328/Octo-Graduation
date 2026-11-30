# Octo Graduation

毕业设计网页投影（公开仓库，可直接打开）。

## 在线打开（GitHub Pages）

**https://octo328.github.io/Octo-Graduation/**

| 页面 | 链接 |
| --- | --- |
| 总览 | https://octo328.github.io/Octo-Graduation/ |
| 放射导图 | https://octo328.github.io/Octo-Graduation/pages/map.html |
| 访谈树 | https://octo328.github.io/Octo-Graduation/pages/fieldwork.html |
| Insights | https://octo328.github.io/Octo-Graduation/pages/insights.html |
| 系统说明 | https://octo328.github.io/Octo-Graduation/pages/system.html |

仓库：https://github.com/OctO328/Octo-Graduation

## 怎么更新到网上

改根目录网页文件（或先改 `导图/` 再复制），然后：

```powershell
cd "D:\大四作业\毕业设计\工作台\codex\网站"
powershell -File .\scripts\update-and-push.ps1 -Message "update: 说明"
```

## 结构（对齐 rolo-feed）
- 根目录 `index.html` + `css/` `js/` `pages/` `data/` → Pages 直接发布
- `.nojekyll` 保证静态资源不被 Jekyll 过滤
- `导图/` 保留作编辑备份源
## Space Use Log
- 路径：`space-log/`
- 在线：https://octo328.github.io/Octo-Graduation/space-log/
- 录入：时间、人数、位置、使用方式、照片；时间轴查看流动
## Space Flow（推荐）
- 源码：`apps/space-log`（Vite + React + framer-motion + zustand）
- 在线：https://octo328.github.io/Octo-Graduation/flow/
- 构建：`cd apps/space-log && pnpm build`，产物同步到 `flow/`
- 旧静态版仍保留：`/space-log/`