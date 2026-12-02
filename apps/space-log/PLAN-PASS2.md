# Space Flow pass 2

Date: 2026-12-02

The locked line plan is now the map. Geometry was not redrawn.

## Plan

- Copied `apps/space-log/src/assets/lab-from-blender/lab-plan-lines.svg` over `apps/space-log/src/assets/labs-plan.svg` (byte-identical, viewBox `0 0 3600 1720`).
- `src/data/map-meta.json` remapped to that viewBox. Rooms: 工位区 (right), 开放场地 (left).
- Existing demo station ids still resolve onto real furniture:
  - `ap-bench-a/b`, `el-bench-a` → three north benches
  - `el-bench-b` → first island bench; other five islands are new ids `bench-m2/m3`, `bench-s1/s2/s3`
  - `ap-machine`, `ap-collab`, `el-storage` → west / south / east equipment
  - `el-collab` → open-site volume stem; foot is `site-foot`; small northwest volume is `site-cab`
  - `ap-door` / `el-door` remain the walk-in / walk-out points (workshop aisle, site south edge)
- No metre labels.

## Interface

- Near-white ground, black linework, no kraft / olive / card grid.
- Type: Space Grotesk + Noto Sans SC.
- Clock, counts, timeline, and lists sit under the plan.
- Times are typographic (`HH:mm`, `YYYY.MM.DD`). No epoch numbers.
- Agents still walk from the channel stations; scrubbing stops playback; `prefers-reduced-motion` skips the walk.

## Preview

From `apps/space-log`, with portable Node on PATH:

`D:\grok_bot\tools\node-v22.21.1-win-x64`

```
npm run dev
```

Production build is already synced to repo `flow/` (`base` `/Octo-Graduation/flow/`). Not pushed.
