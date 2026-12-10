# ai-write 仓库代理须知

> **本文件只放"当前有效、可判定"的规则与约束。**
> 历次开发批次的详细记录已迁到 [docs/CHANGELOG-batches.md](docs/CHANGELOG-batches.md)
> ——迁出原因:本文件曾达 193 KB / 253 条,而运行时**只加载前 32 KB**,约 84%
> 的内容(含较早的规则)根本不进上下文,导致"跑着跑着就忘"。
> **加新内容前先想清楚:这是规则(留这里)还是批次记录(写 changelog)。**

## 1. 项目与运行环境

- 仓库:`/root/ai-write`(后端 `backend/`,前端 `frontend/`);Python 用 **`/root/ai-write/.venv/bin/python`**(不是系统 python,也不是 `/root/hcx_venv`)。
- **开发/验证一律用隔离库**:`postgresql+asyncpg://postgres:postgres@127.0.0.1:55432/aiwrite_eval`。不要碰生产库。
- 端口:**API 8020**(8000/8010 是别的项目)、Qdrant 56333、Redis 56379、Neo4j `bolt://127.0.0.1:57687`。
- **密钥不写进仓库文件、文档或提交信息**。需要 API key / 启动 env 时用
  `python backend/scripts/ops/dump_service_env.py /tmp/aiwrite.env`(从运行中的 API 进程
  抄 env,含 JSON 的值会自动加引号)。**不要用 `pgrep -f "uvicorn …"` 取 PID** —— 它会
  匹配到你正在执行的这条命令行(见第 9 节),拿到的是自己。

## 2. 必需服务(缺任一,链路会静默不推进)

```bash
cd /root/ai-write/backend
export DATABASE_URL=postgresql+asyncpg://postgres:postgres@127.0.0.1:55432/aiwrite_eval
export SECRET_KEY=... NEO4J_URI=bolt://127.0.0.1:57687 NEO4J_USER=neo4j NEO4J_PASSWORD=...
export REDIS_URL=redis://127.0.0.1:56379/0 QDRANT_HOST=127.0.0.1 QDRANT_PORT=56333
export QUALITY_EVAL_API_KEY=... DISABLE_AUTH=1 APP_ENV=development
export LLM_EXTRA_BODY_JSON='{"thinking":{"type":"disabled"}}'

# 1) API
setsid nohup /root/ai-write/.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8020 >> /tmp/aiwrite_api.log 2>&1 &
# 2) 主 worker —— 必须 --concurrency=1
setsid nohup /root/ai-write/.venv/bin/celery -A app.tasks:celery_app worker --loglevel=info --concurrency=1 -n main@%h > /tmp/celery_main.log 2>&1 &
# 3) pipeline-control worker
setsid nohup /root/ai-write/.venv/bin/celery -A app.tasks:celery_app worker --loglevel=info --concurrency=1 -Q pipeline-control -n pipe@%h > /tmp/celery_pipe.log 2>&1 &
# 4) 认知提取 worker —— 必须独立队列,否则写作排队会把它堵住
setsid nohup /root/ai-write/.venv/bin/celery -A app.tasks:celery_app worker --loglevel=info --concurrency=1 -Q cognition -n cog@%h > /tmp/celery_cog.log 2>&1 &
# 5) recovery worker —— 恢复/派发类 beat 任务(entities.*/foreshadows.*/evaluations.*/cognition.replay_pending)
#    必须独立队列:默认队列是 concurrency=1 的写作 worker,单次 pipeline 生成实测占用
#    1031 秒,期间恢复任务全被饿死 → pending 认知记录派发不出去 → 认知守候超时 → 级联失败。
setsid nohup /root/ai-write/.venv/bin/celery -A app.tasks:celery_app worker --loglevel=info --concurrency=4 -Q recovery -n rec@%h > /tmp/celery_recovery.log 2>&1 &
# 6) beat —— 调度各 *-recovery(30s/60s)与 hourly/daily 维护任务
setsid nohup /root/ai-write/.venv/bin/celery -A app.tasks:celery_app beat --loglevel=info --schedule=/tmp/aiwrite-celerybeat > /tmp/celery_beat.log 2>&1 &
```

