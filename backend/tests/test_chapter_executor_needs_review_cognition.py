"""新生成并落成 needs_review 的章也必须入队认知(2026-12-09)。

背景:流水线生成的章落成 ``needs_review`` 后,实体 outbox 触发器只认 ``completed``,
``extract_and_update`` 默认也不放行评审态,``execute_chapter`` 之前又只有"跳过已定稿章"
分支会补认知 —— 于是这类章永远没有认知记录,台账按"无认知变化"静默跳过,
章 N+1 在缺前文事实下写,更差,更多 needs_review(11-28 修过的自增强回路会复发)。

契约:
- 生成后有可用正文且落成 ``needs_review`` → 必须为当前正文入队认知并提交;
- ``completed`` 由 outbox 触发器负责,这里不重复入队;
- 没有可用正文(failed)→ 没有事实可提取,不入队。
"""
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

import pytest

from app.services.production import chapter_executor as executor
from app.services.production.chapter_executor import content_hash


def _case(chapter_status, task_status="completed", body="正文。", saved_hash=None):
    chapter = NS(id="c1", content_text=body, word_count=len(body), status=chapter_status)
    task = NS(project_id="p1", status=task_status, result_text="", error_message=None)
    status = NS(saved_hash=saved_hash or content_hash(body), word_count=len(body))
    db = NS(commit=AsyncMock())
    return db, task, chapter, status


@pytest.fixture
def ensure(monkeypatch):
    mock = AsyncMock()
    monkeypatch.setattr(executor, "_ensure_cognition_for_saved_body", mock)
    return mock


@pytest.mark.asyncio
async def test_needs_review_chapter_enqueues_cognition_and_commits(ensure):
    db, task, chapter, status = _case("needs_review")

    outcome = await executor._settle_generated_chapter(db, task, chapter, status)

    assert outcome.state == "needs_review"
    ensure.assert_awaited_once_with(db, "p1", "c1")
    # 入队只是 db.execute,不提交就随会话退出回滚,认知记录等于白建。
    db.commit.assert_awaited()


@pytest.mark.asyncio
async def test_draft_task_failure_still_enqueues_when_body_is_usable(ensure):
    """任务没跑完但正文已保存可用 → 仍是 needs_review,同样要入队。"""
    db, task, chapter, status = _case("draft", task_status="failed")

    outcome = await executor._settle_generated_chapter(db, task, chapter, status)

    assert outcome.state == "needs_review"
    ensure.assert_awaited_once_with(db, "p1", "c1")


@pytest.mark.asyncio
async def test_completed_chapter_is_left_to_the_outbox_trigger(ensure):
    db, task, chapter, status = _case("completed")

    outcome = await executor._settle_generated_chapter(db, task, chapter, status)

    assert outcome.state == "completed"
    ensure.assert_not_awaited()


@pytest.mark.asyncio
async def test_unusable_body_is_not_enqueued(ensure):
    """saved_hash 对不上(防伪校验失败)→ failed,没有可信正文可提取。"""
    db, task, chapter, status = _case("needs_review", task_status="failed", saved_hash="stale")

    outcome = await executor._settle_generated_chapter(db, task, chapter, status)

    assert outcome.state == "failed"
    ensure.assert_not_awaited()
