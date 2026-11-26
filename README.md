# G33KS SOCIETY — 전시 작품 관리

관리자 상단바에서 **1-1 ASCII SWIPE**, **1-2 BOY · SENSOR MORPH**, **1-3 AWAKEN THE HORSE**를 이동합니다. 작품별 이미지와 설정은 따로 저장되며, 전시 모드에서는 상단바가 숨겨집니다.

- [AWAKEN THE HORSE 사용법 · 영상 · 센서](docs/HORSE.md) — http://localhost:4173/?work=horse
- 소년 개발 화면: http://localhost:4173/?work=boy-compare
- 소년 전시 화면: http://localhost:4173/?work=boy-compare&mode=exhibit
- [BOY BEFORE GEEKS 사용법 · 센서 · 검증 범위](docs/BOY-BEFORE-GEEKS.md)
- [국소 변형 → 최대 반응 → 복원 영상](verification/boy/elastic-motion.webm)

소년은 Space 또는 화면을 누르고 있어도 반응합니다. 제공된 사진의 측면 구도를 유지했고, 기본값은 무표정 얼굴의 GPU 메시 변형입니다. 두 사진은 자세가 달라 LAUGH 전환은 별도 실험 옵션으로 둡니다. 사진 교체와 마스크·변형점 정렬은 `이미지·마스크`, 아두이노 연결은 `센서`에서 설정합니다.

## 최종 소년 작품 — SENSOR MORPH

상단바의 **1-2 BOY · SENSOR MORPH**를 선택하세요. 관객에게도 보이는 원·센서 포인트, 무표정에서 약 9초에 걸쳐 웃는 사진으로 이어지는 메시 모핑과 원래 사진 색을 유지하며 머리·목·어깨에 연결되는 작은 압축 조각과 잔상, 뒤통수 윤곽의 탄성 변형, 약 6초 이후의 몸통 탄성 변형을 추가했습니다. 배경은 검정이며 전환 중 작은 압축 조각이 인물 주변 여백으로 흩어집니다. 첫 번째 소년 페이지는 삭제했습니다. 예전 ?work=boy 주소도 최종 버전으로 연결되며, 두 번째 버전의 저장 이미지·설정을 계속 사용합니다.

- 개발: http://localhost:4173/?work=boy-compare
- 전시: http://localhost:4173/?work=boy-compare&mode=exhibit
- [설명과 검증](docs/BOY-SENSOR-MORPH.md) / [동작 영상](verification/boy-compare/sensor-morph-motion.webm)

## 1-1 — ASCII SWIPE

기존 READING OVERWRITTEN을 백업 후 새 ASCII 문자 파티클 작품으로 교체했습니다. 주소와 상단바 위치는 그대로입니다.

- 개발: http://localhost:5173/?work=archive (`npm run dev`)
- 전시 준비: http://localhost:4173/?work=archive (`START-EXHIBITION.cmd`)
- 전시 전용: http://localhost:4173/?work=archive&mode=exhibit
- **화면 드래그** → 손 스와이프 시뮬레이션 / **R** → 문자 복원 / **Space** → 영상 재생·정지
- **웹캠** 탭에서 USB 카메라 권한을 허용하고 연결한 뒤 **전시 시작**을 누릅니다. E / Esc는 관리자 화면 복귀입니다.

제공한 `1_1_G33ks.mp4` 원본을 재인코딩 없이 포함했습니다. 기본 7,020개 문자 셀의 텍스처가 영상 프레임에 따라 갱신되며, 손이 지나간 셀만 독립적으로 움직이고 원래 자리로 복원됩니다. 원본 영역을 보존하는 A 모드와 밝기 기반 문자 재구성 B 모드를 비교할 수 있습니다.

MediaPipe JS·WASM·손 모델을 로컬에 포함해 전시 중 인터넷이 필요하지 않습니다. Chapter 1-1은 아두이노를 사용하지 않습니다. 1-2·1-3의 센서 코드는 유지했습니다.

[설치·웹캠 권한·보정·성능 안내](docs/ASCII-SWIPE.md) · [실제 동작 영상](verification/ascii/interaction.webm) · [교체 전 백업](backups/before-ascii-swipe-20261117-061613.zip)

소스 수정 시 Node.js 22.12 이상에서 `npm ci`, `npm run dev`를 사용합니다. 전시 배포 전 `npm run build`를 실행하세요. 이미 빌드된 `dist`는 `START-EXHIBITION.cmd` 또는 `node scripts/serve.mjs`로 오프라인 실행됩니다.

## Chapter 1-3 — AWAKEN THE HORSE

상단의 **1-3 AWAKEN THE HORSE**에서 세 번째 작품을 엽니다. 1-1, 1-2의 렌더링·이미지·센서 코드는 유지했고, 말 작품만 별도 모듈로 불러옵니다.

