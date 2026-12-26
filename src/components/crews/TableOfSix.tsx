/**
 * The table of six: an overhead drawing of a round table with six seats, in Freezme's
 * hairline style. Seat 0 (nearest the viewer) is "you", the one solid terracotta figure; the
 * others are ink outlines and fill clockwise around the table. Used in the home hero, as the /join progress indicator
 * and on the done screen. Pure SVG, no hooks, so it renders on the server too.
 */

const TABLE_R = 74;
const SEAT_R = 98;
const INK = "#141312";
const MUTED = "#5a544c";
const HAIRLINE = "#cfc5b5";
const TERRACOTTA = "#d94e28";
const PAPER = "#fffdf9";
const CANVAS = "#faf7f2";

/** Seat i sits at this angle (SVG degrees: 90 is straight down, towards the viewer). */
const seatAngle = (i: number) => 90 + i * 60;

interface TableOfSixProps {
  /** How many seats are taken, counting "you" first (0–6). */
  filled: number;
  /** Highlight seat 0 as "you" in terracotta. */
  you?: boolean;
  /** Short notes beside each seat (index 0 is "you"). Widens the drawing to fit them. */
  labels?: readonly string[];
  /** Print "you" under seat 0 (for the plain drawing). */
  youLabel?: boolean;
  /** Seats arrive one by one when the drawing first appears. */
  stagger?: { startMs: number; stepMs: number };
  /** Gentle idle motion: people lean in and out, a soft ring around "you". */
  idle?: boolean;
  className?: string;
  /** Accessible description. Omit to hide the drawing from screen readers. */
  title?: string;
  /** Fewer details for small sizes (the /join progress indicator). */
  compact?: boolean;
}

/**
 * One person at the table: a head and a dome of shoulders (a segment of a circle), drawn at
 * the seat's centre facing the table (+y), then scaled and turned into place. The same shape
 * is used for every seat. "You" is the only solid figure; everyone else is an ink outline.
 */
const SHOULDERS = "M -19 -11 A 23.75 23.75 0 0 0 19 -11 Z";
const HEAD = { cy: 9.5, r: 8.5 };
const CHAIR = "M -21 -17 Q 0 -27 21 -17";

/** Hairline strokes are set in screen pixels, so they stay hairlines at every size. */
const HAIR = { vectorEffect: "non-scaling-stroke" } as const;

/** Table size and seat placement. The small drawing gives the people more room than the table. */
const GEOMETRY = {
  full: { tableR: 74, seatR: 98, scale: 1 },
  compact: { tableR: 60, seatR: 92, scale: 1.38 },
} as const;

function Seat({
  index,
  occupied,
  isYou,
  delayMs,
  idle,
  compact,
}: {
  index: number;
  occupied: boolean;
  isYou: boolean;
  delayMs?: number;
  idle: boolean;
  compact: boolean;
}) {
  const { tableR, seatR, scale } = compact ? GEOMETRY.compact : GEOMETRY.full;
  // Seats are drawn at the top of the table, then turned into place.
  const rotation = seatAngle(index) + 90;
  const arrive = delayMs !== undefined ? { animationDelay: `${delayMs}ms` } : undefined;
  const outline = compact ? 1.25 : 1.4;

  return (
    <g transform={`rotate(${rotation})`}>
      {/* Place setting */}
      {!compact && (
        <>
          <circle cx={0} cy={-tableR + 16} r={10} fill="#ffffff" stroke={HAIRLINE} strokeWidth={1} {...HAIR} />
          <circle cx={0} cy={-tableR + 16} r={6.2} fill="none" stroke={HAIRLINE} strokeWidth={0.8} {...HAIR} />
        </>
      )}

      <g transform={`translate(0 ${-seatR}) scale(${scale})`}>
        {/* Chair back: a hairline once someone sits down, dotted while the seat is free */}
        {occupied ? (
          <path d={CHAIR} fill="none" stroke={MUTED} strokeWidth={compact ? 1.25 : 1.1} strokeLinecap="round" {...HAIR} />
        ) : (
          <>
            <path
              d={CHAIR}
              fill="none"
              stroke={MUTED}
              strokeWidth={compact ? 2.8 : 1.6}
              strokeLinecap="round"
              strokeDasharray={compact ? "0.1 6" : "0.1 4.6"}
            />
            <rect
              x={-15}
              y={-11}
              width={30}
              height={24}
              rx={6}
              fill={CANVAS}
              stroke={MUTED}
              strokeWidth={compact ? 1.9 : 1}
              strokeDasharray={compact ? "3.6 3.2" : "3 3"}
            />
          </>
        )}

        {isYou && idle && (
          <circle className="crew-pulse" cx={0} cy={2} r={27} fill="none" stroke={TERRACOTTA} strokeWidth={1.1} {...HAIR} />
        )}

        {occupied && (
          <g className="crew-seat-in" style={arrive}>
            <g
              className={idle ? "crew-bob" : undefined}
              style={idle ? { animationDelay: `${(index * 530) % 1700}ms` } : undefined}
            >
              {isYou ? (
                <>
                  <path d={SHOULDERS} fill={TERRACOTTA} />
                  <circle cx={0} cy={HEAD.cy} r={HEAD.r} fill={TERRACOTTA} />
                </>
              ) : (
                <>
                  <path
                    d={SHOULDERS}
                    fill={CANVAS}
                    stroke={INK}
                    strokeWidth={outline}
                    strokeLinejoin="round"
                    {...HAIR}
                  />
                  <circle cx={0} cy={HEAD.cy} r={HEAD.r} fill={CANVAS} stroke={INK} strokeWidth={outline} {...HAIR} />
                </>
              )}
            </g>
          </g>
        )}
      </g>
    </g>
  );
}

