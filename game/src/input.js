// Input: keyboard flight controls plus mouse-drag steering. Key presses
// that mean "do a thing" (drop, camera, pause…) are queued as actions
// for the main loop; held keys shape the continuous flight input.

export function makeInput(canvas, onAction) {
  const held = new Set();
  let drag = null;

  const actionKeys = {
    ' ': 'drop', Enter: 'start', c: 'camera', C: 'camera',
    p: 'pause', P: 'pause', m: 'mute', M: 'mute', h: 'help', H: 'help',
  };

  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
      e.preventDefault();
    }
    if (!e.repeat && actionKeys[e.key]) onAction(actionKeys[e.key]);
    held.add(e.key.toLowerCase());
  });
  window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
    onAction('pointer');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.dx = (e.clientX - drag.x) / 160;
    drag.dy = (e.clientY - drag.y) / 160;
  });
  const endDrag = () => { drag = null; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  const clamp = (v) => Math.max(-1, Math.min(1, v));

  return {
    read() {
      let pitch = 0, roll = 0, throttleDelta = 0;
      if (held.has('arrowup') || held.has('w')) pitch += 1;
      if (held.has('arrowdown') || held.has('s')) pitch -= 1;
      if (held.has('arrowright') || held.has('d')) roll += 1;
      if (held.has('arrowleft') || held.has('a')) roll -= 1;
      if (held.has('shift') || held.has('r')) throttleDelta += 1;
      if (held.has('control') || held.has('f')) throttleDelta -= 1;
      if (drag && drag.dx !== undefined) {
        roll += clamp(drag.dx);
        pitch += clamp(-drag.dy);
      }
      return { pitch: clamp(pitch), roll: clamp(roll), throttleDelta };
    },
  };
}
