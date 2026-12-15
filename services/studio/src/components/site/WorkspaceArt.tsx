import type { CSSProperties } from "react";

/**
 * The picture of a lesson workspace beside the headline, drawn in the coordinates of the design (2576 wide). It is
 * an illustration: hidden from screen readers, which get the same facts from the text next to it.
 */

const rise = (i: number) => ({ "--i": i }) as CSSProperties;
const INK = "#14213d";
const BLUE = "#1d4f91";

const Card = ({ x, y, w, h, r = 12 }: { x: number; y: number; w: number; h: number; r?: number }) => (
  <rect x={x} y={y} width={w} height={h} rx={r} fill="#fff" stroke="#e3e7ef" />
);

const Btn = ({ x, y, w, label, size = 12 }: { x: number; y: number; w: number; label: string; size?: number }) => (
  <g>
    <rect x={x} y={y} width={w} height={26} rx={6} fill="#fff" stroke="#d8dde8" />
    <text x={x + w / 2} y={y + 17.5} textAnchor="middle" fontSize={size} fontWeight="500" fill="#1f2937">{label}</text>
  </g>
);

const T = ({ x, y, size = 14, weight = 400, fill = INK, anchor, length, children }: { x: number; y: number; size?: number; weight?: number; fill?: string; anchor?: "middle" | "end"; length?: number; children: React.ReactNode }) => (
  <text x={x} y={y} fontSize={size} fontWeight={weight} fill={fill} textAnchor={anchor} textLength={length} lengthAdjust={length ? "spacingAndGlyphs" : undefined}>{children}</text>
);

/** A leaf or branch of the mind map. */
const Node = ({ x, y, w, label, fill, stroke, bold }: { x: number; y: number; w: number; label: string; fill: string; stroke: string; bold?: boolean }) => (
  <g>
    <rect x={x} y={y - 9} width={w} height={18} rx={4} fill={fill} stroke={stroke} />
    <text x={x + w / 2} y={y + 3.4} textAnchor="middle" fontSize={bold ? 9.6 : 9.2} fontWeight={bold ? 700 : 500} fill={INK}>{label}</text>
  </g>
);

const AudioBars = ({ x, y, fill = BLUE }: { x: number; y: number; fill?: string }) => (
  <g stroke={fill} strokeWidth="2.6" strokeLinecap="round">
    <path d={`M${x} ${y - 4}v8M${x + 5} ${y - 9}v18M${x + 10} ${y - 6}v12M${x + 15} ${y - 2}v4`} />
  </g>
);

const WAVE = [4, 6, 10, 16, 26, 40, 22, 14, 30, 46, 34, 20, 38, 28, 12, 18, 8, 4, 10, 22, 34, 24, 12, 16, 30, 42, 28, 18, 10, 24, 36, 20, 12, 8, 4];