function SeatLabel({ index, text }: { index: number; text: string }) {
  const rad = (seatAngle(index) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const r1 = 128;
  const r2 = 140;
  const x1 = r1 * cos;
  const y1 = r1 * sin;
  const x2 = r2 * cos;
  const y2 = r2 * sin;
  const isYou = index === 0;
  const color = isYou ? "#c4441f" : MUTED;
  const vertical = Math.abs(cos) < 0.01;

  if (vertical) {
    const down = sin > 0;
    return (
      <g>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={HAIRLINE} strokeWidth={1} {...HAIR} />
        <text
          x={x2}
          y={down ? y2 + 16 : y2 - 8}
          textAnchor="middle"
          className="font-mono-data"
          fontSize={14}
          fill={color}
          fontWeight={isYou ? 600 : 400}
        >
          {text}
        </text>
      </g>
    );
  }

  const right = cos > 0;
  const x3 = x2 + (right ? 14 : -14);
  return (
    <g>
      <polyline points={`${x1},${y1} ${x2},${y2} ${x3},${y2}`} fill="none" stroke={HAIRLINE} strokeWidth={1} {...HAIR} />
      <text
        x={x3 + (right ? 5 : -5)}
        y={y2}
        dominantBaseline="middle"
        textAnchor={right ? "start" : "end"}
        className="font-mono-data"
        fontSize={14}
        fill={color}
        fontWeight={isYou ? 600 : 400}
      >
        {text}
      </text>
    </g>
  );
}

export function TableOfSix({
  filled,
  you = true,
  labels,
  youLabel = false,
  stagger,
  idle = false,
  className,
  title,
  compact = false,
}: TableOfSixProps) {
  const count = Math.max(0, Math.min(6, Math.round(filled)));
  const viewBox = labels
    ? "-252 -168 504 336"
    : youLabel
      ? "-130 -130 260 290"
      : "-130 -130 260 260";

  return (
    <svg
      viewBox={viewBox}
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {/* Table top */}
      <circle
        cx={0}
        cy={0}
        r={compact ? GEOMETRY.compact.tableR : TABLE_R}
        fill={PAPER}
        stroke={INK}
        strokeWidth={1.4}
        {...HAIR}
      />
      {!compact && (
        <>
          <circle cx={0} cy={0} r={TABLE_R - 5} fill="none" stroke="#e5ddd0" strokeWidth={1} {...HAIR} />
          {/* Something to share in the middle */}
          <circle cx={0} cy={0} r={14} fill="#f3ece1" stroke={HAIRLINE} strokeWidth={1} {...HAIR} />
          <circle cx={-4.5} cy={-2.5} r={2.3} fill="#c98a2c" />
          <circle cx={4.2} cy={-3.4} r={2.3} fill="#c98a2c" />
          <circle cx={0.2} cy={4.6} r={2.3} fill="#c98a2c" />
        </>
      )}

      {Array.from({ length: 6 }, (_, i) => (
        <Seat
          key={i}
          index={i}
          occupied={i < count}
          isYou={you && i === 0}
          idle={idle}
          compact={compact}
          delayMs={stagger ? stagger.startMs + i * stagger.stepMs : undefined}
        />
      ))}

      {labels?.map((text, i) => (text ? <SeatLabel key={i} index={i} text={text} /> : null))}

      {!labels && youLabel && you && (
        <text
          x={0}
          y={SEAT_R + 46}
          textAnchor="middle"
          className="font-mono-data"
          fontSize={13}
          fontWeight={600}
          fill="#c4441f"
        >
          you
        </text>
      )}
    </svg>
  );
}
