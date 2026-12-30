"""사용자 정보나 비밀 키 없이 실제 로그인 제공자의 공개 OIDC 설정을 확인한다."""
import json
import urllib.request
from urllib.parse import urlsplit

PROVIDERS = {
    "https://accounts.google.com": ("accounts.google.com", "oauth2.googleapis.com"),
    "https://kauth.kakao.com": ("kauth.kakao.com", "kauth.kakao.com"),
}


# 외부 로그인 제공자의 공개 설정을 검사한다.
def verify(issuer, hosts):
    url = issuer + "/.well-known/openid-configuration"
    with urllib.request.urlopen(url, timeout=10) as response:
        metadata = json.loads(response.read(131072))
    if metadata.get("issuer") != issuer:
        raise ValueError("issuer mismatch")
    for field, host in zip(("authorization_endpoint", "token_endpoint"), hosts):
        endpoint = urlsplit(metadata[field])
        if endpoint.scheme != "https" or endpoint.netloc != host or not endpoint.path:
            raise ValueError(field)
    if "code" not in metadata["response_types_supported"]:
        raise ValueError("authorization code flow missing")


if __name__ == "__main__":
    failed = []
    for provider, endpoints in PROVIDERS.items():
        try:
            verify(provider, endpoints)
            print(provider, "OK")
        except (OSError, ValueError, KeyError) as error:
            failed.append(provider)
            print(provider, type(error).__name__, str(error)[:120])
    raise SystemExit(bool(failed))
