"""Gradle XML에서 실행 시간이 긴 테스트만 뽑아 Actions 요약에 표시한다."""
import html
from pathlib import Path
import xml.etree.ElementTree as ET


def report(directory):
    """실패 로그와 표준 출력은 제외하고 클래스와 개별 테스트를 따로 정렬한다."""
    suites, cases = [], []
    for path in directory.glob("TEST-*.xml"):
        root = ET.parse(path).getroot()
        name = root.attrib["name"]
        suites.append((float(root.attrib["time"]), name))
        for case in root.findall("testcase"):
            cases.append((float(case.attrib["time"]), name + "." + case.attrib["name"]))

    if not suites:
        return "Gradle 테스트 XML 결과가 없습니다. 빌드 로그를 확인하세요."

    lines = [f"## 백엔드 테스트 소요 시간 ({len(suites)}개 클래스, {len(cases)}개 테스트)"]
    for title, rows in [("클래스", suites), ("개별 테스트", cases)]:
        lines.extend(["", f"### 느린 {title} 상위 10개", "", "| 초 | 이름 |", "| ---: | --- |"])
        for seconds, label in sorted(rows, reverse=True)[:10]:
            safe = html.escape(" ".join(label.split())[:200]).replace("|", "&#124;").replace("`", "&#96;")
            lines.append(f"| {seconds:.3f} | <code>{safe}</code> |")
    return "\n".join(lines)


if __name__ == "__main__":
    print(report(Path("build/test-results/test")))
