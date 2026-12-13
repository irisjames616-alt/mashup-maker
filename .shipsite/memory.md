# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
- 2026-12-09 · Mashup Maker 免费档没有次数限额：免费混音完全在访客浏览器本机完成、无计数无登录；付费卖的是云端渲染（Pro $9/月 40 次、Studio $19/月 120 次、20 Renders $6 一次性包）。旧决策「免费 10 次/月、3 分钟、Creator 档升级卡」已作废。 — why: 新定价契约与站点事实表（2026-12 运行）取代了 strat-2026-12-08 的旧限额方案；再写 10 次/月限额或 Creator 档会与合同价格冲突，QA 按事实表判失败。 (from run_00d64b01-ee7-design)
- 2026-12-08 · In-tool upgrade prompts (Mashup Maker): each free-limit moment (10 mashups/month, 3-min track, MP3 192kbps export, 0 saved projects) shows a .mm-upgrade card with the free vs Creator allowance and links to /pricing/ — ne — why: Growth strategist task strat-2026-12-08: record paywall_shown at each limit moment and keep selling off while payments are not connected (pricing shows coming soon); checkout_completed is wired on /pricing/ off a ?checkout=complete return marker and cannot fir (from run_f8a51e43-7b7)

## Open issues
- 2026-12-13 · Download-stats pipeline verified working end to end (browser E2E on dist: export click → /api/_site/events → D1 insert, events logged). QA's 2026-12-13 "download not recorded" report not reproducible locally — likely pre — why: Repair run 2026-12-13: E2E test logged page_view, task_start, task_complete, export{format:mp3} reaching the backend. (from run_183b3f6c-3dc)
- 2026-12-11 · R2 is not enabled on the owner's Cloudflare account (API 10042); wrangler.toml must NOT bind RENDERS — /api/render/download/:id answers 503 render_store_missing without it. When the owner enables R2, re-add [[env.<env>.r — why: verify_live deploy failed on missing R2 bucket 2026-12-11; binding removed to unblock deploys; cloud renders are coming-soon so nothing writes to R2 yet. (from run_c8b47932-e95)
- 2026-12-11 · tool-specs.json browser-mashup sample "mix-two-songs" targets trackA/trackB while the same spec declares inputs tracka/trackb — platform-owned mismatch, site code is correct; run_build_check passes with it and it was han — why: Propose_sample_amendment and a site-side rename were both tried (t20); only the platform can fix the spec. Rename would break the acceptance samples' other expectations. (from run_c8b47932-e95)
- 2026-12-10 · QA keeps finding: route-1:no unlimited claims — why: it blocked 2 QA rounds; fix its cause, and check an earlier fix did not bring it back [seen 2×] (from run_52aac322-3d6-infra-qa)
- 2026-12-08 · toolPromises[0] 与 tool_specs jtbd 必须是同一句 ≤240 字符的话（设计契约 jtbd 逐字检查为 301 字符的 PRD 原句，超过 jtbd 上限，设计侧无解）。Build 阶段需把 lib/site-config.json 的 toolPromises 与 jtbd 同步改写为同一句 ≤240 字符，多余细节移入页面文案；不要改 tool 的 inputs/acceptance。 — why: check_design 2026-12-07：jtbd 逐字检查与 240 上限形成死循环（改短判 reworded，恢复原文判 overlong）；修复主体是 site-config，不是设计契约。 (from run_3ea45c67-e8a-design)
- 2026-12-07 · Mashup Maker 首屏渲染被 site_browser_busy（平台浏览器整轮被占）连续多轮阻塞；home draft 已定稿、self_check 干净，只需重发 render_draft（空 SEARCH/REPLACE 编辑触发，SEARCH 文本须与 read_draft 逐字一致）。 why: 渲染是设计 stage 唯一未完成验收项；draft 不需要改，任何"重写 draft"的动作都是浪费。 (from run_28cb64e4-0df-design)

## Lessons
- 2026-12-12 · Event handler self-schemas: backend/api.mjs handleEvents runs CREATE TABLE IF NOT EXISTS shipsite_events (+ sid column) before insert, so POST /api/_site/events never 5xxs on an unmigrated D1; wrangler.toml has only env- — why: run_build_check probe failed 500 internal_error on a fresh DB without migrations; the self-schema fixes any D1 state. (from run_87706b22-d9f)
- 2026-12-11 · Mashup Maker 设计契约的实测修复要点：手机上曲目槽内 Choose file 按钮按文字定宽并允许换行（否则文字溢出被裁）；站点样式禁止 1px 描边盒与发丝分隔线（表面用色阶实底区分，页眉页脚靠留白/色阶），这是 taste inspector 的阻断项 — why: render_draft 2026-12 首页实测报 blocking layout_integrity（手机裁切）与 design-tell:outlined-box/hairline；修复已写进契约，后续构建/QA 复测 (from run_58b090f7-149-design)
- 2026-12-10 · backend-behavior-smoke builds its D1 env from db/schema.sql, not migrations/ — schema.sql must stay in sync with every migration (contact table is id TEXT PK, path, payload JSON). — why: run_ca830728-a56: probe answered 500 because schema.sql still had the old AUTOINCREMENT table while migrations had moved on; fixed by syncing schema.sql + CREATE TABLE IF NOT EXISTS in handleContact. (from run_ca830728-a56)
- 2026-12-08 · Mashup Maker 设计定稿：松绿调音台方向——背景 #f8f4ec、深松绿 #133a35、琥珀主按钮 #f2a51d、浅青结果色 #8fd6c6；Bricolage Grotesque + Atkinson Hyperlegible；首屏右 2/3 为混音卡，手机端去掉套餐行、lede 压两行使 Choose file 进上半屏；控件描边 ≥3:1（#8a7c63/#8a5c00），按压态加深填充并下沉 2px，页眉页脚用 # — why: render_draft 实测修复（2026-12-07）：手机首屏动作低于中屏、控件描边 2.0:1 不达标、按压无可见反馈、hairline 分隔线被判设计套路；这些数字下次改版不得回退。 (from run_3ea45c67-e8a-design)
