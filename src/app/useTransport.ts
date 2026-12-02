import { useCallback, useEffect, useRef, useState } from 'react';
export function useTransport(tick: () => number | null, onStop: () => void) {
  const [running, setRunning] = useState(false);
  const active = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef(tick);
  const stopRef = useRef(onStop);
  tickRef.current = tick;
  stopRef.current = onStop;
  const stop = useCallback(() => {
    active.current = false;
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setRunning(false);
    stopRef.current();
  }, []);
  function start() {
    if (active.current) return;
    active.current = true;
    setRunning(true);
    function loop() {
      if (!active.current) return;
      const delay = tickRef.current();
      if (delay === null) { stop(); return; }
      timer.current = setTimeout(loop, delay);
    }
    loop();
  }
  useEffect(() => {
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); active.current = false; if (timer.current) clearTimeout(timer.current); };
  }, [stop]);
  return { running, start, stop };
}