- **快速重启**(改完代码 / 改完模型路由 / 换 embedding 模型后必须重启,否则 prefork 子进程
  仍用旧代码与旧 DB 路由):`bash backend/scripts/ops/restart_services.sh` 默认只重启 celery
  四个角色,加 `--with-api` 连 API 一起。脚本从**运行中的进程**提取 env,不硬编码密钥;
  它是唯一推荐的重启入口 —— 手写 kill 循环会踩第 9 节的"杀自己"坑。

- **`--concurrency=1` 是硬要求**:项目对同一项目的实体投影/认知是**独占**语义,并发会报 `EntityProjectionBusy('another entity worker owns this project')`。
- **认知提取必须走 `cognition` 独立队列**(`task_routes` 里已配)。它与写作共用 worker 时,写作单章 2–4 分钟会把提取排到十几分钟后;而认知边界是全有或全无,一章 pending 就把后续整批章堵死(实测 293 次 `not_ready` 全指向同一章 pending)。
- **改完代码必须重启 worker 与 API**——prefork 子进程只在启动时加载代码。这条踩过多次。

## 3. 正常流程(全部走 HTTP,不要自己写调度脚本)

```
建项目(设规模)→ 书纲 → 确认 → 提取设定 → 卷纲(章节行是副产品)→ pipeline
```

| 步 | 端点 | 要点 |
|---|---|---|
| 书纲 | `POST /api/generate/outline {level:"book", staged_stream:true}` | 三段 A/B/C;`done` 带 `volume_plan` |
| 确认 | `POST /api/projects/{pid}/outlines/{id}/confirm` | 不确认则卷纲读不到书纲 |
| 提取设定 | `POST /api/projects/{pid}/outlines/{id}/extract-settings` | **最容易漏**;落成 Neo4j 的 Character/WorldRule/Relationship |
| 卷纲 | `POST /api/generate/outline {level:"volume", volume_idx:N}` | **章节行是它的副产品**,不要手工建章 |
| 卷纲重建 | `POST /api/projects/{pid}/volumes/{vid}/regenerate` | 报"本卷已有章节"时用这个入口 |
| 整书任务 | `POST /api/pipeline` → `POST /api/pipeline/{id}/start` | 项目自己逐章跑 |
| 进度 | `GET /api/pipeline/{id}` | **先读每章 `error_message`,再看日志** |

- `state`:`planning/queued/generating/pausing/completed/failed/needs_review`。
  **`needs_review` 不是进行中**:整卷跑完但有草稿待审时停在这里,续卷任务会照常推进下一卷。
- `pause` / `rollback` 是恢复手段;`failed` 的任务要**重建**(章节清单变了旧任务会拒绝启动)。
- **不要用 `/tmp` 脚本逐章打 SSE** —— 那等于把项目的编排器重写一遍,会掩盖真实缺陷。
- **逐卷自动续卷**(百万字长篇必须串行,因为同一作品同时只能有一个进行中的整书任务):
  开启 `project.settings_json.auto_advance_volumes = true` 后,beat 的
  `tasks.advance_volumes`(60s,走 `recovery` 队列)会在「本作品没有进行中任务」且
  「还有正文未完成的卷」时自动起该卷的 pipeline(挑最小 `volume_idx`)。
  **别依赖外部调度器**:实测外部那个每小时任务 `lastRunAt` 停在 11-21、`nextRunAt`
  一直往后滚却从未触发,导致卷 2 跑完(100/100、27 万字)后链条**静默停住**,
  卷 3–5 一个字没写而日志无任何错误。开关经 `PUT /api/projects/{id}`(`settings_json`)设置。

## 4. 规模与字数的口径(容易记混)

