"""每日备份任务必须走 recovery 队列(2026-12-09)。

备份脚本修好后单次约 3~4 分钟(pg_dump + 33 个 qdrant 集合快照 + 打包)。
它若落在默认队列,会占住 concurrency=1 的写作 worker;而该 worker 上的
tasks.run_pipeline_generation 单次可达 1000 秒以上,两者互相挤占:
备份被排队到过期,或写作被备份拖慢。recovery worker 并发为 4,不会被长写作任务饿死。
"""


def test_daily_backup_is_scheduled_and_routed_to_recovery():
    from app.tasks import celery_app

    assert 'tasks.run_daily_backup' in celery_app.tasks
    schedule = celery_app.conf.beat_schedule
    assert any(entry['task'] == 'tasks.run_daily_backup' for entry in schedule.values())
    assert celery_app.conf.task_routes['tasks.run_daily_backup']['queue'] == 'recovery'
