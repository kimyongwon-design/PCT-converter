/** 이미지 → PCT 변환을 AI가 처리하는 모습을 나타내는 장식 그림 (스캔 → 신경망 연산 → 출력) */
export function Deco() {
  return (
    <svg className="deco mx-auto mt-3 block w-full max-w-80" viewBox="0 0 320 108" aria-hidden="true">
      <g fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="stroke-primary">
        <rect x="24" y="14" width="46" height="62" rx="3" className="stroke-foreground" />
        <path d="M34 30h26M34 40h26M34 50h16" className="stroke-foreground" />
        <path className="scan" d="M26 16h42" />
        <rect x="250" y="14" width="46" height="62" rx="3" />
      </g>
      <g strokeWidth="1" className="stroke-primary net">
        <g className="links" opacity=".35">
          <line x1="112" y1="30" x2="160" y2="22" />
          <line x1="112" y1="30" x2="160" y2="37" />
          <line x1="112" y1="30" x2="160" y2="52" />
          <line x1="112" y1="30" x2="160" y2="67" />
          <line x1="112" y1="45" x2="160" y2="22" />
          <line x1="112" y1="45" x2="160" y2="37" />
          <line x1="112" y1="45" x2="160" y2="52" />
          <line x1="112" y1="45" x2="160" y2="67" />
          <line x1="112" y1="60" x2="160" y2="22" />
          <line x1="112" y1="60" x2="160" y2="37" />
          <line x1="112" y1="60" x2="160" y2="52" />
          <line x1="112" y1="60" x2="160" y2="67" />
          <line x1="160" y1="22" x2="208" y2="30" />
          <line x1="160" y1="22" x2="208" y2="45" />
          <line x1="160" y1="22" x2="208" y2="60" />
          <line x1="160" y1="37" x2="208" y2="30" />
          <line x1="160" y1="37" x2="208" y2="45" />
          <line x1="160" y1="37" x2="208" y2="60" />
          <line x1="160" y1="52" x2="208" y2="30" />
          <line x1="160" y1="52" x2="208" y2="45" />
          <line x1="160" y1="52" x2="208" y2="60" />
          <line x1="160" y1="67" x2="208" y2="30" />
          <line x1="160" y1="67" x2="208" y2="45" />
          <line x1="160" y1="67" x2="208" y2="60" />
        </g>
      </g>
      <g className="fill-primary">
        <circle className="node l1 n1" cx="112" cy="30" r="4" />
        <circle className="node l1 n2" cx="112" cy="45" r="4" />
        <circle className="node l1 n3" cx="112" cy="60" r="4" />
        <circle className="node l2 n1" cx="160" cy="22" r="4" />
        <circle className="node l2 n2" cx="160" cy="37" r="4" />
        <circle className="node l2 n3" cx="160" cy="52" r="4" />
        <circle className="node l2 n1" cx="160" cy="67" r="4" />
        <circle className="node l3 n1" cx="208" cy="30" r="4" />
        <circle className="node l3 n2" cx="208" cy="45" r="4" />
        <circle className="node l3 n3" cx="208" cy="60" r="4" />
      </g>
      <g className="fill-primary">
        <circle className="sig s1" cx="74" cy="45" r="2.5" />
        <circle className="sig s2" cx="74" cy="45" r="2.5" />
        <circle className="sig s3" cx="74" cy="45" r="2.5" />
        <circle className="dot d1" cx="262" cy="30" r="3" />
        <circle className="dot d2" cx="274" cy="30" r="3" />
        <circle className="dot d3" cx="286" cy="30" r="3" />
        <circle className="dot d2" cx="262" cy="45" r="3" />
        <circle className="dot d3" cx="274" cy="45" r="3" />
        <circle className="dot d1" cx="286" cy="45" r="3" />
        <circle className="dot d3" cx="262" cy="60" r="3" />
        <circle className="dot d1" cx="274" cy="60" r="3" />
        <circle className="dot d2" cx="286" cy="60" r="3" />
      </g>
      <g fontSize="9" fontWeight="600" textAnchor="middle" letterSpacing=".5">
        <text x="47" y="94" className="fill-foreground">IMAGE</text>
        <text x="160" y="94" className="fill-primary">CONVERT</text>
        <text x="273" y="94" className="fill-primary">PCT IMAGE</text>
      </g>
    </svg>
  )
}
