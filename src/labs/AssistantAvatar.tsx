/**
 * 2D 助教：不用任何图片，全部由 SVG 画出来。
 * 五个状态只改「眼睛、嘴、手」这几处细节，外加一个 CSS 类的开关，
 * 这样离线也动得起来，且没有任何外部素材依赖。
 */
export type AssistantState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'offline'

type Props = {
  state: AssistantState
  size?: number
  /** 收起时只画头肩，口型动画也省掉。 */
  compact?: boolean
  /** 0–1 的张嘴幅度：说话时由 speechSynthesis 的 boundary 事件推着走。 */
  mouth?: number
}

const MOUTH: Record<AssistantState, string> = {
  idle: 'M78 128 Q88 134 98 128',
  listening: 'M78 129 Q88 133 98 129',
  thinking: 'M80 130 L96 130',
  speaking: 'M78 126 Q88 140 98 126 Q88 133 78 126',
  offline: 'M78 130 Q88 130 98 130',
}

export function AssistantAvatar({ state, size = 160, compact = false, mouth = 0 }: Props) {
  const eyeR = state === 'listening' ? 5.2 : 4.6
  // 说话时嘴真的会张开：0 是闭嘴，1 是张到最大；不传就退回固定表情。
  const open = state === 'speaking' ? Math.max(0, Math.min(1, mouth)) : 0
  const mouthRy = state === 'speaking' ? 1.6 + open * 5.4 : 0
  return (
    <svg
      className={`assistant-avatar is-${state}${compact ? ' is-compact' : ''}`}
      viewBox="0 0 176 200"
      width={size}
      height={size * (compact ? 1 : 1.25)}
      role="img"
      aria-label={`助教形象：${state}`}
    >
      {/* 身体与手 */}
      <path d="M40 196 Q44 152 88 150 Q132 152 136 196 Z" fill="var(--avatar-cloth, #0f766e)" opacity="0.92" />
      <circle cx="30" cy="176" r="9" fill="var(--avatar-skin, #f2c9a8)" className="assistant-hand" />
      <circle cx="146" cy="176" r="9" fill="var(--avatar-skin, #f2c9a8)" className="assistant-hand" />
      {/* 头 */}
      <ellipse cx="88" cy="96" rx="46" ry="50" fill="var(--avatar-skin, #f2c9a8)" />
      {/* 头发 */}
      <path d="M44 88 Q46 44 88 42 Q130 44 132 88 Q120 66 88 64 Q56 66 44 88 Z" fill="var(--avatar-hair, #2b2b2b)" />
      {/* 眉毛 */}
      <path d="M62 86 Q70 82 78 86" stroke="var(--avatar-hair, #2b2b2b)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M98 86 Q106 82 114 86" stroke="var(--avatar-hair, #2b2b2b)" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      {/* 眼睛：眨眼靠 CSS，thinking 时眯一点 */}
      <g className="assistant-eyes">
        <circle cx="70" cy="102" r={eyeR} fill="#1f2937" />
        <circle cx="106" cy="102" r={eyeR} fill="#1f2937" />
        <circle cx="71.6" cy="100.4" r="1.4" fill="#fff" />
        <circle cx="107.6" cy="100.4" r="1.4" fill="#fff" />
      </g>
      {/* 嘴 */}
      {state === 'speaking' ? (
        <ellipse
          cx="88"
          cy="130"
          rx={9 + open * 1.5}
          ry={mouthRy}
          fill="#7c2d12"
          className="assistant-mouth"
        />
      ) : null}
      <path d={MOUTH[state]} stroke="#8b3a3a" strokeWidth="2.6" fill={state === 'speaking' ? '#8b3a3a' : 'none'} strokeLinecap="round" />
      {/* 思考的三点 */}
      {state === 'thinking' ? (
        <g className="assistant-dots" fill="var(--brand, #0f766e)">
          <circle cx="132" cy="60" r="3.2" />
          <circle cx="143" cy="52" r="3.2" />
          <circle cx="154" cy="44" r="3.2" />
        </g>
      ) : null}
      {/* 离线：右上角断线标记 */}
      {state === 'offline' ? (
        <g stroke="var(--muted, #8f9d97)" strokeWidth="2" strokeLinecap="round">
          <path d="M134 62 L154 42" />
          <path d="M134 42 L154 62" />
        </g>
      ) : null}
    </svg>
  )
}
