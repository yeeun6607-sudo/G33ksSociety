# 1-2 — BOY BEFORE GEEKS / SENSOR MORPH

두 번째로 만든 SENSOR MORPH가 최종 소년 작품입니다. 첫 번째 페이지는 삭제했습니다. 자세한 모션·편집·전시 안내는 [최종 소년 안내](BOY-SENSOR-MORPH.md)를 참고하세요.

- 개발: http://localhost:4173/?work=boy-compare
- 전시: http://localhost:4173/?work=boy-compare&mode=exhibit

예전 ?work=boy 주소도 최종 버전으로 연결됩니다. 기존 두 번째 버전의 업로드 이미지와 설정을 그대로 사용합니다. Space 또는 화면 누르기로 간지럼을 테스트하고, 4 / 5는 시작 / 종료, R은 초기화, E는 개발·전시 전환, F는 전체 화면입니다.

## 안내서·펌웨어로 확인한 센서

근거: [설치 안내서](../references/설치안내서.pdf) 2·4·5·8쪽과 [Chapter 02 펌웨어](../references/arduino/Arduino%20Code%20Source/02_boy_before_geeks/02_boy_before_geeks.ino). 안내서의 영상 전환 예시는 통신 근거로만 사용했으며, 작품 표현은 이번 사용자의 요청대로 얼굴 메시 변형으로 구성했습니다.

| 항목 | 확인한 값 |
| --- | --- |
| 센서 | 동박 패드 + 전도성 도료 오브제 / CapacitiveSensor |
| 핀 | SEND 4, RECV 5 |
| 시리얼 속도 | 115200bps |
| 시작 | `02,START` + USB HID 숫자 4 |
| 종료 | `02,END` + USB HID 숫자 5 |
| 종료 판정 | 마지막 터치에서 약 700ms 후 장치가 END 전송 |
| 전원 연결 | HID 키 입력은 첫 5초 차단 |
| 유지 | 별도 HOLD 패킷 없음. START부터 END까지 세션 유지 |
| 펌웨어 보호 | 30초 이상 지속 터치 시 기준값 재보정 및 종료 |

웹은 START를 받은 순간부터 END까지 상태를 유지하고 종료 지연을 추가하지 않습니다. 다른 센서를 위한 `이벤트 횟수 누적` 모드에서는 매 START를 누적하고 추가 이벤트가 없으면 스스로 복귀합니다. 제공 장치에는 세션 모드를 사용하세요.

`센서 → 아두이노 연결`에서 장치를 선택합니다. USB HID와 시리얼이 동시에 보내는 동일 이벤트는 합칩니다. 수신 로그에서 문자열과 입력 경로를 확인할 수 있습니다. 디버그 줄과 다른 작품의 신호는 소년 변형을 실행하지 않습니다.

여러 창에서는 같은 주소를 사용하고 한 창만 COM 포트를 소유해야 합니다. 연결 창이 `sensors` BroadcastChannel로 전달합니다. 기존 1-1 페이지에서도 이제 02번 신호를 전달하며, 1-2 페이지도 01번 신호를 전달합니다. 작품 페이지는 자기 번호만 실행합니다. 자동 재연결은 사용자가 허용한 포트에 대해서만 설정할 수 있습니다. Arduino IDE 시리얼 모니터는 닫으세요.

Web Serial을 쓸 수 없는 환경에서는 안내서의 USB 키보드 방식을 사용할 수 있습니다. 이 경우 Chrome 작품 창이 활성화되어 있어야 합니다. 별도 서버나 임의 신호 변환기는 필요하지 않습니다. 구현 시 [Chrome Web Serial 공식 문서](https://developer.chrome.com/docs/capabilities/serial)와 [WebGL drawElements 문서](https://developer.mozilla.org/en-US/docs/Web/API/WebGLRenderingContext/drawElements)를 확인했습니다.

## 검증

최종 화면과 모션 검증은 [SENSOR MORPH 안내](BOY-SENSOR-MORPH.md)에 있습니다. 입력 경로 검사는 npm run test:boy로 실행합니다. 실제 Windows PC·Arduino와 장시간 전시 운용은 실물 확인 대상입니다.