| 项 | 值 |
|---|---|
| 代码**兜底默认** | `CHAPTER_DEFAULT_WORD_COUNT = 4000` 字/章 |
| 每卷章数默认 | min 100 / max 200 / target 150 |
| 项目 `target_word_count` 默认 | 200000(20 万字) |
| 白蜡树项目实际设置 | `target_chapter_words=2000`、`chapters_per_volume_*=100` → **500 章 / 5 卷 / 每卷 100 章** |

**项目设置优先于代码默认**,但设置里**有两套历史键名**,读取必须双侧回退:

- 规范键:`target_chapter_words`、`chapters_per_volume_min/max/target`(前端写的是这套)
- 简写键:`chapter_words`、`chapters_per_volume`(脚本/探针写的是这套)

统一入口在 `app/services/chapter_target_words.py`(`resolve_chapter_words` /
`resolve_chapters_per_volume_pref` / `resolve_volume_chapter_range` / `build_planning_scale`)。
**新代码一律走它**,不要再写 `settings.get("target_chapter_words")` 这种单键读取。

## 5. 模型路由(DB 配置,不在 git;新环境要配一次)

- `prompt_assets` 里**每个 task_type 可能有多行**(每端点一行),只有 1 行 `is_active=1`;
  那行的 `endpoint_id` 可能对,但**网关按 `model_name` 路由** —— 写错就会调用另一个模型。
- 用户指定:**写作/规划链用 `deepseek-v4-flash`**(端点 `novel-v4flash`,base_url `127.0.0.1:8317/v1`)。
- **例外**:`chapter_cognition`(章认知提取)单独用 **`gemini-3.1-pro`**(端点 `continuity-probe`)——
  实测同一章:deepseek-v4-flash 对"依据必须逐字可定位"这条要求**四次全败**,
  gemini **一次成功**;它返回的 `evidence` 会跨句拼接,而判据`evidence_locatable`
  **有意不容忍拼接**(那是"引用 vs 改写"的分界,不得放宽)。
- 改法走项目自己的入口,不要直连改库:
  `PUT /api/prompts/{prompt_id}?confirm_mismatch=true` body `{"endpoint_id":..., "model_name":...}`
  改完**重启 worker/API**。
- 自检(应返回空列表):
  `curl -s "http://127.0.0.1:8020/api/prompts" -H "X-API-Key: $K" | python3 -c "import json,sys;print([p['task_type'] for p in json.load(sys.stdin) if p.get('is_active') and not p.get('endpoint_id')])"`
- `GET /api/model-config/tasks` 是 **stub**(返回空),不是路由入口。

- **embedding 走外部 NVIDIA 云,不在 8317 网关里**:`http://127.0.0.1:8317/v1/embeddings`
  返回 **404**(网关只有 chat 模型)。当前模型 `nvidia/nemotron-3.5-embed-1b`(**2048 维**),
  由 `prompt_assets(task_type='embedding')` → `llm_endpoints` 决定;改它走
  `PUT /api/model-config/endpoints/{id}` + `PUT /api/prompts/{id}?confirm_mismatch=true`。
- **`space_identity` 含 model 名** → 换 embedding 模型 = 换向量空间 = 换集合名
  (`chapter_cognition__<project>__<space_id>__<dim>`),旧索引不复用;**新集合由写作时的
  `rank_cognition` 惰性重建**,不需要人工跑回填。
- **上游 EOL 的症状是"整批章 failed"**,文案 `正文生成:人物认知检索暂不可用…`
  (兜底码 `character_cognition_retrieval_unavailable`,对应 410/超时/连接失败多个原因)。
  先脱敏验证 provider:
  `python backend/scripts/ops/dump_service_env.py /tmp/e; . /tmp/e; `
  然后用 `/tmp/e` 里的 key 直连 `POST {base_url}/embeddings` 看真实状态码。
  本次事故复盘:[docs/evaluation/embedding-eol-20261124.md](docs/evaluation/embedding-eol-20261124.md)。

## 6. 认知链(长篇最容易卡死的地方)

