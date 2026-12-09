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
      <svg className="pet-sprite" viewBox="0 0 88 110" role="img" aria-hidden="true">
        <g className="pet-flip">
          <ellipse cx="44" cy="106.6" rx="21" ry="3.1" fill="rgba(24, 24, 24, 0.10)" />

          {/* 两条腿分开画：大腿、袜口、鞋，走路时各自摆动 */}
          <g className="pet-legs">
            <g className="pet-leg pet-leg-l">
              <rect x="34.2" y="73.4" width="6.6" height="13" rx="3.3" fill="#eccfb6" />
              <rect x="34.7" y="85.2" width="5.6" height="11.4" rx="2.8" fill="#f3ddc8" />
              <rect x="34.7" y="88.4" width="5.6" height="3" fill="#f8f2e7" />
              <rect x="32.4" y="95.2" width="9.6" height="7" rx="3.4" fill="#24534d" />
              <path d="M33 99.8 H41.6" stroke="#143833" strokeWidth="0.9" strokeLinecap="round" opacity="0.7" />
            </g>
            <g className="pet-leg pet-leg-r">
              <rect x="47.2" y="73.4" width="6.6" height="13" rx="3.3" fill="#f0d8c2" />
              <rect x="47.7" y="85.2" width="5.6" height="11.4" rx="2.8" fill="#f6e3cf" />
              <rect x="47.7" y="88.4" width="5.6" height="3" fill="#f8f2e7" />
              <rect x="44.4" y="95.2" width="9.6" height="7" rx="3.4" fill="#2b6159" />
              <path d="M45 99.8 H53.6" stroke="#143833" strokeWidth="0.9" strokeLinecap="round" opacity="0.7" />
            </g>
          </g>

          {/* 手臂在躯干外侧，袖口、小臂、手分三段，摆动时看得出是胳膊 */}
          <g className="pet-arms">
            <g className="pet-arm pet-arm-l">
              <rect x="27.2" y="52.2" width="7" height="12.6" rx="3.5" fill="#f8f2e7" stroke="#e5dac8" strokeWidth="0.9" />
              <rect x="27.9" y="63.4" width="5.8" height="9.4" rx="2.9" fill="#ffe6d2" stroke="#ecc9b3" strokeWidth="0.8" />
              <circle cx="30.8" cy="74.6" r="3.2" fill="#ffe6d2" stroke="#ecc9b3" strokeWidth="0.8" />
            </g>
            <g className="pet-arm pet-arm-r">
              <rect x="53.8" y="52.2" width="7" height="12.6" rx="3.5" fill="#f8f2e7" stroke="#e5dac8" strokeWidth="0.9" />
              <rect x="54.3" y="63.4" width="5.8" height="9.4" rx="2.9" fill="#ffe6d2" stroke="#ecc9b3" strokeWidth="0.8" />
              <circle cx="57.2" cy="74.6" r="3.2" fill="#ffe6d2" stroke="#ecc9b3" strokeWidth="0.8" />
            </g>
          </g>

          {/* 躯干：奶油色开衫、门襟三粒扣、青绿短裙 */}
          <g className="pet-torso">
            <path d="M32.6 74 H55.4 L58 84.6 Q58.3 86.6 56.2 86.6 H31.8 Q29.7 86.6 30 84.6 Z" fill="#2f8f86" />
            <path d="M30.6 84.2 H57.4" stroke="#28776f" strokeWidth="1.4" strokeLinecap="round" />
            <rect x="32.6" y="46.6" width="22.8" height="30.2" rx="9.2" fill="#f8f2e7" stroke="#e5dac8" strokeWidth="1" />
            <path d="M39.4 46.6 Q44 53.4 48.6 46.6" stroke="#e5dac8" strokeWidth="1.1" fill="none" strokeLinecap="round" />
            <path d="M44 54.4 V72.6" stroke="#ece2d2" strokeWidth="0.9" />
            <g fill="#2f5d57" stroke="#254c47" strokeWidth="0.35">
              <circle cx="44" cy="58.4" r="1.5" />
              <circle cx="44" cy="63.8" r="1.5" />
              <circle cx="44" cy="69.2" r="1.5" />
            </g>
          </g>

          <rect x="41" y="41.4" width="6" height="7" fill="#ffe6d2" />

          {/* 头：圆脸、齐刘海、呆毛、圆框眼镜、耳机 */}
          <g transform="translate(44 26)">
            <path d="M-15.4 -6.6 Q-15.4 -22.6 0 -22.6 Q15.4 -22.6 15.4 -6.6" stroke="#0f766e" strokeWidth="2.8" fill="none" strokeLinecap="round" />
            <circle r="16.6" fill="#5b3a2c" />
            <ellipse cy="0.6" rx="14.8" ry="14.2" fill="#ffe6d2" />
            <path d="M-14.8 -2.4 Q-14.8 -17.6 0 -18 Q14.8 -17.6 14.8 -2.4 Q10.4 -10.8 5.4 -9.8 Q2.6 -14.6 0.4 -9.4 Q-2.4 -14.6 -5.4 -9.6 Q-10.4 -10.8 -14.8 -2.4 Z" fill="#5b3a2c" />
            <path d="M-14.2 -3 Q-17.6 5.4 -14 14.6" stroke="#5b3a2c" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M14.2 -3 Q17.6 5.4 14 14.6" stroke="#5b3a2c" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M-0.2 -18.2 Q1.2 -24.2 6 -26" stroke="#5b3a2c" strokeWidth="2" fill="none" strokeLinecap="round" />
            <rect x="-19.6" y="-6.6" width="6" height="8.6" rx="2.8" fill="#123f3a" />
            <rect x="13.6" y="-6.6" width="6" height="8.6" rx="2.8" fill="#123f3a" />
            <circle cx="-16.6" cy="-2.3" r="1.7" fill="#14a08f" />
            <circle cx="16.6" cy="-2.3" r="1.7" fill="#14a08f" />
            <path d="M-8.4 -7.6 Q-5.8 -8.8 -3.4 -7.8" stroke="#5b3a2c" strokeWidth="1" fill="none" strokeLinecap="round" />
            <path d="M3.4 -7.8 Q5.8 -8.8 8.4 -7.6" stroke="#5b3a2c" strokeWidth="1" fill="none" strokeLinecap="round" />
            <g className="pet-eyes">
              <ellipse cx="-5.4" cy="1" rx="2.7" ry="3.5" fill="#3a2a24" />
              <ellipse cx="5.4" cy="1" rx="2.7" ry="3.5" fill="#3a2a24" />
              <circle cx="-6.3" cy="-0.4" r="0.95" fill="#ffffff" />
              <circle cx="4.5" cy="-0.4" r="0.95" fill="#ffffff" />
            </g>
            <g stroke="#2b4a44" strokeWidth="1.15" fill="none" opacity="0.95">
              <circle cx="-5.4" cy="1" r="5.3" />
              <circle cx="5.4" cy="1" r="5.3" />
              <path d="M-0.4 1 h0.8" />
              <path d="M-10.4 0.6 l-3 -0.6" />
              <path d="M10.4 0.6 l3 -0.6" />
            </g>
            <path d="M-7.4 -6.2 Q-5.2 -7.2 -3.2 -6.4" stroke="#5b3a2c" strokeWidth="1" fill="none" strokeLinecap="round" />
            <path d="M3.2 -6.4 Q5.2 -7.2 7.4 -6.2" stroke="#5b3a2c" strokeWidth="1" fill="none" strokeLinecap="round" />
            <ellipse cx="-10.2" cy="5.6" rx="2.8" ry="1.6" fill="#f6ab9c" opacity="0.6" />
            <ellipse cx="10.2" cy="5.6" rx="2.8" ry="1.6" fill="#f6ab9c" opacity="0.6" />
            <path className="pet-mouth" d="M-1.9 7 Q0 8.9 1.9 7" stroke="#b4563f" strokeWidth="1.3" fill="none" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    </button>
  );
}
