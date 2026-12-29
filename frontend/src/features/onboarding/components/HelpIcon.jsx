/** 같은 유리병을 사용하고 목록은 하트, 만들기는 더하기 기호로 구분한다. */
function JarIcon({ create = false }) {
  const ink = create ? "#777337" : "#95622d";
  return (
    <g stroke={ink}>
      <path fill="#fcf7e6" d="M12.4 8.2v2.6c0 2.1-4.6 2.4-4.6 7.9v7.4c0 4.8 3.1 5.8 12.1 5.8 9.2 0 12.2-1.1 12.2-5.8v-7.4c0-5.3-4.5-5.8-4.5-7.9V8.2Z"/>
      <path fill="#d8c7a3" fillOpacity=".42" stroke="none" d="M14 11h12q0 2 2 3-8-1.5-16 0ZM9 18q1 10 4 10.5 7 1.5 14 0 3-.5 4-10v8q0 5-11 5T9 26Z"/>
      <path stroke="#fff" strokeWidth="1.9" d="M14.2 14.6q-3.1 1-3 4.9v5"/>
      <path fill={create ? "#e1dfbf" : "#ecc48a"} d="M11 5.6v3.3c.3 2.7 17.6 2.7 18 0V5.6"/>
      <ellipse cx="20" cy="5.6" rx="9" ry="1.9" fill="#fff3d5"/>
      <path strokeWidth=".6" d="M11.4 7.4q6.8 2.1 17.3 0"/>
      {create ? (
        <path stroke="#737a3c" strokeWidth="2.2" d="M20 16.7v9.1m-4.6-4.6h9.2"/>
      ) : (
        <>
          <path strokeWidth=".9" d="M28 10.6q5-5 5.7-1.9.7 2.7-5.7 1.9-3 6-3.6 3.1-.4-2.1 3.6-3.1 5.1 2.1 6.4 6.4"/>
          <path fill="#f5ac88" stroke="#bb5d3c" strokeWidth=".75" d="M20 19c-4.5-5.6-9.1 1.1 0 7.2 9-6.6 4.3-12.6 0-7.2Z"/>
        </>
      )}
    </g>
  );
}