- **边界是全有或全无**:写第 N 章时,`load_ledger` 要求"边界之前**所有有正文的章**"
  的认知记录为 `completed`(`cognition_reader.validate_completed_receipt`:记录缺失或
  `status != completed` → 抛 `character_cognition_not_ready`)。一条不合就整卷停摆,并**级联**。
- **自增强回路(2026-11-28 实测,长篇最大的质量杀手)**:章 N 评分不到 8.2 →
  `needs_review` → 若提取侧只认 `completed`,这一章的认知**永远**提不出来 → 台账却
  **有意**把它的正文算进 boundary(`_ledger_position_query`)并静默跳过 → 章 N+1 在
  缺少前文事实的条件下写 → 更差 → 更多 `needs_review`。《白蜡树下》实测:267 个 AI
  生成章里**只有 7 章**是在前置认知齐备时生成的,260 章平均缺 96.3 章事实(最多 294);
  按卷取样,第 50 章丢 1 章、第 200 章丢 61 章、第 450 章丢 258 章、第 500 章丢 293 章。
  已修:`resolve_cognition_source` / `retry_cognition` 传 `allow_review_drafts=True`
  (正文存在即事实存在,评审态不影响提取;空章仍不提取)。
  **判定标准**:任何一次整书/整卷生成,前置章(有正文)的认知缺口必须为 0。核对:
  `select count(*) from chapters ch join volumes v on v.id=ch.volume_id where v.project_id='<PID>' and coalesce(ch.content_text,'')<>'' and ch.global_idx < <N> and not exists (select 1 from chapter_cognition_extractions r where r.chapter_id=ch.id and r.status='completed')`
  —— 非 0 就不要继续生成;`grep cognition_ledger_degraded /tmp/celery_*.log` 也应为 0。
- **pipeline 已实现"推进下一章前等该章认知就绪"**(`runtime._wait_chapter_cognition`):
  等待上限 `PIPELINE_COGNITION_WAIT_SECONDS`(**默认 600**;`0` 关闭)、轮询
  `PIPELINE_COGNITION_POLL_SECONDS`、每轮检查 `should_stop`(pause/所有权)。
  实测:180s 时链卡在 ch6;600s 后 completed 连续增长。
- **`failed` 的处置**(实测得来,别想当然):
  - 立刻重投**无效**:Celery `autoretry` 是秒级的 3 次,同一 prompt 下重复同一错误;
  - 只改 `replay_pending_cognition` 的 `due` **也没用**:`run_cognition_extraction`
    对 `failed` + 非原 delivery_id 的投递直接 skip(`model_retry_requires_original_task`);
  - **有效路径**:冷却(默认 90s)后**先置 `obsolete` → 再 `enqueue_cognition`**
    ——它专门重开 obsolete,新 cycle、`attempt_count` 归零。
    直接置 `pending` 会被预算上限拦住(`attempt_count=4` 时任务 0.2 秒就返回
    `model_retry_budget_exhausted`,连模型都没调)。
- **pipeline 对已有正文的章默认不重写**(`chapter_executor._should_skip_existing_chapter`):
  每轮重跑都会改写正文 → `content_hash` 变 → 该章按旧 hash 绑定的认知记录作废 → 自锁。
  需要真重写时传 `options.force_rewrite=true`。跳过时还会**补齐该章当前正文缺失的认知**。
- `chapters.content_hash` 由触发器 `chapter_content_hash_changed` 维护;迁移 `a1001962`
  负责幂等重装并回填(曾整库丢失,导致 1096 章正文被当成"没有正文")。
  核查:`select count(*) from chapters where coalesce(content_hash,'')='' and coalesce(content_text,'')<>''` 应为 0。

## 7. 测试与提交纪律

- 后端测试:`cd backend && /root/ai-write/.venv/bin/python -m pytest --offline -q -p no:cacheprovider`
- 前端检查:`cd frontend && npm run typecheck && npm run test:run`。vitest 不做类型检查,
  只跑测试会漏掉类型错误,所以两条都要跑;`npm run lint` 的基线是 28 条 warning、0 error(2026-12-10 实测,退出码 0)。
  出现任何 error 都是新增,warning 总数上升也算新增;effect 里同步 `setState` 的写法会被 react-hooks 规则判为 error。
