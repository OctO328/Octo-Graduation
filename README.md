# Octo Graduation

私有课题站点集合（宋泽灏 · 毕业设计）。  
**双线并行**：FigJam 手改灵感板 · 本仓库做可串联的网页投影。

## 结构

```
网站/
  导图/     ← 第一张网：调研思维导图投影
  （后续可加：观察日志、原型实验、中期叙事…）
```

## 导图站

路径：`导图/`

| 页面 | 作用 |
| --- | --- |
| `index.html` | 总览与入口 |
| `pages/map.html` | 放射导图投影（父子边） |
| `pages/fieldwork.html` | 访谈树层级阅读 |
| `pages/insights.html` | Insights 投影 |
| `pages/system.html` | 双线与扩展约定 |
| `data/tree.json` | **单一数据源** |

## 本地预览

`tree.json` 需通过 HTTP 加载。在 `导图/` 目录：

```bash
# Python
python -m http.server 8765

# 或 Node
npx --yes serve -p 8765
```

浏览器打开：http://localhost:8765/

## FigJam

https://www.figma.com/board/2nLWISrrHMqoqCbEd2Heih

## 约定

- 叶子只挂在父节点下（访谈 → 陈凯/Stefano → 内容）
- 本站暂不写「设计方案 / 原型细节」页（调研未到）
- KV：`#466B4C`