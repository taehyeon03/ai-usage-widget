# 로컬 커스텀 변경 기록

이 문서는 Ubuntu 노트북에 설치한 AI Usage Widget의 사용자 맞춤 변경과 운영 방법을 기록한다.

## 2026-09-18: 창 크기 조절 수정

### 증상

- 테두리가 없는 위젯 창이라 일반 창처럼 변을 잡아 크기를 바꾸기 어려웠다.
- 기존 구현은 오른쪽 아래의 작은 조절 핸들만 제공했다.
- 프런트엔드에 최대 폭/높이 제한이 있어 일정 크기 이상으로 늘릴 수 없었다.

### 원인

- Tauri 창이 `decorations: false`이므로 운영체제의 기본 테두리 조절 영역이 보이지 않는다.
- `startResizeDragging("SouthEast")`를 호출하는 단일 핸들만 있었다.
- `MAX_WINDOW_WIDTH`와 `MAX_WINDOW_HEIGHT`가 저장된 창 크기와 확대 동작을 제한했다.

### 해결

- `src/renderer.ts`에 North, NorthEast, East, SouthEast, South, SouthWest, West, NorthWest의 8개 조절 핸들을 생성했다.
- `src/styles.css`에서 네 변은 8px, 네 모서리는 20px의 투명 조절 영역으로 만들었다.
- `src/main.ts`의 고정 최대 크기 제한을 제거하고 최소 크기만 유지했다.
- Tauri 권한에 `core:window:allow-start-resize-dragging`을 유지했다.

## 2026-09-18: 상단 고정 핀

- 헤더에 핀 버튼을 추가했다.
- 활성화하면 `setAlwaysOnTop(true)`로 다른 창보다 위에 유지한다.
- 다시 누르면 항상 위 설정을 해제한다.
- `always_on_top` 값을 앱 설정 파일에 저장하여 재시작 뒤에도 상태를 복원한다.
- Tauri 권한에 `core:window:allow-set-always-on-top`을 추가했다.

## Codex 다중 계정과 사용량 표시

- `codex-account1`과 `codex-account2`를 서로 다른 `CODEX_HOME`으로 조회한다.
- 각 계정의 Codex CLI에서 `/status`를 실행한 결과만 표시한다.
- 어떤 계정의 `/status`가 주간 한도만 반환하면 앱도 5시간 값을 만들어 내지 않고 5시간 항목을 사용 불가로 표시한다.
- 2026-09-18 확인 당시 계정 2의 CLI는 Plus 계정으로 인식되었지만 주간 한도만 반환했다. 이는 위젯 파싱 오류가 아니라 계정별 서버 응답 차이였다.

## 2026-12-09: 계정 재설정, 자동 실행 토글, UI 개선

### 증상

- Codex 두 계정과 Claude 모두 "/status unavailable", "prompt not ready" 등으로 사용량이 표시되지 않았다.
- 계정 행이 "Codex 계정 1/2"로만 표시되어 어떤 계정인지 알 수 없었다.
- 시작 프로그램 등록은 `~/.config/autostart` 파일을 직접 고쳐야만 바꿀 수 있었다.

### 원인

- Codex CLI 0.166부터 시작 화면에 `model:`/`directory:` 줄이 사라져 준비 감지가 실패했고 `/status`를 보내지 못했다. 또 `/status` 입력 시 슬래시 명령 팝업이 떠서 Enter를 따로 보내야 한다.
- Free 계정은 5시간/주간 대신 `Monthly limit`만 반환한다.
- Claude CLI는 로그아웃 상태(`~/.claude/.credentials.json`의 토큰이 비어 있음)였다. 이때 TUI가 "API Usage Billing"으로 뜨고 `/usage`가 동작하지 않는다.

### 해결

