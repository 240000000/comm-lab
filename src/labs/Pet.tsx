import { useEffect, useRef, useState } from "react";
import { clampX, pickTarget, restDelay, stepToward, PET_WIDTH } from "./petPath";
import "./pet.css";
const WALK_SPEED = 56; // px/s
const STORE_KEY = "comm-lab:pet-x";
/** 加载后先走一小段，别让人以为它是个静物。 */
const FIRST_STRIDE = 2200;

/** 位子存在本机：第二次进站它就在上次停的地方。 */
function readStoredX(): number | null {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
  } catch {
    return null;
  }
}

export function Pet() {
  const [x, setX] = useState(() => {
    const stored = readStoredX();
    return clampX(stored ?? 24, window.innerWidth);
  });
  const [facing, setFacing] = useState<1 | -1>(1);
  const [walking, setWalking] = useState(false);
  const [dragging, setDragging] = useState(false);

  const xRef = useRef(x);
  const targetRef = useRef<number | null>(null);
  const restTimer = useRef<number | null>(null);
  const dragMoved = useRef(false);

  useEffect(() => {
    const onResize = () => {
      const next = clampX(xRef.current, window.innerWidth);
      if (next !== xRef.current) {
        xRef.current = next;
        setX(next);
      }
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let last = 0;

    const scheduleRest = (delay = restDelay(Math.random)) => {
      if (restTimer.current) window.clearTimeout(restTimer.current);
      restTimer.current = window.setTimeout(() => {
        const target = pickTarget(xRef.current, window.innerWidth, Math.random);
        targetRef.current = target;
        setFacing(target > xRef.current ? 1 : -1);
        setWalking(true);
      }, delay);
    };

    const tick = (time: number) => {
      const dt = last ? Math.min(0.05, (time - last) / 1000) : 0;
      last = time;
      const target = targetRef.current;
      if (target !== null && dt > 0 && !document.hidden) {
        const { x: next, done } = stepToward(xRef.current, target, WALK_SPEED * dt);
        if (next !== xRef.current) {
          xRef.current = next;
          setX(next);
        }
        if (done) {
          targetRef.current = null;
          setWalking(false);
          scheduleRest(3600 + Math.random() * 5200);
        }
      }
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    scheduleRest(FIRST_STRIDE);
    return () => {
      window.cancelAnimationFrame(raf);
      if (restTimer.current) window.clearTimeout(restTimer.current);
    };
  }, [dragging]);

  const onPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragMoved.current = false;
    setDragging(true);
    targetRef.current = null;
    setWalking(false);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const next = clampX(event.clientX - PET_WIDTH / 2, window.innerWidth);
    if (Math.abs(next - xRef.current) > 3) dragMoved.current = true;
    xRef.current = next;
    setX(next);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDragging(false);
    try {
      window.localStorage.setItem(STORE_KEY, String(xRef.current));
    } catch {
      // 存不了就算了，位置只是锦上添花。
    }
  };

  const onClick = () => {
    if (dragMoved.current) return; // 拖完松手不算点击
    window.dispatchEvent(new CustomEvent("comm-lab:open-assistant"));
  };

  return (
    <button
      type="button"
      className="pet"
      style={{ transform: `translateX(${x}px)` }}
      data-walk={walking ? "1" : "0"}
      data-drag={dragging ? "1" : "0"}
      data-facing={facing === 1 ? "1" : "-1"}
      title="点一下问助教，按住可以把它拖走"
      aria-label="小助教，点一下打开问答"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={onClick}
    >
            <span className="pet-shadow" aria-hidden="true" />
      <span className="pet-flip">
        <span className="pet-bob">
          <span className="pet-img" />
        </span>
      </span>
    </button>
  );
}
