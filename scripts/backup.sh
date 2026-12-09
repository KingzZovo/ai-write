#!/usr/bin/env bash
# ai-write 备份脚本:把 postgres、qdrant、redis、neo4j 打成一个 tar.gz。
#
# 用法:
#   scripts/backup.sh                # 只写本地 ./backups/
#   BACKUP_S3_URI=s3://bucket/path ./scripts/backup.sh   # 另外上传到 S3
#
# 环境变量(都可选):
#   BACKUP_DIR        默认 ./backups
#   BACKUP_RETAIN     默认 14(本地保留最近 N 个压缩包)
#   BACKUP_S3_URI     设置后用 aws s3 上传(需要 awscli)
#   BACKUP_S3_ENDPOINT_URL   非 AWS 的 S3(MinIO、Cloudflare R2 等)
#   POSTGRES_USER / POSTGRES_DB   默认 postgres / aiwrite_eval
#   PG_CONTAINER / REDIS_CONTAINER / NEO4J_CONTAINER
#                     默认 aiwrite-eval-{postgres,redis,neo4j}-1
#   QDRANT_URL        默认 http://127.0.0.1:56333
#
# 默认值对应 AGENTS.md 记录的实际运行环境(eval 栈,端口 55432/56333/56379/57687),
# 不再依赖 docker compose 与 .env —— 旧版靠它们定位服务,在这台机器上每天都因
# "env file .env not found" 失败,backups/ 一直是空的。
#
# 退出码:postgres 失败立即中止;其余组件失败会继续打包,最后以 1 退出,
# 让 run_daily_backup 把它报成 ok=False 而不是"成功"。
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

TS="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_DIR="${BACKUP_DIR:-$REPO_ROOT/backups}"
BACKUP_RETAIN="${BACKUP_RETAIN:-14}"
PG_USER="${POSTGRES_USER:-postgres}"
PG_DB="${POSTGRES_DB:-aiwrite_eval}"
PG_CONTAINER="${PG_CONTAINER:-aiwrite-eval-postgres-1}"
REDIS_CONTAINER="${REDIS_CONTAINER:-aiwrite-eval-redis-1}"
NEO4J_CONTAINER="${NEO4J_CONTAINER:-aiwrite-eval-neo4j-1}"
QDRANT_URL="${QDRANT_URL:-http://127.0.0.1:56333}"

mkdir -p "$BACKUP_DIR"
# 暂存目录放在备份目录所在磁盘:/tmp 是 tmpfs,几百 MB 的暂存会占内存/swap,
# 而这台机器 swap 长期接近满载,已发生过宿主机级 OOM。
STAGE="$(mktemp -d -p "$BACKUP_DIR" .stage-XXXX)"
trap 'rm -rf "$STAGE"' EXIT

log() { echo "[backup $(date -u +%H:%M:%SZ)] $*"; }

COMPONENTS=()   # 已备份的组件
SKIPPED=()      # 明确没有备份的组件(不算失败,但必须写进日志和 MANIFEST)
FAILED=()       # 失败项
fail() { log "  失败: $*"; FAILED+=("$*"); }

# ---------- Postgres ----------
log "pg_dump $PG_DB"
docker exec "$PG_CONTAINER" pg_dump -U "$PG_USER" -d "$PG_DB" --no-owner --no-privileges \
  | gzip -6 > "$STAGE/postgres-$PG_DB.sql.gz"
gzip -t "$STAGE/postgres-$PG_DB.sql.gz"
COMPONENTS+=("postgres")

# ---------- Qdrant ----------
# 集合名最长 123 字符,"集合名_快照名"会超过文件名 255 字节上限,所以按序号存盘,
# 序号与集合名的对应关系写在 collections.tsv。快照下载后立即删除,
# 否则每天都会在 qdrant 容器里多留一份(该容器没有挂载卷)。
log "qdrant 快照(逐个集合)"
mkdir -p "$STAGE/qdrant"
QDRANT_COLLECTIONS=$(curl -sf "$QDRANT_URL/collections" \
  | python3 -I -c 'import sys,json; [print(c["name"]) for c in json.load(sys.stdin)["result"]["collections"]]') \
  || { fail "qdrant 无法列出集合"; QDRANT_COLLECTIONS=""; }
QDRANT_TOTAL=0
QDRANT_SAVED=0
while IFS= read -r COLL; do
  [[ -z "$COLL" ]] && continue
  QDRANT_TOTAL=$((QDRANT_TOTAL + 1))
  SNAP_NAME=$(curl -sf -X POST "$QDRANT_URL/collections/$COLL/snapshots?wait=true" \
    | python3 -I -c 'import sys,json; print(json.load(sys.stdin)["result"]["name"])') \
    || { fail "qdrant 创建快照 $COLL"; continue; }
  if curl -sf -o "$STAGE/qdrant/$QDRANT_TOTAL.snapshot" \
      "$QDRANT_URL/collections/$COLL/snapshots/$SNAP_NAME"; then
    printf '%s\t%s\n' "$QDRANT_TOTAL" "$COLL" >> "$STAGE/qdrant/collections.tsv"
    QDRANT_SAVED=$((QDRANT_SAVED + 1))
  else
    fail "qdrant 下载快照 $COLL"
  fi
  curl -sf -X DELETE "$QDRANT_URL/collections/$COLL/snapshots/$SNAP_NAME?wait=true" > /dev/null \
    || log "  警告: 删除 qdrant 快照失败 $COLL/$SNAP_NAME"