- 前端所有后端请求必须走 `src/lib/api.ts` 的 `apiFetch / apiSSE / apiDownload`,不要裸 `fetch`
  (裸 fetch 拿不到统一的 401 清 token + 跳 `/login`)。`ApiError.detail` 保留后端原始 `detail`,
  需要读结构化错误(如 prompts 页 409 的推荐字段)时从它取。
- **改了代码就必须跑全量**,不要只跑相关文件 —— 本仓库有过三次"只跑相关文件、回归从别处冒出来"的记录。
  注意 `--offline` 会**跳过**真实 PG 集成测试(`tests/test_pipeline_runtime.py` 等),
  它们需要 `PIPELINE_TEST_DATABASE_URL`;碰 pipeline 逻辑时至少要确认这些用例的语义没被改变。
  涉及等待/重试的用例请在 `canonical()` 之类的 fixture 里显式关闭等待(否则会白等满超时挂死 CI)。
- **真实 PG 用例的跑法**:必须**不带** `--offline`(带了会全部 SKIPPED,看着绿其实没跑)。
  在隔离库所在 PG 容器里 `CREATE DATABASE aiwrite_pipeline_test`,然后
  `PIPELINE_TEST_DATABASE_URL=postgresql+asyncpg://postgres:postgres@127.0.0.1:55432/aiwrite_pipeline_test`
  逐文件跑,并把 `REDIS_URL` / `QDRANT_PORT` / `NEO4J_URI` 指到无监听端口,免得误连真实服务。
  判定以 pytest 摘要行(`N passed`)为准,不要看管道末尾命令的退出码。
  `test_pipeline_processes` 另需一次性 Redis(`PIPELINE_TEST_REDIS_URL`,非 6379 的本机端口),子进程 env 已固定关闭认知等待,实测 4 passed。
- **依赖 Neo4j 的测试**(`test_entity_projection` / `test_chapter_entity_graph` / `test_location_projection_guard`):
  守卫把 URI 写死为 `bolt://127.0.0.1:57687`、认证默认 `neo4j:aiwrite_test_only`,而 57687 正是在用的 eval Neo4j ——
  **不要拿它跑**,这些用例会写图。做法:起一次性 Neo4j 容器(认证 `neo4j/aiwrite_test_only`,端口选一个空闲且不在
  临时端口区间内的),用 `git archive HEAD` 导出临时副本,**只在副本里**把守卫端口改成一次性端口,
  在副本里跑这三个文件(实测 30 passed),跑完 `docker rm -f` 容器并按字面路径删副本。仓库本身不动。
  这三个文件在默认环境下被 `--offline` 或缺 Neo4j 跳过,"全量离线全绿"不覆盖它们。
- **`runtime_db` 夹具的陷阱**:它只在随机 schema 里建 8 张表(Project/Volume/Chapter/Outline/ChapterCognition/
  PipelineRun/PipelineChapterStatus/GenerationTask),`search_path` 也只指向该 schema,**public 里的表一律看不到**。
  被测代码一旦多碰一张表(如 `foreshadow_review_jobs`、`usage_quotas`),夹具必须自己补建,
  否则表现为"relation does not exist",或更隐蔽的:同事务里的写入被回滚、断言只少一行。
  造 `character_states` 行要带 `status_digest`(现行唯一键 `uq_character_states_source` 含它,NULL 互不冲突,
  upsert 走不到 `ON CONFLICT`);`EntitySourceOutbox.__table__.create` 会连带建序列,不要先单独建。
- **pipeline 夹具里造的章若已有正文且 `completed`**,整条链默认**跳过**它(不调模型),
  要验证写作调度必须在 `options_json` 里带 `force_rewrite: True`,并把 `PIPELINE_COGNITION_WAIT_SECONDS` 设为 0。
