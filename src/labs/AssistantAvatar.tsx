/**
 * 2D 助教：五张实拍位图轮着画在一张 canvas 上。
 *
 * 之前是纯 SVG 火柴人，理由是「不依赖素材」；现在站里有真人形象的五帧
 * （`public/assistant/*.webp`，480×574，每张十几 KB），换成位图才看得出是同一个人。
 *
 * 三条实现约束：
 * 1. 全片只有一个 `requestAnimationFrame` 循环，换帧是硬切、不做交叉淡入——
 *    五帧是改图产物，像素没对齐，淡入会出双影（数字人那边已经踩过一次）。
 * 2. 素材没加载完就画底色，绝不把 `undefined` 塞给 `drawImage`。
 * 3. `prefers-reduced-motion` 下只画静帧，不眨眼、不呼吸。
 */
import { useEffect, useRef } from "react";

export type AssistantState = "idle" | "listening" | "thinking" | "speaking" | "offline";

type Props = {
  state: AssistantState;
  size?: number;
  /** 收起时只露头肩：裁掉下半身，画成一个小头像。 */
  compact?: boolean;
  /** 0–1 的张嘴幅度：说话时由 speechSynthesis 的 boundary 事件推着走。 */
  mouth?: number;
};

type FrameName = "base" | "blink" | "talk" | "think" | "smile";

const FRAMES: Record<FrameName, string> = {
  base: "assistant/base.webp",
  blink: "assistant/blink.webp",
  talk: "assistant/talk.webp",
  think: "assistant/think.webp",
  smile: "assistant/smile.webp",
};

/** 位图原始比例（480×574），展开态按它算画布高度，免得拉伸。 */
const NATURAL_RATIO = 574 / 480;

function frameUrl(name: FrameName): string {
  return `${import.meta.env.BASE_URL}${FRAMES[name]}`;
}

function loadFrame(name: FrameName): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.src = frameUrl(name);
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`助教形象加载失败：${FRAMES[name]}`));
  });
}

export function AssistantAvatar({ state, size = 160, compact = false, mouth = 0 }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const framesRef = useRef<Partial<Record<FrameName, HTMLImageElement>>>({});
  // 动画循环里要读「最新的」状态与口型，但又不能进依赖数组（进了一下就重启循环）：
  // 用 ref 转存，赋值放进 effect——渲染期间写 ref 会被 lint 判成 abrupt side effect。
  const stateRef = useRef(state);
  const mouthRef = useRef(mouth);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  useEffect(() => {
    mouthRef.current = mouth;
  }, [mouth]);

  const width = size;
  const height = Math.round(size * (compact ? 1 : NATURAL_RATIO));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    let alive = true;
    let raf = 0;
    let blinkUntil = 0;
    let nextBlinkAt = performance.now() + 2600;
    let mouthFrame: FrameName = "base";
    let nextMouthAt = 0;

    void Promise.all(
      (Object.keys(FRAMES) as FrameName[]).map(async (name) => {
        framesRef.current[name] = await loadFrame(name);
      }),
    ).catch(() => {
      /* 素材缺失就只画底色：少一块形象，好过整页崩掉。 */
    });

    const pick = (now: number): FrameName => {
      const current = stateRef.current;
      if (current === "offline") return "base";
      if (now < blinkUntil) return "blink";
      if (current === "thinking") return "think";
      if (current === "speaking") {
        if (now >= nextMouthAt) {
          mouthFrame = mouthFrame === "talk" ? "base" : "talk";
          nextMouthAt = now + 130 + Math.random() * 90;
        }
        return mouthRef.current > 0.02 || mouthFrame === "talk" ? "talk" : "base";
      }
      return "base";
    };

    const draw = (now: number) => {
      context.clearRect(0, 0, width, height);
      const frame = framesRef.current[pick(now)] ?? framesRef.current.base;
      if (!frame) {
        context.fillStyle = "#e8efe9";
        context.fillRect(0, 0, width, height);
        return;
      }

      // compact：取上半截（脸与肩）铺满正方形；展开：整张按原比例放进去。
      const sourceHeight = compact ? frame.naturalHeight * 0.62 : frame.naturalHeight;
      const sourceWidth = compact ? sourceHeight : frame.naturalWidth;
      const sourceX = compact ? (frame.naturalWidth - sourceWidth) / 2 : 0;
      const breathe = reduced ? 0 : Math.sin(now / 1600) * 1.2;

      context.save();
      if (stateRef.current === "offline") context.filter = "grayscale(0.85) opacity(0.7)";
      context.drawImage(
        frame,
        sourceX,
        0,
        sourceWidth,
        sourceHeight,
        0,
        compact ? 0 : breathe,
        width,
        height,
      );
      context.restore();
    };

    const tick = (now: number) => {
      if (!alive) return;
      if (!reduced && now >= nextBlinkAt) {
        blinkUntil = now + 120;
        nextBlinkAt = now + 3200 + Math.random() * 3800;
      }
      draw(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [width, height, compact]);

  return (
    <canvas
      ref={canvasRef}
      className={`assistant-avatar is-${state}${compact ? " is-compact" : ""}`}
      style={{ width, height }}
      role="img"
      aria-label={`助教形象：${state}`}
    />
  );
}
