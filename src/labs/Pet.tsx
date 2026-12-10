import { useEffect, useRef, useState } from "react";
import { clampX, pickTarget, restDelay, stepToward, PET_WIDTH } from "./petPath";
import "./pet.css";
const WALK_SPEED = 56; // px/s
const STORE_KEY = "comm-lab:pet-x";
/** 加载后先走一小段，别让人以为它是个静物。 */
const FIRST_STRIDE = 2200;
/** 闲置这么久就犯困，给一点「活着」的感觉。 */
const DOZE_AFTER = 30000;

type Mood = "idle" | "happy" | "surprised" | "sleepy";
type Act = "jump" | "spin" | "wave";

const BUBBLE: Record<Exclude<Mood, "idle">, string> = {
  happy: "♪",
  surprised: "!",
  sleepy: "Zzz",
};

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
  const [mood, setMood] = useState<Mood>("idle");
  const [act, setAct] = useState<Act | null>(null);

  const xRef = useRef(x);
  const targetRef = useRef<number | null>(null);
  const restTimer = useRef<number | null>(null);
  const dragMoved = useRef(false);
  const moodTimer = useRef<number | null>(null);
  const actTimer = useRef<number | null>(null);
  const lastTalk = useRef(0);
  const moodRef = useRef<Mood>("idle");

  const setMoodNow = (next: Mood) => {
    moodRef.current = next;
    setMood(next);
  };

  /** 短时的情绪：到时自己回到 idle。 */
  const bump = (next: Exclude<Mood, "idle">, hold: number) => {
    lastTalk.current = Date.now();
    setMoodNow(next);
    if (moodTimer.current) window.clearTimeout(moodTimer.current);
    moodTimer.current = window.setTimeout(() => setMoodNow("idle"), hold);
  };

  /** 短时的动作：跳一下 / 转一圈。 */
  const burst = (next: Act, hold: number) => {
    setAct(next);
    if (actTimer.current) window.clearTimeout(actTimer.current);
    actTimer.current = window.setTimeout(() => setAct(null), hold);
  };

  useEffect(() => {
    if (!lastTalk.current) lastTalk.current = Date.now();
    const id = window.setInterval(() => {
      if (document.hidden || dragging || act) return;
      if (Date.now() - lastTalk.current <= DOZE_AFTER) return;
      if (moodRef.current === "sleepy") return;
      // 犯困就站住打盹，别再自己溜达。
      setWalking(false);
      targetRef.current = null;
      if (restTimer.current) {
        window.clearTimeout(restTimer.current);
        restTimer.current = null;
      }
      setMoodNow("sleepy");
    }, 4000);
    return () => window.clearInterval(id);
  }, [dragging, act]);

  useEffect(
    () => () => {
      if (moodTimer.current) window.clearTimeout(moodTimer.current);
      if (actTimer.current) window.clearTimeout(actTimer.current);
    },
    [],
  );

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
        if (moodRef.current === "sleepy") return; // 打盹时不许自己溜达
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
    bump("surprised", 900);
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
    bump("happy", 1600);
    burst("jump", 540);
    window.dispatchEvent(new CustomEvent("comm-lab:open-assistant"));
  };

  const onDoubleClick = () => {
    if (dragMoved.current) return;
    burst("spin", 720);
    bump("happy", 900);
  };

  const onContextMenu = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    if (dragMoved.current) return;
    burst("wave", 1500);
    bump("happy", 1500);
  };

  return (
    <button
      type="button"
      className="pet"
      style={{ transform: `translateX(${x}px)` }}
      data-walk={walking ? "1" : "0"}
      data-drag={dragging ? "1" : "0"}
      data-facing={facing === 1 ? "1" : "-1"}
      data-mood={mood}
      data-act={act ?? "none"}
      title="点一下问助教，双击看它转一圈，按住可以把它拖走"
      aria-label="小助教：单击打开问答，双击转一圈，右键挥手，拖动换位置"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      <span className="pet-bubble" aria-hidden="true">
        {mood === "idle" ? "" : BUBBLE[mood]}
      </span>
      <span className="pet-shadow" aria-hidden="true" />
      <span className="pet-flip">
        <span className="pet-bob">
          <span className="pet-img" />
        </span>
      </span>
    </button>
  );
}