- 加迁移后要在 `scripts/ops/alembic_sync.py` 的 `SCHEMA_PROBES` **登记一行**
  (kind 支持 `column|unique|table|trigger`),否则 `tests/test_alembic_sync.py` 会红。
- 提交前:`git status` 清理本任务 scratch;提交信息写清"现象→根因→改法→验证"。
- 常设授权范围内可 commit + push;**不**强推、不改写历史、不提交无关改动。

## 8. 排查纪律(踩过三次的同一个坑)

**看到"合理的设计解释"就停、不去查最后一层实证 —— 同一个错误犯过三次。**

| 现象 | 我先给的解释(错) | 日志里的真因 |
|---|---|---|
| 书纲 `save_failed` | "模型不守 scale 指令" | 一致性校验阈值过低 |
| 章成批 `failed` | "修订策略如此" | 写作链模型路由指向 gemini |
| 局部修订不生效 | "设计上不升级为整章重写" | `rewrite` 任务从未绑端点 |
| ch2 认知补不上 | "置回 pending 即可" | `attempt_count` 用尽 → 走 obsolete 重开 |

**规矩**:`error_message` 是**兜底文案**,它对应多个错误码。先读 `error_message` →
反查代码里的错误码 → 再 grep worker 日志确认 → 最后才下结论。不要跳过中间两步。

## 9. 常用状态查询

```bash
# pipeline 进度(先看这里,再看日志)
curl -s "http://127.0.0.1:8020/api/pipeline/project/<PID>?limit=1" -H "X-API-Key: $K" | python3 -m json.tool | head -40
# 认知台账
psql ... -c "select status,count(*) from chapter_cognition_extractions group by 1"
# 章节产出
psql ... -c "select v.volume_idx,count(*),min(ch.word_count),max(ch.word_count) from chapters ch join volumes v on v.id=ch.volume_id where v.project_id='<PID>' and ch.word_count>0 group by 1"
```

- `chapters` 表**没有** `project_id`(要 join `volumes`);`outlines` 表**没有** `volume_idx`(在 `content_json->>'volume_idx'`)。
- `pkill -f` / `pgrep -f` 会匹配自己的命令行。`pkill -f /tmp/x.py` 会杀掉自己;更隐蔽的是
  **kill 循环**(遍历 `/proc/*` 按 cmdline 关键字 kill):当这段代码与关键字**字面**出现在
  同一条 shell 命令里时,被检查的进程列表包含当前 shell 本身(exit 143)。
  规避:把 kill 逻辑放进**脚本文件**执行 —— 调用方 cmdline 只有脚本路径,不含关键字。
  另:读 `/proc/<pid>/cmdline` 得到的是 `\0` 分隔串,要匹配 `--port 8020` 这种**跨参数**串,
  先 `.replace('\0', ' ')`(否则永远匹配不上,表现为"找不到进程")。

## 10. 当前项目(白蜡树)

- `project_id = 8b084406-7470-497c-9073-e236542cf19d`,目标 100 万字 / 5 卷 / 每卷 100 章 / 每章 2000 字。
- 现状(2026-12-09 核查):5 卷 × 100 章**全部已有正文**,合计约 137.8 万字;209 章 `completed`、
  291 章 `needs_review`(主因"局部修订未能可靠落实")。认知台账 653 条 `completed`,前置认知缺口为 0。
  最近一次 pipeline 运行结束于 2026-11-28 01:26,此后无运行。
- 另有 `白蜡树·重生成`(`fb6cb463`,2026-11-28 新建):单卷 125 章,41 章 `completed`、84 章 `needs_review`;
  **84 章没有任何认知/实体提取记录**:该项目生成于 2026-12-09 的流水线修复之前,
  当时 `execute_chapter` 对新生成并落成 `needs_review` 的章不入队认知。已修(见下),但存量缺口不会自动回补
  (`create_backfill` 只快照 `completed` 章)。`settings_json` 为空,没有 `target_chapter_words` 等设置。
  在补提取(走 `POST /api/projects/{pid}/cognition/chapters/{cid}/retry`,会调模型)之前,不要继续往下生成。
