"""큰 파일 공통 규칙 시험 (large_file_guard.py + /gemini-pr 연결)."""
import os, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, ".github", "scripts"))
import large_file_guard as g

with tempfile.TemporaryDirectory() as d:
    open(os.path.join(d, "big.py"), "w").write("x" * 95_000)
    open(os.path.join(d, "small.py"), "w").write("y" * 100)
    # 큰 파일을 더 키우면 거절
    try:
        g.check_plan_sizes({"files": [{"path": "big.py", "content": "x" * 95_010}]}, d); raise SystemExit("FAIL: 커지는 큰 파일 통과")
    except ValueError as e:
        assert "큰 파일 규칙" in str(e) and "big.py" in str(e)
    # 큰 파일을 줄이면 통과 (분리)
    g.check_plan_sizes({"files": [{"path": "big.py", "content": "x" * 60_000}, {"path": "new_mod.py", "content": "z" * 35_000}]}, d)
    # 작은 파일·새 파일이 한도 안이면 통과
    g.check_plan_sizes({"files": [{"path": "small.py", "content": "y" * 5_000}]}, d)
    # 새 파일이라도 한도를 넘으면 거절
    try:
        g.check_plan_sizes({"files": [{"path": "huge_new.py", "content": "q" * 91_000}]}, d); raise SystemExit("FAIL: 큰 새 파일 통과")
    except ValueError:
        pass
    # content 없는 항목(삭제 등)은 건너뜀
    g.check_plan_sizes({"files": [{"path": "big.py", "delete": True}]}, d)
    # large-files.json caps 상한 안의 큰 파일은 커져도 통과, 상한을 넘으면 거절
    open(os.path.join(d, "large-files.json"), "w").write('{"limit": 90000, "caps": {"big.py": 96000}}')
    g.check_plan_sizes({"files": [{"path": "big.py", "content": "x" * 95_500}]}, d)
    try:
        g.check_plan_sizes({"files": [{"path": "big.py", "content": "x" * 96_100}]}, d); raise SystemExit("FAIL: 상한 넘는 큰 파일 통과")
    except ValueError:
        pass
    os.remove(os.path.join(d, "large-files.json"))
    # 한글 글자는 바이트로 잰다
    assert g.oversized_growth({"files": [{"path": "k.py", "content": "가" * 31_000}]}, d)  # 93,000 B

assert g.is_split_request("[신호] dogubox build.py 90KB 초과 모듈 분리 필요", "")
assert g.is_split_request("", "hq/src/worker.js 모듈 분리 해 주세요")
assert not g.is_split_request("[신호] 블로그 계산기 오류", "숫자가 틀립니다")

import gemini_unified_task as t
assert t._LF_RULE and "큰 파일 규칙" in t._LF_RULE, "지시문에 규칙이 연결되지 않음"
src = open(os.path.join(ROOT, ".github", "scripts", "gemini_unified_task.py"), encoding="utf-8").read()
assert "_lf_check(" in src and "_lf_is_split(issue_title, issue_body)" in src and "PR_PROMPT + _LF_RULE" in src
print("large_file_guard OK")