export function WorkspaceArt() {
  return (
    <svg className="art" viewBox="1281 254 1056 810" aria-hidden="true" focusable="false" lang="en">
      <defs>
        <linearGradient id="w-ai" x1="0" x2="1"><stop offset="0" stopColor="#1b44d8" /><stop offset="1" stopColor="#8b2be2" /></linearGradient>
        <linearGradient id="w-ring" x1="0" x2="1"><stop offset="0" stopColor="#86efac" /><stop offset="0.6" stopColor="#93c5fd" /><stop offset="1" stopColor="#d8a4fb" /></linearGradient>
        <linearGradient id="w-made" x1="0" x2="1"><stop offset="0" stopColor="#ecfdf5" /><stop offset="1" stopColor="#f6edff" /></linearGradient>
        <filter id="w-shadow" filterUnits="userSpaceOnUse" x="1181" y="154" width="1260" height="1010"><feDropShadow dx="0" dy="10" stdDeviation="14" floodColor="#1e2a55" floodOpacity="0.16" /></filter>
        <clipPath id="w-window"><rect x="1355" y="318" width="897" height="658" rx="14" /></clipPath>
      </defs>

      {/* the browser window */}
      <g className="art-in" style={rise(0)}>
        <rect x="1355" y="318" width="897" height="658" rx="14" fill="#fff" filter="url(#w-shadow)" />
        <g clipPath="url(#w-window)">
          <rect x="1355" y="318" width="897" height="70" fill="#f1f3f6" />
          <rect x="1355" y="318" width="897" height="37" fill="#dfe2e7" />
          <circle cx="1379" cy="337" r="5.6" fill="#ec5f57" /><circle cx="1396" cy="337" r="5.6" fill="#f4bf4f" /><circle cx="1413" cy="337" r="5.6" fill="#57c454" />
          <path d="M1428 355q8 0 8-8v-13q0-9 9-9h192q9 0 9 9v13q0 8 8 8Z" fill="#f1f3f6" />
          <path d="M1453.5 333.5l6 3.5v7l-6 3.500-6-3.500v-7Z" fill="url(#w-ai)" />
          <T x={1467} y={344} size={11.5}>Exploring_Magnets</T>
          <path d="M1628 336l7 7m0-7-7 7M1660 340h11m-5.500-5.500v11" stroke="#374151" strokeWidth="1.4" />

          <g stroke="#3f4753" strokeWidth="1.7" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <path d="M1381 371h-11m5-5-5 5 5 5" />
            <path d="M1396 371h11m-5-5 5 5-5 5" stroke="#b4bac4" />
            <path d="M1436 371a6 6 0 1 1-2-4.500l2 2m0-5v5h-5" />
          </g>
          <rect x="1449" y="360" width="741" height="23" rx="11.5" fill="#fff" />
          <rect x="1461" y="370" width="9" height="7" rx="1.5" fill="#4b5563" /><path d="M1463 370v-2a2.500 2.500 0 0 1 5 0v2" fill="none" stroke="#4b5563" strokeWidth="1.3" />
          <T x={1479} y={376} size={12} fill="#374151">studio.yourschool.in/workspace/exploring-magnets</T>
          <path d="M2171 365l1.900 4 4.300.5-3.200 3 .9 4.300-3.900-2.200-3.900 2.200.9-4.300-3.200-3 4.300-.5Z" fill="none" stroke="#3f4753" strokeWidth="1.3" />
          <circle cx="2206" cy="371" r="9" fill="#374151" /><circle cx="2206" cy="368" r="3" fill="#fff" /><path d="M2200 377q6-7 12 0" fill="#fff" />
          <g fill="#374151"><circle cx="2233" cy="365" r="1.7" /><circle cx="2233" cy="371" r="1.7" /><circle cx="2233" cy="377" r="1.7" /></g>

          {/* workspace header and tabs */}
          <path d="M1355 388h897M1355 434h897M1355 475h897" stroke="#e5e8ef" />
          <rect x="1355" y="476" width="897" height="500" fill="#fbfcfe" />
          <T x={1377} y={417} size={17.5} weight={700} length={436}>Lesson Workspace: Chapter 4 — Photosynthesis (Grade 9)</T>
          <rect className="art-glow" x="1830" y="398" width="128" height="26" rx="6" fill="url(#w-ai)" />
          <path className="art-spark" d="M1846 405l1.800 4.700 4.700 1.800-4.700 1.800-1.800 4.700-1.800-4.700-4.700-1.800 4.700-1.800Z" fill="#fff" />
          <T x={1858} y={415.5} size={11.5} weight={600} fill="#fff">Generate with AI</T>
          <Btn x={1966} y={398} w={148} label="Preview as student ▾" size={11} />
          <Btn x={2122} y={398} w={109} label="Share with Class" size={11} />
          <g>
            <T x={1395} y={459} size={13} weight={500} fill="#4b5563">Sources</T>
            <T x={1490} y={459} size={13} weight={500} fill="#4b5563">Review</T>
            <T x={1559} y={459} size={13} weight={700} fill={BLUE}>Mind Maps</T>
            <rect x="1549" y="472" width="106" height="3" fill={BLUE} />
            <T x={1691} y={459} size={13} weight={500} fill="#4b5563">Flashcards</T>
            <T x={1810} y={459} size={13} weight={500} fill="#4b5563">Audio Recaps</T>
            <T x={1941} y={459} size={13} weight={500} fill="#4b5563">Quizzes</T>
          </g>

          {/* mind map */}
          <Card x={1371} y={490} w={425} h={314} />
          <path d="M1371 540h425" stroke="#e5e8ef" />
          <g stroke={BLUE} strokeWidth="1.8" fill="none"><circle cx="1402" cy="509" r="3.4" /><circle cx="1391" cy="515" r="3.4" /><circle cx="1402" cy="521" r="3.4" /><path d="M1394 513.500l5-3m-5 6 5 3" /></g>
          <T x={1415} y={521} size={15.5} weight={700}>Interactive Mind Map</T>
          <Btn x={1615} y={554} w={67} label="+ Zoom" size={11.5} />
          <Btn x={1690} y={554} w={91} label="⛶ Fullscreen" size={11} />
          <g className="art-flow" fill="none" strokeWidth="3.4" strokeLinecap="round">
            <path d="M1568 661C1558 640 1558 631 1543 631" stroke="#e8b12f" />
            <path d="M1608 661C1618 640 1616 631 1631 631" stroke="#3fa66a" />
            <path d="M1568 694C1556 718 1558 724 1543 724" stroke="#4a94cf" />
            <path d="M1606 694C1618 718 1618 724 1632 724" stroke="#9566c8" />
          </g>
          <g fill="none" strokeWidth="1.2">
            <path d="M1475 631c-12 0-6-31-20-31m20 31c-12 0-8-9-20-9m20 9c-12 0-8 13-20 13m20-13c-12 0-6 34-20 34" stroke="#e8b12f" />
            <path d="M1689 631c12 0 6-22 18-22m-18 22h18m-18 0c12 0 6 22 18 22" stroke="#3fa66a" />
            <path d="M1480 724c-12 0-6-22-18-22m18 22h-18m18 0c-12 0-6 21-18 21" stroke="#4a94cf" />
            <path d="M1676 724c12 0 8-12 20-12m-20 12c12 0 8 10 20 10" stroke="#9566c8" />
          </g>
          <Node x={1395} y={600} w={62} label="Sunlight &amp; H₂O" fill="#fff6dc" stroke="#f1d587" />
          <Node x={1409} y={622} w={48} label="Chlorophyll" fill="#fff6dc" stroke="#f1d587" />
          <Node x={1386} y={644} w={69} label="Produces oxygen" fill="#fff6dc" stroke="#f1d587" />
          <Node x={1414} y={665} w={43} label="Thylakoid" fill="#fff6dc" stroke="#f1d587" />
          <Node x={1475} y={631} w={68} label="Light reactions" fill="#fde08a" stroke="#d99e1c" bold />
          <Node x={1631} y={631} w={58} label="Calvin cycle" fill="#c4ecd2" stroke="#3fa66a" bold />
          <Node x={1707} y={609} w={53} label="CO₂ fixation" fill="#e4f6ea" stroke="#a5d9b8" />
          <Node x={1707} y={631} w={36} label="Stroma" fill="#e4f6ea" stroke="#a5d9b8" />
          <Node x={1707} y={653} w={73} label="Produces glucose" fill="#e4f6ea" stroke="#a5d9b8" />
          <Node x={1480} y={724} w={63} label="Requirements" fill="#c2dff5" stroke="#4a94cf" bold />
          <Node x={1411} y={702} w={51} label="Water (H₂O)" fill="#e5f2fb" stroke="#aacfe9" />
          <Node x={1399} y={723} w={63} label="Carbon dioxide" fill="#e5f2fb" stroke="#aacfe9" />
          <Node x={1425} y={745} w={37} label="Sunlight" fill="#e5f2fb" stroke="#aacfe9" />
          <Node x={1632} y={724} w={44} label="Products" fill="#ddc9f2" stroke="#9566c8" bold />
          <Node x={1696} y={712} w={40} label="Glucose" fill="#efe5fa" stroke="#cbb2e8" />
          <Node x={1696} y={734} w={55} label="Oxygen (O₂)" fill="#efe5fa" stroke="#cbb2e8" />
          <rect className="art-pulse" x="1543" y="660" width="89" height="35" rx="6" fill="#fff" stroke={BLUE} strokeWidth="1.8" />
          <T x={1587.5} y={675} size={10.5} weight={700} anchor="middle">Photosynthesis</T>
          <T x={1587.5} y={687} size={8.6} anchor="middle" fill="#4b5563">(Grade 9 Science)</T>
          <rect x="1538" y="763" width="90" height="26" rx="6" fill="#fff" stroke="#d8dde8" />
          <path d="M1548 776h11M1568 763v26M1578 776h11m-5.500-5.500v11M1598 763v26M1607 772v-3h4m5 0h4v3m0 8v3h-4m-5 0h-4v-3" stroke="#1f2937" strokeWidth="1.6" fill="none" />
          <Btn x={1689} y={763} w={92} label="+ Expand All" size={11.5} />

          {/* practice quiz */}
          <Card x={1813} y={490} w={423} h={314} />
          <path d="M1831 507h9l5 5v17h-14ZM1839 507v6h6M1835 518h6m-6 5h6" fill="none" stroke={BLUE} strokeWidth="1.7" />
          <T x={1856} y={521} size={15.5} weight={700}>Practice Quiz</T>
          <T x={1829} y={553} size={13} weight={700}>Fill in the blanks.</T>
          <g fill="#1f2937">
            <T x={1832} y={579} size={12.6}>1. Plants make food by a process called ________.</T>
            <T x={1832} y={605} size={12.6}>2. The green pigment in leaves is ________.</T>
            <T x={1832} y={632} size={12.6}>3. Leaves let gases in through tiny ________.</T>
          </g>
          <T x={1829} y={670} size={13} weight={700}>Match each part with its job.</T>
          <T x={1832} y={696} size={12.6}>1. Chloroplast</T><T x={2017} y={696} size={12.6}>A. Carries water up</T>
          <T x={1832} y={722} size={12.6}>2. Stomata</T><T x={2017} y={722} size={12.6}>B. Where food is made</T>
          <T x={1832} y={748} size={12.6}>3. Xylem</T><T x={2017} y={748} size={12.6}>C. Let gases in and out</T>
          <g className="art-tap"><Btn x={2105} y={761} w={116} label="✓ Check answers" size={11} /></g>

          {/* audio recaps */}
          <Card x={1371} y={821} w={425} h={170} />
          <g transform="translate(1389 845)"><AudioBars x={0} y={0} /></g>
          <T x={1415} y={850} size={15.5} weight={700}>Audio Recaps</T>
          <rect x="1387" y="869" width="393" height="42" rx="8" fill="#fff" stroke="#e3e7ef" />
          <T x={1615} y={895} size={12.6} anchor="end">Light reactions, line by line</T>
          <rect x="1705" y="880" width="64" height="21" rx="5" fill="#e3ecfd" /><T x={1737} y={894} size={10.5} weight={700} fill="#1d4ed8" anchor="middle">Simple</T>
          <rect x="1387" y="920" width="393" height="42" rx="8" fill="#fff" stroke="#e3e7ef" />
          <T x={1615} y={946} size={12.6} anchor="end">Calvin cycle</T>
          <rect x="1705" y="931" width="64" height="21" rx="5" fill="#dcf7e6" /><T x={1737} y={945} size={10.5} weight={700} fill="#15803d" anchor="middle">Standard</T>

          {/* quick quiz */}
          <Card x={1813} y={821} w={423} h={170} />
          <g stroke={BLUE} strokeWidth="1.7" fill="none"><circle cx="1838" cy="843" r="5.5" /><path d="M1835.500 851h5M1838 831v3m-11 9h3m16 0h3m-19-8 2 2m14-2-2 2" /></g>
          <T x={1856} y={850} size={15.5} weight={700}>Quick Quiz</T>
          <rect x="1829" y="869" width="392" height="115" rx="10" fill="#101b33" />
          <T x={1845} y={901} size={14.5} weight={700} fill="#fff">Quiz: Photosynthesis</T>
          <rect x="2135" y="885" width="70" height="22" rx="5" fill="#40361c" /><T x={2170} y={900} size={10.5} weight={700} fill="#f8c84a" anchor="middle">3 of 8</T>
          {["A", "B", "C", "D"].map((letter, i) => (
            <g key={letter}>
              <rect className={i === 2 ? "art-opt" : undefined} x={1845 + i * 93} y={929} width={83} height={33} rx={7} fill="#1c2a47" stroke="#33436a" />
              <T x={1886 + i * 93} y={950} size={13} weight={600} fill="#fff" anchor="middle">{letter}</T>
            </g>
          ))}
        </g>
      </g>

      {/* floating cards */}
      <g className="art-in" style={rise(2)} filter="url(#w-shadow)">
        <g className="art-bob" style={rise(2)}>
        <rect x="1977" y="263" width="316" height="89" rx="12" fill="#fff" />
        <path d="M2003 280a8.500 8.500 0 1 1-5 15.400l-4 1.600 1.200-4.400a8.500 8.500 0 0 1 7.800-12.600Z" fill="none" stroke={BLUE} strokeWidth="1.8" />
        <path d="M1999 288h.1m3.900 0h.1m3.900 0h.1" stroke={BLUE} strokeWidth="2.4" strokeLinecap="round" />
        <T x={2022} y={294} size={15.5} weight={700}>AI Tutor Chatbot</T>
        <rect x="2022" y="307" width="254" height="29" rx="8" fill="#eaf3fd" stroke="#c4dbf3" />
        <T x={2149} y={326} size={13} anchor="middle">Ask me anything about Chapter 4</T>
        </g>
      </g>
      <g className="art-in" style={rise(3)} filter="url(#w-shadow)">
        <g className="art-bob" style={rise(3)}>
        <rect x="2118" y="462" width="208" height="50" rx="10" fill="#fff" />
        <path d="M2145 480q5-3 9 1 4-4 9-1v15q-5-2-9 1-4-3-9-1ZM2154 481v15" fill="none" stroke={BLUE} strokeWidth="1.8" />
        <T x={2174} y={493} size={14.5} weight={700}>Vocabulary Builder</T>
        </g>
      </g>
      <g className="art-in" style={rise(4)} filter="url(#w-shadow)">
        <g className="art-bob" style={rise(4)}>
        <rect x="2149" y="530" width="177" height="51" rx="10" fill="#fff" />
        <path d="M2169 547h13v18h-13ZM2172 547v-3h7v3M2172 555h7m-7 5h5" fill="none" stroke={BLUE} strokeWidth="1.8" />
        <T x={2193} y={561} size={14.5} weight={700}>Teacher Review</T>
        </g>
      </g>

      <g className="art-in" style={rise(5)} filter="url(#w-shadow)">
        <g className="art-bob" style={rise(5)}>
        <rect x="1289" y="853" width="326" height="196" rx="14" fill="#fff" />
        <AudioBars x={1307} y={878} />
        <T x={1333} y={883} size={15} weight={700}>Audio Study Guide</T>
        <circle cx="1323" cy="928" r="19" fill="#1d55c9" /><path d="M1318 918v20l16-10Z" fill="#fff" />
        <g strokeWidth="3" strokeLinecap="round">
          {WAVE.map((h, i) => <path key={i} className={i < 14 ? "art-eq" : undefined} style={rise(i)} d={`M${1355 + i * 7} ${928 - h / 2}v${h}`} stroke={i < 14 ? "#1d55c9" : "#cbd2de"} />)}
        </g>
        <path d="M1305 973h293" stroke="#d9dee8" strokeWidth="5" strokeLinecap="round" />
        <path className="art-fill" d="M1305 973h84" stroke="#1d55c9" strokeWidth="5" strokeLinecap="round" />
        <circle className="art-knob" cx="1389" cy="973" r="7.5" fill="#1d55c9" />
        <T x={1305} y={996} size={12} fill="#374151">01:24</T><T x={1598} y={996} size={12} fill="#374151" anchor="end">08:45</T>
        <path d="M1391 1015l-7 9h6l-2 8 8-10h-6l1-7Z" fill="none" stroke="#374151" strokeWidth="1.5" strokeLinejoin="round" />
        <T x={1403} y={1028} size={12.5} fill="#374151">AI Narrated Recap</T>
        </g>
      </g>

      <g className="art-in" style={rise(6)} filter="url(#w-shadow)">
        <g className="art-bob" style={rise(6)}>
        <rect x="1923" y="946" width="373" height="49" rx="12" fill="url(#w-made)" stroke="url(#w-ring)" strokeWidth="3.5" />
        <path d="M1949 959l2.800 7.200 7.200 2.800-7.200 2.800-2.800 7.200-2.800-7.200-7.200-2.800 7.200-2.800Zm10-1 1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1Z" fill="none" stroke={BLUE} strokeWidth="1.6" strokeLinejoin="round" />
        <T x={1970} y={976} size={15} weight={700}>8 study tools from one chapter ✨</T>
        </g>
      </g>
    </svg>
  );
}
