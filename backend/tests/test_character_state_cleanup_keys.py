"""character_states 清理保留键:状态内容变化后,同章旧摘要的行必须被判为待删。

回归点是提交 c819908:迁移 a1001959 把唯一键扩成含 status_digest,清理侧的保留键若仍只有
(角色, 章),状态内容一变,旧行就会因 (角色, 章) 仍在快照里而残留。
这里只测纯函数,不依赖 Neo4j / PG,默认 --offline 也会运行。
"""
import json
from uuid import UUID, uuid4

from app.tasks.entity_tasks import (
    _character_state_digest,
    _character_state_keep_keys,
    _doomed_projection_ids,
)

CHARACTER_ID = uuid4()
PROJECTION_IDS = {'林默': str(CHARACTER_ID)}


def snapshot(state: dict, start: int = 3, name: str = '林默'):
    """图快照里的一条状态观测:(角色名, 起始章, 结束章, 状态 JSON 串)。"""
    return (name, start, None, json.dumps(state, ensure_ascii=False))


def existing_row(pk: str, digest, start: int = 3, character_id: UUID = CHARACTER_ID):
    """PG 里已有的一行:(主键, 角色 id, 起始章, 内容摘要),角色 id 是 UUID 对象。"""
    return (pk, character_id, start, digest)


def doomed(rows, cstates):
    keep = _character_state_keep_keys(cstates, PROJECTION_IDS)
    return _doomed_projection_ids(rows, keep)


def test_状态内容变化后旧摘要的行被清理():
    old = _character_state_digest({'状态': '酒馆'})
    new = _character_state_digest({'状态': '离开'})
    rows = [existing_row('old', old), existing_row('new', new)]
    assert doomed(rows, [snapshot({'状态': '离开'})]) == ['old']


def test_状态内容未变时行被保留():
    digest = _character_state_digest({'状态': '酒馆'})
    assert doomed([existing_row('same', digest)], [snapshot({'状态': '酒馆'})]) == []


def test_迁移前没有摘要的历史行仍按角色加章保留():
    assert doomed([existing_row('legacy', None)], [snapshot({'状态': '离开'})]) == []


def test_快照里没有的章整行被清理():
    digest = _character_state_digest({'状态': '酒馆'})
    rows = [existing_row('gone', digest, start=9), existing_row('legacy-gone', None, start=9)]
    assert doomed(rows, [snapshot({'状态': '酒馆'}, start=3)]) == ['gone', 'legacy-gone']


def test_同章两条不同观测在快照里并存时都保留():
    first = _character_state_digest({'状态': '酒馆'})
    second = _character_state_digest({'伤势': '左臂'})
    rows = [existing_row('a', first), existing_row('b', second)]
    snapshots = [snapshot({'状态': '酒馆'}), snapshot({'伤势': '左臂'})]
    assert doomed(rows, snapshots) == []


def test_不在投影里的角色不登记任何保留键():
    assert _character_state_keep_keys([snapshot({'状态': '酒馆'}, name='无名氏')], PROJECTION_IDS) == set()


def test_别的角色的行不会被误保留():
    other = uuid4()
    digest = _character_state_digest({'状态': '酒馆'})
    rows = [existing_row('mine', digest), existing_row('theirs', digest, character_id=other)]
    assert doomed(rows, [snapshot({'状态': '酒馆'})]) == ['theirs']


def test_摘要与键顺序无关且随内容变化():
    assert _character_state_digest({'a': 1, 'b': 2}) == _character_state_digest({'b': 2, 'a': 1})
    assert _character_state_digest({'状态': '酒馆'}) != _character_state_digest({'状态': '离开'})
