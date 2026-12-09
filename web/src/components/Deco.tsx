/** 이미지 → PCT 변환을 나타내는 장식 그림 (쉐브론 순차 점멸) */
export function Deco() {
  return (
    <svg className="deco mx-auto mt-3 block w-full max-w-80" viewBox="0 0 320 108" aria-hidden="true">
      <g fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="stroke-primary">
        <rect x="24" y="14" width="46" height="62" rx="3" className="stroke-muted-foreground" />
        <path d="M34 30h26M34 40h26M34 50h16" className="stroke-muted-foreground" />
        <path className="chev c1" d="M122 33l12 12-12 12" />
        <path className="chev c2" d="M154 33l12 12-12 12" />
        <path className="chev c3" d="M186 33l12 12-12 12" />
        <rect x="250" y="14" width="46" height="62" rx="3" />
      </g>
      <g className="fill-primary">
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
        <text x="47" y="94" className="fill-muted-foreground">IMAGE</text>
        <text x="160" y="76" className="fill-primary">CONVERT</text>
        <text x="273" y="94" className="fill-primary">PCT IMAGE</text>
      </g>
    </svg>
  )
}
