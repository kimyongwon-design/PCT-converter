# PCT 도면 변환기

이미지를 드래그(또는 선택)하면 다음 사양으로 변환해 저장하는 macOS 앱입니다.

- 해상도 300dpi, 크기 가로 16cm × 세로 26cm 이내 (비율 유지, 확대 없음)
- 1비트 비트맵, Floyd-Steinberg 디더
- TIFF (CCITT Group 4)

## 설치 (macOS, Apple Silicon)

1. [Releases](../../releases)에서 `PCT도면변환기-macOS-arm64.zip`을 내려받아 압축을 풉니다.
2. `PCT도면변환기.app`을 응용 프로그램 폴더로 옮깁니다.
3. 서명되지 않은 앱이라 처음에는 **우클릭 → 열기**로 실행해야 합니다.
   (또는 `xattr -cr PCT도면변환기.app` 실행 후 열기)

## 소스로 실행

```
python3 -m venv .venv && .venv/bin/pip install pillow tkinterdnd2
.venv/bin/python pct_converter.py
```

## 앱 빌드

```
.venv/bin/pip install pyinstaller
.venv/bin/pyinstaller --noconfirm --windowed --name "PCT도면변환기" --collect-all tkinterdnd2 pct_converter.py
```