- 2026-12-09 流水线修复:`chapter_executor._settle_generated_chapter` 对落成 `needs_review` 且正文可用的章
  补调 `ensure_chapter_cognition` 并 commit;`runtime._chapters` 对 `needs_review` 章同样等认知就绪再推进下一章
  (台账把有正文的降级章算进边界)。测试:`tests/test_chapter_executor_needs_review_cognition.py`(离线),
  `tests/test_pipeline_runtime.py` 的两条等待用例(需 `PIPELINE_TEST_DATABASE_URL`,库名必须是 `aiwrite_pipeline_test`,
  可在本机 PG 容器里 `CREATE DATABASE aiwrite_pipeline_test`,夹具只在随机 schema 内建表并只删该 schema)。
- 书纲《白蜡树下》(林默 / 洛基血 / 白蜡树学院),"招生简章"起卷。
- Neo4j 容器 `aiwrite-eval-neo4j-1`(端口 57687/57474,数据卷在 docker volume)当初由已丢失的
  `/tmp/eval-compose.yml` 启动。2026-12-08 08:06 被宿主机 OOM 杀掉后停了 27 小时,期间 recovery 队列
  每分钟报 `ServiceUnavailable`;2026-12-09 已 `docker start` 拉起并设 `restart=unless-stopped`。
  再次停机时直接 `docker start aiwrite-eval-neo4j-1`,57687 恢复后 recovery 队列自愈,无需重启 celery。
- 备份:`bash scripts/backup.sh`(PG + Qdrant 全部集合 + Redis,约 350MB;**Neo4j 未装 APOC,不在备份内**,
  MANIFEST 里有标注)。beat 的 `tasks.run_daily_backup` 已路由到 `recovery` 队列,不占写作 worker。
- 日志轮转:`/etc/logrotate.d/aiwrite`(源文件 `backend/scripts/ops/logrotate-aiwrite.conf`)管 5 个 celery 日志和
  `/tmp/aiwrite_api.log`。`copytruncate` 要求写入方以追加模式打开:**只有经 `restart_services.sh` 启动的进程才满足**,
  手工用 `>` 起的进程不要加进配置(核对:`/proc/<pid>/fdinfo/1` 的 flags 含 `02000`)。
- 2026-12-10 02:03 已用 `restart_services.sh --with-api` 重启 API 与 celery,代码含 `b710f30`(角色状态清理的纯函数重构,
  在此之前的 12-09 18:44 那次只含 `c819908`);重启前库里无进行中任务、四个 Redis 队列积压为 0,
  全量离线 5368 passed / 764 skipped / 0 failed;三个上游(`novel-v4flash`、`continuity-probe`、`probe-embedding` 2048 维)
  经 `POST /api/model-config/endpoints/{id}/test` 验证可用。六个日志的 flags 均为 `0102001`。重启时旧 recovery 子进程被 SIGTERM,日志里会有一条
  `WorkerLostError`,属于停机残留,不是新错误(判断方法:看时间戳是否早于新进程启动时间)。
- 12-10 补绑 7 个未绑端点的生效任务(`arc_outline_meta` / `arc_outline_batch` / `world_arch_extraction` /
  `world_arch_merge` / `author_style_merge` / `author_plot_merge` / `author_world_merge`):走 `PUT /api/prompts/{id}`
  绑到 `novel-v4flash` + `deepseek-v4-flash`,未带 `confirm_mismatch`,推荐校验没有拦;改前状态存档在
  `/tmp/prompt_assets_unbound_before_20261210.txt`,改后 §5 的自检返回空列表,随后只重启了 celery(重启前无进行中任务、队列积压为 0)。
  为什么要补:`ModelRouter._get_route` 对没绑端点的任务**不报错**,静默回退到第一个已启用的对话端点,`model_name` 为空时用该端点的
  `default_model`;回退顺序取决于 `select(LLMEndpoint)` 无 `ORDER BY` 的行顺序,实测第一个是 `continuity-probe`(gemini-3.1-pro),
  即规划/世界观任务会悄悄改用 gemini。这 7 个任务在 `llm_call_logs` 里一次调用记录都没有、不在写作链上,所以此前没出过事,
  但下次用弧规划或作者档案时会踩。今后新增 task_type 后务必重跑 §5 的自检。