done <<< "$QDRANT_COLLECTIONS"
log "  qdrant 已保存 $QDRANT_SAVED/$QDRANT_TOTAL 个集合"
[[ "$QDRANT_SAVED" -gt 0 ]] && COMPONENTS+=("qdrant($QDRANT_SAVED/$QDRANT_TOTAL)")

# ---------- Redis ----------
# 以 INFO 的 bgsave 状态判断落盘完成,不靠固定 sleep。
log "redis bgsave"
rcli() { docker exec "$REDIS_CONTAINER" redis-cli "$@"; }
if rcli BGSAVE > /dev/null 2>&1; then
  for _ in $(seq 1 60); do
    rcli INFO persistence | grep -q 'rdb_bgsave_in_progress:0' && break
    sleep 1
  done
  if rcli INFO persistence | grep -q 'rdb_last_bgsave_status:ok' \
      && docker cp "$REDIS_CONTAINER:/data/dump.rdb" "$STAGE/redis-dump.rdb" > /dev/null; then
    COMPONENTS+=("redis")
  else
    fail "redis bgsave 未成功或 dump.rdb 拷贝失败"
  fi
else
  fail "redis 无法触发 BGSAVE"
fi

# ---------- Neo4j ----------
# 社区版的 neo4j-admin dump 要求库离线,不能在运行中的每日任务里做;
# 在线导出只能靠 APOC。当前容器没有装 APOC,此时明确记为"未备份",
# 而不是静默跳过 —— Neo4j 里有设定提取等不能由 PG 重建的数据。
log "neo4j 导出(需要 APOC)"
if docker exec "$NEO4J_CONTAINER" sh -c \
    'cypher-shell -u "${NEO4J_AUTH%%/*}" -p "${NEO4J_AUTH#*/}" "CALL apoc.export.cypher.all(null, {stream:true, format:\"cypher-shell\"}) YIELD cypherStatements RETURN cypherStatements"' \
    > "$STAGE/neo4j-export.cypher" 2>/dev/null && [[ -s "$STAGE/neo4j-export.cypher" ]]; then
  COMPONENTS+=("neo4j")
else
  rm -f "$STAGE/neo4j-export.cypher"
  SKIPPED+=("neo4j(APOC 不可用)")
  log "  警告: neo4j 没有备份(APOC 不可用)"
fi

# ---------- 元数据 ----------
cat > "$STAGE/MANIFEST.txt" <<MANIFEST
ai-write backup
timestamp: $TS
git_sha: $(git rev-parse --short HEAD 2>/dev/null || echo unknown)
git_tag: $(git describe --tags --abbrev=0 2>/dev/null || echo unknown)
host: $(hostname)
included: ${COMPONENTS[*]}
skipped: ${SKIPPED[*]:-无}
failed: ${FAILED[*]:-无}
MANIFEST

# ---------- 打包 ----------
OUT="$BACKUP_DIR/ai-write-backup-$TS.tar.gz"
log "打包 -> $OUT"
tar -czf "$OUT" -C "$STAGE" .
SIZE=$(du -h "$OUT" | cut -f1)
log "完成: $OUT ($SIZE)"

# ---------- 保留策略 ----------
if [[ "$BACKUP_RETAIN" =~ ^[0-9]+$ ]]; then
  ls -1t "$BACKUP_DIR"/ai-write-backup-*.tar.gz 2>/dev/null \
    | tail -n +$((BACKUP_RETAIN + 1)) \
    | xargs -r rm -f
  log "保留策略: 保留最近 $BACKUP_RETAIN 个"
fi

# ---------- 可选:上传 S3 ----------
if [[ -n "${BACKUP_S3_URI:-}" ]]; then
  ENDPOINT_ARG=""
  if [[ -n "${BACKUP_S3_ENDPOINT_URL:-}" ]]; then
    ENDPOINT_ARG="--endpoint-url $BACKUP_S3_ENDPOINT_URL"
  fi
  log "上传到 $BACKUP_S3_URI"
  aws s3 cp $ENDPOINT_ARG "$OUT" "$BACKUP_S3_URI/" \
    || fail "S3 上传"
fi

if [[ "${#FAILED[@]}" -gt 0 ]]; then
  log "备份不完整,失败项: ${FAILED[*]}"
  exit 1
fi
log "备份完成(已含: ${COMPONENTS[*]};未含: ${SKIPPED[*]:-无})"
