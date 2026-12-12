export function Brand() {
  return <h1 className="brand">
    <svg viewBox="0 0 535 194" role="img" aria-label="CIRCUIT LAB" fill="currentColor" fillRule="evenodd">
      <g transform="translate(55 2) skewX(-15) scale(.865 1)">
        <path id="c" d="M19 0H85V22H33L28 27V60L33 65H85V87H19L0 68V19Z"/>
        <path d="M93 0H122V87H93ZM131 0H208L222 14V46L210 57H202L227 87H192L170 58H159V87H131ZM159 21V38H190L194 34V25L190 21Z"/>
        <use href="#c" x="231"/>
        <path d="M324 0H352V60L357 65H380L385 60V0H413V68L394 87H343L324 68ZM422 0H451V87H422ZM460 0H544V22H516V87H488V22H460Z"/>
      </g>
      <g transform="translate(26 99) skewX(-15)" fill="var(--yellow)">
        <path d="M0 0H34V68H98L86 93H0ZM92 93L139 0H189L217 93H182L178 77H137L129 93ZM147 55H173L165 21H163Z"/>
        <path d="M223 0H316L331 14V35L320 45L334 56V78L318 93H223ZM256 21V36H295L299 32V25L295 21ZM256 56V72H297L301 68V60L297 56Z"/>
        <path d="M347 0H379V31H347ZM411 0H443V31H411ZM379 31H411V62H379ZM347 62H379V93H347ZM411 62H443V93H411Z"/>
        <path opacity=".56" d="M443 31H475V62H443Z"/>
        <path opacity=".24" d="M475 0H507V31H475ZM475 62H507V93H475Z"/>
      </g>
    </svg>
    <span>サーキット・ラボ</span>
  </h1>
}

const icons = {
  mountain:<path d="M1 20 11 3l5 8 2-3 5 12H1Zm6-10 4 3 3-3m2 1 3 5"/>,
  edit:<path d="m4 15 12-12 5 5-12 12-6 1 1-6Zm9-9 5 5"/>,
  expand:<path d="M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6"/>,
  shrink:<path d="M3 9h6V3m6 0v6h6M3 15h6v6m6 0v-6h6"/>,
  trophy: <><path d="M6 4h12v5c0 4-2.6 7-6 7s-6-3-6-7zM6 6H2c0 4 1.6 6 5 6m11-6h4c0 4-1.6 6-5 6M12 16v4m-5 1h10"/></>,
  flag: <><path d="M4 22V3m1 0h15v12H5"/><path fill="currentColor" stroke="none" d="M5 3h5v4H5zm10 0h5v4h-5zm-5 4h5v4h-5zm-5 4h5v4H5zm10 0h5v4h-5z"/></>,
  play: <path fill="currentColor" d="M5 3 21 12 5 21Z"/>,
  pause: <path strokeWidth="5" d="M7 5v14M17 5v14"/>,
  back: <path d="M21 12H3m8-8-8 8 8 8"/>,
  retry: <path d="M3 10a9 9 0 1 1 1 7M3 4v6h6"/>,
  rotate: <><rect x="2" y="7" width="20" height="11" rx="2"/><path d="M19 11v3M6 4A9 9 0 0 1 18 4l-4 0"/></>,
  steering: <><circle cx="12" cy="12" r="10"/><path d="m3 10 7 3 1 8m10-11-7 3-1 8M3 9h18"/></>,
  volume: <path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>,
  muted: <path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>,
}

export function Icon({name}: { name:keyof typeof icons }) {
  return <svg className="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">{icons[name]}</svg>
}