- 12-09 已收掉的遗留:原项目 `generation_tasks` 里有 5 条 `running/evaluating/polishing` 僵尸行(空闲 12~15 天),
  `execution_version=0`、无 `execution_id`、无心跳、无 `celery_task_id`——是执行契约出现前的旧行,而 `recovery_due` 只认
  `execution_version == 1` 且有 `execution_id`,所以永远不会被回收,任务队列里却一直显示"进行中"。
  属数据遗留,不是回收逻辑缺陷。已走项目自带入口 `POST /api/generate/async/{id}/cancel` 置为 `cancelled`
  (只写状态与 `cancelled_at` 标记,`result_text` / `progress_text` 里的留存正文不动),收后队列 active 为 0。
  以后再遇到这类行,同样走该入口,不要手改库。
- `entities.extract_chapter` 留在主 worker(默认队列)上,没有单独分队列:12-07 至 12-09 的四个 celery 日志里
  它一次真实执行都没有(期间无章节写入),既没证据说明它挤占写作,也没证据说明不会。
  下次整书生成时先看 `/tmp/celery_main.log` 里它的 `succeeded in` 耗时,再决定要不要加路由。
- 12-09 查明的日志噪音:beat 的 `cognition.cleanup_deleted_projects` 每小时给 Qdrant 里每个项目派一个
  `cognition.cleanup_project_indexes`,实测每小时 19 条失败 / 2 条成功(`RequiredContextUnavailable('character_cognition_not_ready')`)。
  失败项目正是认知台账有缺口的活项目(Qdrant 里 21 个项目、20 个有缺口,只有《白蜡树》为 0,多是测试夹具项目和重生成项目)。
  这是**有意的失败即停**:`load_index_snapshot` 经 `load_ledger` 要求全书台账就绪,`tests/test_cognition_index_cleanup.py`
  断言台账缺失/pending 时必须抛异常且不删任何向量点,避免把"缺记录"误判成"该清理"。不是缺陷,不要为了消噪音去捕获它;
  缺口补齐后自然消失。
- 12-10 清理 `character_states` 过期行(隔离库;走项目自己的 `_materialize_entities_to_postgres`,与
  `character_profile_recovery` 同一入口,不经 HTTP、不伪造 admin 令牌):物化时会删掉键不在当前图快照里的行,
  存量里有内容摘要已变的旧观测残留。流程:先备份(`backups/ai-write-backup-20261210T005237Z.tar.gz`,
  `backups/` 已在 `.gitignore`)并存行级快照 → 在事务里干跑并回滚、预测 → 对 `8b084406`、`c20621d7`、`fa709368`
  真实执行。共删 **163 行**(151 / 5 / 7),与干跑预测逐行一致,全部落在重复组内、没有重复组被删空、
  只动了 `character_states` 一张表;全库 `character_states` 1262→1099,`characters` 582、`locations` 802 不变。
  `4e77682e` 干跑预测为 0 行,未执行。此前估算的 302 行与干跑不符,以实测 163 为准。
- 清理后仍剩 14 个重复组(`c20621d7` 8 组、`4e77682e` 6 组):每组一边是迁移 `a1001959` 之前没有摘要的旧行
  (`status_digest` 为 NULL)、一边是带摘要的新行。`_character_state_keep_keys` 对每条快照都额外登记
  `(角色, 起始章, None)` 键,这类旧行是**有意保留**的,不是漏清;不要为了凑零去改这个键。

---

**历次批次记录(252 条)→ [docs/CHANGELOG-batches.md](docs/CHANGELOG-batches.md)**