// 작은 크기에서도 종이와 잉크의 색이 구분되도록 옅은 밑색 위에 선과 하이라이트를 겹친다.
const icons = {
  welcome: (
    <g transform="rotate(-8 20 18)" stroke="#aa753b" strokeWidth=".85">
      <path fill="#d5a66b" d="M1.4 9.6q12-3.7 18.6 1 6.7-4.5 18.5-1v18q-10-1.4-17.3.5-1.8 1.8-3.2 0-6.6-1.6-16.6-.1Z"/>
      <path fill="#eed6ab" d="M3 9.3v16.6q11.5-1.6 17 .8 6.4-2.4 17-.7V9.2"/>
      <path fill="#fff6e4" d="M20 26.6q-6.5-4.2-16-2.5V7.3q10.3-3.3 16 2.1 5.7-5.2 16-2.5v17q-9.3-1.8-16 2.7Z"/>
      <path fill="#f4d7a8" fillOpacity=".48" stroke="none" d="M17 8.2q3.4 2.4 6 0l-1.2 17-1.8 1.2-2-1.2Z"/>
      <path d="M20 9.4v16.4M7 11.3q4-1.1 9 .5M7 14.5q5-1 9 .6M7 17.8q3.5-.7 9 .6M8.7 21q4-.4 7.3.6" strokeWidth=".6" stroke="#c5965d"/>
      <path stroke="#718040" strokeWidth=".7" fill="#adba73" d="M23 21q2.4-6 9-10M25 17q-3-.7-2.4-4.2Q26 14 25 17Zm.4-.3q3.3-2.2 6 0-2 2.3-6 0Zm2.7-3.3q-1-3 .9-4.6 1.6 2.3-.9 4.6Z"/>
    </g>
  ),
  list: <JarIcon />,
  create: <JarIcon create />,
  draw: (
    <g stroke="#805125" strokeWidth=".9">
      <path fill="#c8995e" d="M16.3 19.3C25 10 34 3 36 4.6s-6.2 11-16 18.9Z"/>
      <path stroke="#f5d69b" strokeWidth="1.2" d="m20 17.4 14-11"/>
      <path fill="#f4d494" d="m17.4 17.8 4.3 4.6-4.8 4.1-3.8-3.8Z"/>
      <path strokeWidth=".65" d="m16.2 19 4.2 4.3"/>
      <path fill="#f4c690" d="M1.2 29.5c9.7-.4 8-9.6 14.3-7.7 7 2.1-2 12.6-14.3 7.7Z"/>
      <path fill="#e77450" stroke="#bb5139" strokeWidth=".65" d="M1.2 29.5q6.3-.4 8.2-4.2l1.4.6 2.1-1.3 1.9.7.5 2.1q-5.9 5.5-14.1 2.1Z"/>
      <path stroke="#fcc2a4" d="M5.2 29.5q4 .1 6.5-2.2"/>
    </g>
  ),
  scope: (
    <g stroke="#b67a24">
      <path fill="#b49460" stroke="#735329" d="M2 28.4 21 11l2.7 2.8L4.6 31.1C2.7 32.9.1 30.5 2 28.4Z"/>
      <path stroke="#f4d79d" d="M3.1 29.1 20.4 13"/>
      <path fill="#ffda78" d="m20.6 10 3-3.4.7 4.5 4.2 2.1-4.5 1.3-1.5 4.2-2.1-4.1-4.7-.5 3.3-3.3Z"/>
      <path stroke="#dc8d21" fill="#ffe490" strokeWidth=".7" d="M31 1.6q0 4 4 4.6-4 .6-4 4.6-.6-4-4-4.6 3.4-.6 4-4.6Zm5.2 10q.3 3 3.3 3.5-3 .4-3.3 3.5-.4-3-3.1-3.5 2.7-.5 3.1-3.5ZM29.4 19q.4 4.4 4.3 4.8-4 .5-4.3 4.6-.5-4-4.2-4.6 3.7-.5 4.2-4.8Z"/>
    </g>
  ),
  cut: (
    <>
      <rect x="4" y="4.8" width="25" height="23" rx="3" stroke="#b37b39" strokeDasharray="4 2"/>
      <g stroke="#5b633a" fill="#b4ba85">
        <path d="M30 21 19.4 29c6.1 1.2 8.2-2.3 11.9-5.7Zm-.7 6-13.2-11q2.2 6.7 12.4 12.9Z"/>
        <ellipse cx="31.8" cy="20.8" rx="3.3" ry="2.5" transform="rotate(-32 31.8 20.8)" fill="#fff9ee" strokeWidth="1.7"/>
        <ellipse cx="31" cy="29" rx="3.4" ry="2.4" transform="rotate(34 31 29)" fill="#fff9ee" strokeWidth="1.7"/>
        <circle cx="25.6" cy="24.7" r="1.2" fill="#f7d392"/>
      </g>
    </>
  ),
  slot: (
    <g stroke="#a26526">
      <path strokeWidth="1.65" d="M20 3v7M10.4 6.4l3.1 4.3M29.4 6.4l-3.1 4.3"/>
      <rect x="2.2" y="15" width="35.6" height="12.6" rx="5.3" fill="#f0d19d"/>
      <rect x="3.7" y="15.6" width="32.6" height="10" rx="4.2" fill="#ffefd2" stroke="none"/>
      <rect x="8" y="19.2" width="24" height="2.6" rx="1.3" fill="#806137" stroke="#664723"/>
      <path stroke="#fff9ee" d="M10 23h19"/>
    </g>
  ),
  note: (
    <g transform="rotate(-12 20 18)" stroke="#ad6a28">
      <rect x="2" y="8" width="36" height="20" rx="2" fill="#f8e2bf"/>
      <path d="m3 27 14-10h6l14 10" fill="#ffedd0" stroke="#e1b67d" strokeWidth=".7"/>
      <path d="M3 9q8.4 6.4 17 11Q30 14 37 9" fill="#fff4dc"/>
      <path fill="#f5ae89" stroke="#b75b36" strokeWidth=".65" d="M20 17c-3.8-4.1-7.2 1.1 0 5.5 7.5-4.4 3.7-9.6 0-5.5Z"/>
    </g>
  ),
  invite: (
    <g stroke="#636a32">
      <circle cx="27.8" cy="14" r="4.4" fill="#d8d9af"/>
      <path fill="#c0c38e" d="M20 27.3c0-11.9 15.6-11.7 15.6 0Z"/>
      <circle cx="13.9" cy="12" r="5.2" fill="#c4cc99"/>
      <path fill="#b7bd84" d="M5 27.3c-.4-13.6 17.9-13.6 17.8 0Z"/>
      <path fill="#f5efd8" stroke="none" opacity=".4" d="M6 26c.7-8.3 8.3-9.3 11.4-6.7q-5 0-6 6.7Zm17.9 0q-.2-2-.8-3.2 2.7-3.8 7.1-2.6-4.1 1.6-4.1 5.8Z"/>
      <path d="M10.8 11.8q.2-2.7 3.3-3M25.5 14q0-2.3 2-2.5" stroke="#fff7db" strokeWidth="1.5"/>
    </g>
  ),
  chat: (
    <g stroke="#ac5b24">
      <path fill="#ffd8b8" d="M10.5 26c-3.5-1.9-5-4.7-5-8.5 0-14.4 29.2-14.6 29.2-.1 0 8.4-9.2 12.3-19.4 10.3L9 31.5Z"/>
      <path d="M8.2 17c.4-5 5.5-8 11.3-8" stroke="#fff0db" strokeWidth="2.1"/>
      {[14, 20, 26].map(x => <circle key={x} cx={x} cy="17.6" r="1.2" strokeWidth=".8" fill="#c8854f"/>)}
    </g>
  ),
  turn: (
    <g stroke="#6d7337">
      <path fill="#ebedd3" d="M7 11 20 5l13 6v14l-13 6-13-6Z"/>
      <path fill="#f8f6e5" d="m7 11 13 6.2L33 11 20 5Z"/>
      <path fill="#d4d9ad" d="M20 17.2V31l13-6V11Z"/>
      <path stroke="#fffff4" d="m9 13.4 9.2 4.5m3.3.6 9.8-4.9"/>
    </g>
  ),
  daily: (
    <g stroke="#af7333" strokeWidth=".85">
      <path d="m1 15 25-6 5.4 18-25 5Z" fill="#fff1d7"/>
      <path d="M5 17 24 13l3 11-19 3Z" fill="#e8d7a6" stroke="#c7ae7e"/>
      <g transform="rotate(-8 22 17)">
        <rect x="7.5" y="6" width="30" height="22.5" rx=".9" fill="#fff6e2"/>
        <path d="M11 9h23v15H11Z" fill="#c2d5cf" stroke="#9ea79a"/>
        <circle cx="17" cy="13.4" r="2" fill="#fff8cd" stroke="none"/>
        <path fill="#a7af75" stroke="#8a9058" d="M11 21q4-5.7 11-1.4 6.2-7.6 12-1V24H11Z"/>
        <path fill="#849154" stroke="none" d="M11.5 23.6v-1q4-3.9 12 .2 5.7-4.4 10-.8v1.6Z"/>
      </g>
    </g>
  ),
};

/** 이용 방법의 글자 옆에 놓는 장식 그림으로, 메뉴 이름은 버튼에서만 읽는다. */
export default function HelpIcon({ topic }) {
  return (
    <svg className="help-icon" aria-hidden="true" width="40" height="36" viewBox="0 0 40 36"
      fill="none" strokeWidth="1.05" strokeLinecap="round" strokeLinejoin="round">
      {icons[topic]}
    </svg>
  );
}
