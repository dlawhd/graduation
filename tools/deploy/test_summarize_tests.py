"""CI 테스트 시간 요약의 정렬과 출력 범위를 검증한다."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from summarize_tests import report


class TimingReportTest(unittest.TestCase):
    def test_no_results(self):
        with TemporaryDirectory() as folder:
            self.assertIn("XML 결과가 없습니다", report(Path(folder)))

    def test_slowest_first_without_failure_details(self):
        with TemporaryDirectory() as folder:
            cases = "".join(f'<testcase name="case{i}|x" time="{i}"/>' for i in range(12))
            Path(folder, "TEST-a.xml").write_text(
                f'<testsuite name="A" time="70">{cases}<system-out>private</system-out></testsuite>')
            Path(folder, "TEST-b.xml").write_text(
                '<testsuite name="B" time="80"><testcase name="slow" time="75">'
                '<failure>private</failure></testcase></testsuite>')
            result = report(Path(folder))
            self.assertLess(result.index(">B<"), result.index(">A<"))
            self.assertLess(result.index("B.slow"), result.index("A.case11&#124;x"))
            self.assertNotIn("A.case2&", result)
            self.assertNotIn("private", result)
