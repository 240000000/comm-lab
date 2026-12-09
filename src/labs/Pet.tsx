import { useEffect, useRef, useState } from "react";
import { PET_WIDTH, clampX, pickTarget, restDelay, stepToward } from "./petPath";
import "./pet.css";

/**
 * 会走动的助教小人。
 *
 * 图形是内联 SVG 而不是位图：人像素材（public/assistant/*.webp）是
 * 480×574 的 yuv420p、带暖灰渐变底，没有 alpha，抠图会留下灰边；
 * 手绘矢量在任意缩放下都干净，动作也能直接靠 CSS 动画做。
 *
 * 行为：待机时偶尔走到可视区另一处、被拖拽会停下、点一下打开问答窗口、
 * 说话时嘴动。系统开了「减少动态效果」就只站着，不自己走。
 */

const WALK_SPEED = 46; // px / 秒
const STORE_KEY = "comm-lab:pet-x";

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function Pet() {
  // 默认站在左下角：右下角是助教小窗自己的位置，两个人别叠在一起。
  // 上次被拖到哪也在这里读：写在 effect 里会被 lint 判成「同步 setState」。
  const [x, setX] = useState(() => {
    if (typeof window === "undefined") return 0;
    try {
      const saved = Number(window.localStorage.getItem(STORE_KEY));
      if (Number.isFinite(saved) && saved > 0) return clampX(saved, window.innerWidth);
    } catch {
      // 读不出来就用默认位置。
    }
    return clampX(24, window.innerWidth);
  });
  const [facing, setFacing] = useState<1 | -1>(1);
  const [walking, setWalking] = useState(false);
  const [talking, setTalking] = useState(false);
  const [dragging, setDragging] = useState(false);

  // ref 只在事件与动画帧里写，不在渲染期写（lint 的 refs 规则会拦）。
  const xRef = useRef(x);
  const targetRef = useRef<number | null>(null);
  const restTimer = useRef<number | null>(null);
  const dragMoved = useRef(false);

  // 窗口变窄时把人拉回可视区。
  useEffect(() => {
    const onResize = () => {
      const next = clampX(xRef.current, window.innerWidth);
      xRef.current = next;
      setX(next);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // 助教开口时，小人跟着动嘴。
  useEffect(() => {
    let timer: number | null = null;
    const onSpeak = () => {
      setTalking(true);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => setTalking(false), 2400);
    };
    window.addEventListener("comm-lab:assistant-speaking", onSpeak);
    return () => {
      window.removeEventListener("comm-lab:assistant-speaking", onSpeak);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  // 走动循环：随机挑一站，按固定速度挪过去，到了歇 6～16 秒。
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let raf = 0;
    let last = 0;

    const scheduleRest = () => {
      if (restTimer.current) window.clearTimeout(restTimer.current);
      restTimer.current = window.setTimeout(() => {
        if (document.hidden || dragging) return scheduleRest();
        targetRef.current = pickTarget(xRef.current, window.innerWidth, Math.random);
        setWalking(true);
      }, restDelay(Math.random));
    };

    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const target = targetRef.current;
      if (target !== null && !dragging && !document.hidden) {
        const next = stepToward(xRef.current, target, WALK_SPEED * dt);
        if (next.x !== xRef.current) {
          xRef.current = next.x;
          setX(next.x);
          setFacing(target > next.x ? 1 : -1);
        }
        if (next.done) {
          targetRef.current = null;
          setWalking(false);
          scheduleRest();
        }
      }
      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    scheduleRest();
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
      data-talk={talking ? "1" : "0"}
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
      <svg className="pet-sprite" viewBox="0 0 64 80" role="img" aria-hidden="true">
        <ellipse cx="32" cy="76.6" rx="12.5" ry="2.2" fill="rgba(24, 24, 24, 0.10)" />
        <g className="pet-legs">
          <g className="pet-leg pet-leg-l">
            <rect x="26.2" y="56.4" width="5.6" height="13.6" rx="2.8" fill="#6d8f86" />
            <rect x="24.6" y="68.2" width="8.6" height="5" rx="2.5" fill="#2b3f3a" />
          </g>
          <g className="pet-leg pet-leg-r">
            <rect x="32.2" y="56.4" width="5.6" height="13.6" rx="2.8" fill="#6d8f86" />
            <rect x="30.8" y="68.2" width="8.6" height="5" rx="2.5" fill="#2b3f3a" />
          </g>
        </g>
        <g className="pet-torso">
          <path d="M23.6 47.4 H40.4 L42.8 57.6 Q43 60.4 40.2 60.4 H25.8 Q23 60.4 23.2 57.6 Z" fill="#2f5d57" />
          <path d="M23 40.8 Q23 34.6 28.8 33.6 H35.2 Q41 34.6 41 40.8 V49.2 Q41 51 39.2 51 H24.8 Q23 51 23 49.2 Z" fill="#f8f2e7" stroke="#e5dac8" strokeWidth="0.8" />
          <path d="M27 34 Q32 38.4 37 34" stroke="#e5dac8" strokeWidth="0.9" fill="none" strokeLinecap="round" />
          <path d="M32 37.4 V48.6" stroke="#ece2d2" strokeWidth="0.6" />
          <g fill="#d9c9b4" stroke="#cbbaa4" strokeWidth="0.3">
            <circle cx="32" cy="38.8" r="0.8" />
            <circle cx="32" cy="42.2" r="0.8" />
            <circle cx="32" cy="45.6" r="0.8" />
          </g>
        </g>
        <g className="pet-arm pet-arm-l">
          <rect x="18.2" y="39.6" width="5" height="12.4" rx="2.5" fill="#f8f2e7" stroke="#e5dac8" strokeWidth="0.7" />
          <circle cx="20.7" cy="52.8" r="2.4" fill="#ffe6d2" stroke="#ecc9b3" strokeWidth="0.6" />
        </g>
        <g className="pet-arm pet-arm-r">
          <rect x="40.8" y="39.6" width="5" height="12.4" rx="2.5" fill="#f8f2e7" stroke="#e5dac8" strokeWidth="0.7" />
          <circle cx="43.3" cy="52.8" r="2.4" fill="#ffe6d2" stroke="#ecc9b3" strokeWidth="0.6" />
        </g>
        <g transform="translate(32 24.4)">
          <path d="M-14.6 -4.4 Q-14.6 -21.6 0 -21.6 Q14.6 -21.6 14.6 -4.4" stroke="#0f766e" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <path d="M-13.8 -3.4 Q-13.8 -17.8 0 -17.8 Q13.8 -17.8 13.8 -3.4 V8.2 Q13.8 12.4 10.2 12.4 H-10.2 Q-13.8 12.4 -13.8 8.2 Z" fill="#5b3a2c" />
          <circle cy="0.4" r="12" fill="#ffe6d2" />
          <path d="M-12.2 -1.6 Q-12.6 -17.2 0 -17.6 Q12.6 -17.2 12.2 -1.6 Q10.2 -9.6 5.6 -9 Q3.4 -13.4 0.6 -9.2 Q-2.4 -13.2 -5.2 -8.8 Q-9.6 -9.4 -12.2 -1.6 Z" fill="#5b3a2c" />
          <path d="M-12.4 -2.4 Q-15.4 4.6 -12.2 12.2" stroke="#5b3a2c" strokeWidth="3.2" fill="none" strokeLinecap="round" />
          <path d="M12.4 -2.4 Q15.4 4.6 12.2 12.2" stroke="#5b3a2c" strokeWidth="3.2" fill="none" strokeLinecap="round" />
          <path d="M-0.4 -17.4 Q0.6 -22.6 4.4 -23.6" stroke="#5b3a2c" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          <rect x="-17.6" y="-4.2" width="5.2" height="7.4" rx="2.4" fill="#123f3a" />
          <rect x="12.4" y="-4.2" width="5.2" height="7.4" rx="2.4" fill="#123f3a" />
          <circle cx="-15" cy="-0.5" r="1.5" fill="#14a08f" />
          <circle cx="15" cy="-0.5" r="1.5" fill="#14a08f" />
          <path d="M-7.4 -5.8 Q-5.2 -6.8 -3.2 -6" stroke="#5b3a2c" strokeWidth="0.9" fill="none" strokeLinecap="round" />
          <path d="M3.2 -6 Q5.2 -6.8 7.4 -5.8" stroke="#5b3a2c" strokeWidth="0.9" fill="none" strokeLinecap="round" />
          <g className="pet-eyes">
            <ellipse cx="-4.8" cy="0.6" rx="2.2" ry="2.9" fill="#3a2a24" />
            <ellipse cx="4.8" cy="0.6" rx="2.2" ry="2.9" fill="#3a2a24" />
            <circle cx="-5.5" cy="-0.6" r="0.8" fill="#ffffff" />
            <circle cx="4.1" cy="-0.6" r="0.8" fill="#ffffff" />
          </g>
          <g stroke="#2b4a44" strokeWidth="1" fill="none" opacity="0.95">
            <circle cx="-4.8" cy="0.6" r="4.4" />
            <circle cx="4.8" cy="0.6" r="4.4" />
            <path d="M-0.4 0.6 h0.8" />
            <path d="M-9.2 0.4 l-2.6 -0.5" />
            <path d="M9.2 0.4 l2.6 -0.5" />
          </g>
          <ellipse cx="-8.9" cy="4.6" rx="2.2" ry="1.3" fill="#f6ab9c" opacity="0.6" />
          <ellipse cx="8.9" cy="4.6" rx="2.2" ry="1.3" fill="#f6ab9c" opacity="0.6" />
          <path className="pet-mouth" d="M-1.6 6 Q0 7.6 1.6 6" stroke="#b4563f" strokeWidth="1.1" fill="none" strokeLinecap="round" />
        </g>
      </svg>
    </button>
  );
}