- `backend/accounts.js`: `~/.codex`, `~/.codex-*` 폴더의 `auth.json`(id_token 클레임)에서 이메일/요금제를 읽고 같은 ChatGPT 계정은 하나로 합친다. 이름 붙은 폴더가 기본 `~/.codex`보다 우선한다. 토큰 값은 읽어서 내보내지 않는다.
- 현재 감지 결과: `codex-account1` = Pro, `codex-account2` = Free, `~/.codex`는 account1과 같은 계정이라 제외, Claude = Pro(로그아웃 상태).
- Codex 준비 감지에 새 화면(`› Ask Codex`, `for agents`)을 추가하고 `/status`와 Enter를 나눠 보낸다. 디버그 로그는 계정별(`/tmp/ai-usage-widget/<provider>-debug.log`)로 남긴다.
- `Monthly limit` 파싱 추가.
- Claude는 토큰이 비어 있으면 CLI를 띄우지 않고 바로 "로그인 필요"와 `claude auth login` 명령을 보여준다.
- 위젯을 AI 에이전트 세션 안에서 실행해도 자식 CLI가 API 과금 모드로 뜨지 않도록 `CLAUDE_CODE_*`, `ANTHROPIC_*` 등 상속 환경변수를 제거한다.
- Tauri 명령 `get_autostart`/`set_autostart` 추가. Linux는 `~/.config/autostart/ai-usage-widget.desktop`의 `Hidden`/`X-GNOME-Autostart-enabled`를 바꾼다(Windows: HKCU Run, macOS: LaunchAgent).
- UI: 한국어 추가, 카드에 요금제 배지와 이메일 표시, 5시간 한도가 없는 계정은 해당 줄 숨김, 초기화 시각을 "12월 12일 17:14 · 3일 후" 형식으로 표시, 설정 창을 섹션(일반/화면/표시할 계정)으로 정리하고 자동 실행 스위치 추가, 설정 저장 시 불필요한 전체 재조회 제거, 새로고침 중에도 열린 설정 창 유지.
- 계기판 게이지: 한도마다 240° 다이얼(초록/노랑/빨강 구간, 바늘, 점선 = 균등 사용 기준선)로 표시한다.
- 소진 예측(`src/pace.ts`): 새로고침마다 사용률을 localStorage에 기록하고, 최근 1시간(5시간 한도) 또는 12시간(주간/월간)의 증가 속도로 "이 속도면 언제 소진"을 계산한다. 기록이 부족하면 창 시작 이후 평균 속도를 쓴다. 초기화 전에 소진되면 빨간 경고, 아니면 초기화 시점 예상 사용률을 보여준다.
- Codex Free 계정(`codex-account2`)은 설정의 "표시할 계정"에서 숨김 처리했다. 로그인 폴더 `~/.codex-account2`는 그대로 있다.

## 2026-12-17: 경량화, 부드러운 새로고침

### 증상

- 2분마다 Codex(약 6초)와 Claude(약 3초, CPU 5초, 메모리 약 390MB)를 통째로 띄웠다. 쓰지 않는 동안에도 같았다.
- 새로고침 동안 게이지가 회색으로 바뀌어 2분마다 깜빡였다.
- `window-debug.log`가 창 크기 측정마다 기록되어 8MB까지 커졌다.
- Claude `/usage` 조회가 `~/.claude/history.jsonl`에 `/usage` 줄을 계속 쌓았다.
- Claude 주간 리셋 문자열 뒤에 `What's contributing to your usage?` 같은 TUI 텍스트가 붙었다.

### 해결

- `backend/activity.js`: 세션 기록 파일의 수정 시각만 읽어 provider별 마지막 로컬 사용 시각을 계산한다.
  - Codex: `<CODEX_HOME>/sessions/YYYY/MM/DD/*.jsonl` (오늘, 어제)
  - Claude: `~/.claude/projects/*/*.jsonl` (위젯 자체 작업 폴더 제외)
- 새 백엔드 명령 `poll`(약 0.1초)이 감지와 활동 시각을 한 번에 돌려준다. Rust 명령은 `poll_providers`.
- CLI는 다음 경우에만 실행한다: 강제 새로고침, 이전 데이터 없음/실패, 마지막 조회 뒤 로컬 활동, 리셋 시각 지남, 마지막 조회 후 10분 경과(다른 기기 사용분 반영).
- 창을 다시 클릭하면 마지막 확인이 1분 넘었을 때 바로 확인한다.
- 새로고침은 카드를 제자리에서 갱신한다. 게이지 색은 유지하고 조회 중인 카드의 점만 깜빡인다.
- 디버그 로그는 `localStorage["monitorai:debug"] = "1"`일 때만 쓰고, 1MB가 넘으면 새로 시작한다.
- 프런트 번들 압축(JS 157KB → 66KB), sourcemap 제거, 쓰지 않던 `src/scheduler.ts` 삭제.

## 검증

```bash
npm test
npm run build
npm run tauri:build -- --bundles deb
```

검증 결과:

- Node 테스트 47개 통과 (2026-12-09 기준)
- TypeScript 컴파일 통과
- Vite 프로덕션 빌드 통과
- Ubuntu amd64 `.deb` 생성 성공

## Ubuntu 설치

```bash
sudo dpkg -i "src-tauri/target/release/bundle/deb/AI Usage Widget_0.1.22_amd64.deb"
```

설치 리소스는 `/usr/lib/AI Usage Widget`, 실행 파일은 `/usr/bin/ai-usage-widget`에 배치된다.

## 롤백

수정 전 실행 파일 백업:

```text
/home/kth/Applications/ai-usage-widget.before-resize-fix
```

패키지 단위 롤백이 가장 안전하다. 실행 파일만 복구하면 `/usr/lib/AI Usage Widget`의 백엔드 리소스와 버전이 어긋날 수 있다.

## 라이선스

원 프로젝트는 MIT License다. 사용, 복사, 수정, 병합, 게시, 배포, 재라이선스 및 판매가 허용된다. 단, 원 저작권 고지와 MIT 허가문을 소프트웨어의 모든 복사본 또는 중요한 부분에 유지해야 한다.

포크나 수정본을 보유하고 배포할 수 있지만 원작 코드의 저작권이 자동으로 이전되는 것은 아니다. 원작자의 저작권 고지는 유지하고, 새로 작성한 변경분에는 변경 작성자의 저작권이 별도로 성립할 수 있다.
