const WORK_ID = '02'; // 페이지마다 01, 02, 03으로 변경

async function listen(port) {
  await port.open({ baudRate: 115200 });
  const reader = port.readable.pipeThrough(new TextDecoderStream()).getReader();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += value;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      const [id, ev] = line.split(',');
      if (id === WORK_ID) onDeviceEvent(ev); // 02: START / END, 03: HIT / IDLE
    }
  }
}

// 처음 한 번: 버튼을 눌러 이 작품의 COM 포트 선택
document.querySelector('#connect').onclick = async () => {
  listen(await navigator.serial.requestPort());
};
// 이후: 이전에 허용한 포트는 자동 연결
navigator.serial.getPorts().then((ports) => ports.forEach(listen));