- 개발: `http://localhost:5173/?work=horse` (`npm run dev`)
- 전시 서버 개발 화면: `http://localhost:4173/?work=horse` (`npm run exhibit`)
- 전시 전용: `http://localhost:4173/?work=horse&mode=exhibit`
- **TEST HIT / H**: 현재 표시된 프레임 포착. **TEST IDLE / R**: 2초 동안 기록 지우기.
- **전시 시작**: 사운드를 활성화하고 전체 화면으로 전환. E / Esc로 관리자 화면 복귀.
- `03,HIT` / USB HID 6 → 포착, `03,IDLE` / USB HID 7 → 초기화. 115200 baud.

제공한 20.016초 영상을 재인코딩 없이 포함했습니다. 기본 반복은 **14.0–17.2초**, 1190×690 원본 비율을 유지해 1920×1080에 배치합니다. 실제 원본이 흰 배경과 갈색 픽셀 질감이므로 그 표현을 유지합니다. 캡처 레이어에서만 흰 배경과 영상의 검은 테두리를 제거하며, 내부의 밝은 부분은 보존합니다. 기본 10개, 최대 16개까지 저장하며 초과 레이어는 해제합니다.

영상·오디오 업로드는 이 브라우저의 IndexedDB에 저장됩니다. 배치·마스크·재생 구간·사운드 설정은 자동 저장하며 JSON으로 내보낼 수 있습니다. JSON에는 미디어 파일이 포함되지 않습니다. 다른 전시 PC에는 원본 미디어도 함께 옮겨 업로드하세요.

[1-3 실행·조율 안내](docs/HORSE.md) · [실제 캡처 누적 화면](verification/horse/chronophotography.png) · [동작 영상](verification/horse/interaction.webm) · [브라우저 검증 결과](verification/horse/results.json)


## GitHub Pages — G33ksSociety

배포 주소: https://yeeun6607-sudo.github.io/G33ksSociety/

- 1-1: https://yeeun6607-sudo.github.io/G33ksSociety/?work=archive
- 1-2: https://yeeun6607-sudo.github.io/G33ksSociety/?work=boy-compare
- 1-3: https://yeeun6607-sudo.github.io/G33ksSociety/?work=horse

프로덕션 빌드와 preview의 Vite base는 `/G33ksSociety/`입니다. 로컬 개발은 기존 `/` 및 5173 포트를 유지합니다. `src/paths.js`의 `publicAsset()`이 이미지·영상·오디오와 공개 워커 경로를 계산하며, 공개 손 추적 워커는 자신의 URL 기준으로 MediaPipe JS·WASM·모델을 불러옵니다. 기존 query 기반 작품 선택과 디자인·렌더링·센서 처리·브라우저 내 파일 교체는 유지합니다. 오프라인 전시 서버도 Pages 접두사를 처리해 기존 localhost 주소로 사용할 수 있습니다.

```sh
npm ci
npm test
npm run build
npm run check:pages
npm run check:ascii-assets
npm run test:pages
```

`test:pages`는 설치된 Google Chrome을 사용해 세 작품을 프로덕션 하위 경로에서 확인합니다. Playwright 요청 가로채기로 빌드 파일을 제공하므로 개발 서버를 실행하지 않습니다. 실제 카메라·물리 센서는 이 검사 범위에 포함되지 않습니다.

자동 배포 파일은 `.github/workflows/pages.yml`입니다. `main`에 푸시하면 의존성 설치 → 기존 테스트 → 자산 무결성 검사 → Vite 빌드 → Pages 경로 검사 → dist 배포를 수행합니다. PR은 검사·빌드만 하고, Actions의 Run workflow로도 실행할 수 있습니다. 실제 공개 미디어 파일과 일치하지 않던 ASCII 원본 영상 체크섬 기록도 갱신했습니다. 원본 영상 자체는 수정하지 않았습니다.

GitHub에서 저장소 Settings → Pages → Build and deployment → Source를 **GitHub Actions**로 선택하세요. Actions가 제한된 저장소라면 공식 actions/* 실행을 허용하세요. 별도 PAT나 비밀키는 필요하지 않습니다. 이 프로젝트 파일들이 저장소 루트에 있어야 합니다. 이 로컬 수정은 아직 GitHub에 커밋·푸시하지 않았습니다.

Pages는 정적 호스팅입니다. 개발용 `/__boy/laugh` 서버 저장 API는 기존 DEV 전용으로 유지하며, 공개 사이트의 음원 교체는 브라우저 저장소를 사용합니다. HTTPS에서 방문자 본인 기기의 카메라·오디오·센서 권한을 허용해야 하며, 브라우저가 지원하지 않는 장치 API는 별도 확인이 필요합니다.
