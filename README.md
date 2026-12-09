# PCT 도면 변환 프로그램

이미지를 드래그(또는 선택)하면 다음 사양으로 변환해 저장하는 도구입니다. **웹 버전**(브라우저에서 바로 사용)과 macOS 앱을 제공합니다.

## 웹 버전

`web/` 폴더의 Vite + React + TypeScript + Tailwind CSS + [shadcn/ui](https://ui.shadcn.com) 프로젝트입니다. 모든 변환이 브라우저 안에서 처리되어 파일이 서버로 업로드되지 않습니다.

- 개발 서버: `cd web && npm install && npm run dev`
- 빌드: `cd web && npm run build` → `web/dist/` 생성 (상대 경로 빌드라 어느 정적 호스팅에든 올릴 수 있음)
- Vercel 등에 배포할 때는 Root Directory를 `web`, Build Command를 `npm run build`, Output을 `dist`로 지정합니다.
- shadcn/ui 컴포넌트 추가: `cd web && npx shadcn@latest add <이름>` (설정은 `web/components.json`)

구조: `src/lib/g4.ts`(CCITT G4 인코더·TIFF 작성기), `src/lib/convert.ts`(크기 계산·디더링), `src/components/`(화면 컴포넌트, `ui/`는 shadcn).

변환 사양:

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
