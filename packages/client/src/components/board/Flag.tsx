/**
 * Self-contained round SVG flags (no fonts, no network) — Windows browsers
 * can't render flag emojis and external CDNs may be blocked.
 */
const FLAG_SVGS: Record<string, React.ReactNode> = {
  brazil: (
    <>
      <rect width="24" height="24" fill="#009c3b" />
      <path d="M12 4 L21 12 L12 20 L3 12 Z" fill="#ffdf00" />
      <circle cx="12" cy="12" r="4.2" fill="#002776" />
    </>
  ),
  israel: (
    <>
      <rect width="24" height="24" fill="#ffffff" />
      <rect y="4" width="24" height="3" fill="#0038b8" />
      <rect y="17" width="24" height="3" fill="#0038b8" />
      <path d="M12 8.2 L15.3 13.9 H8.7 Z" fill="none" stroke="#0038b8" strokeWidth="1.1" />
      <path d="M12 15.8 L8.7 10.1 H15.3 Z" fill="none" stroke="#0038b8" strokeWidth="1.1" />
    </>
  ),
  india: (
    <>
      <rect width="24" height="8" fill="#ff9933" />
      <rect y="8" width="24" height="8" fill="#ffffff" />
      <rect y="16" width="24" height="8" fill="#138808" />
      <circle cx="12" cy="12" r="3" fill="none" stroke="#000080" strokeWidth="1" />
      <circle cx="12" cy="12" r="0.8" fill="#000080" />
    </>
  ),
  italy: (
    <>
      <rect width="8" height="24" fill="#009246" />
      <rect x="8" width="8" height="24" fill="#ffffff" />
      <rect x="16" width="8" height="24" fill="#ce2b37" />
    </>
  ),
  germany: (
    <>
      <rect width="24" height="8" fill="#000000" />
      <rect y="8" width="24" height="8" fill="#dd0000" />
      <rect y="16" width="24" height="8" fill="#ffce00" />
    </>
  ),
  china: (
    <>
      <rect width="24" height="24" fill="#de2910" />
      <path d="M7 5 L8.4 9.3 L4.7 6.6 H9.3 L5.6 9.3 Z" fill="#ffde00" />
      <circle cx="12" cy="5" r="0.9" fill="#ffde00" />
      <circle cx="14" cy="7.5" r="0.9" fill="#ffde00" />
      <circle cx="14" cy="10.5" r="0.9" fill="#ffde00" />
      <circle cx="12" cy="13" r="0.9" fill="#ffde00" />
    </>
  ),
  france: (
    <>
      <rect width="8" height="24" fill="#0055a4" />
      <rect x="8" width="8" height="24" fill="#ffffff" />
      <rect x="16" width="8" height="24" fill="#ef4135" />
    </>
  ),
  japan: (
    <>
      <rect width="24" height="24" fill="#ffffff" />
      <circle cx="12" cy="12" r="6" fill="#bc002d" />
    </>
  ),
  uk: (
    <>
      <rect width="24" height="24" fill="#012169" />
      <path d="M0 0 L24 24 M24 0 L0 24" stroke="#ffffff" strokeWidth="4.5" />
      <path d="M0 0 L24 24 M24 0 L0 24" stroke="#c8102e" strokeWidth="2" />
      <path d="M12 0 V24 M0 12 H24" stroke="#ffffff" strokeWidth="7" />
      <path d="M12 0 V24 M0 12 H24" stroke="#c8102e" strokeWidth="4" />
    </>
  ),
  usa: (
    <>
      <rect width="24" height="24" fill="#ffffff" />
      {[0, 2, 4, 6, 8, 10].map((i) => (
        <rect key={i} y={i * 2} width="24" height="1.85" fill="#b22234" />
      ))}
      <rect width="12" height="10" fill="#3c3b6e" />
      {[2, 5, 8].flatMap((x) => [2, 5, 8].map((y) => (
        <circle key={`${x}-${y}`} cx={x + 1} cy={y} r="0.75" fill="#ffffff" />
      )))}
    </>
  ),
};

interface Props {
  groupId: string;
  size?: number | string;
  round?: boolean;
  className?: string;
}

export default function Flag({ groupId, size = 24, round = true, className }: Props) {
  const content = FLAG_SVGS[groupId];
  if (!content) return null;
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      style={{ borderRadius: round ? "50%" : 3, boxShadow: "0 1px 3px rgba(0,0,0,.55)", flexShrink: 0 }}
      preserveAspectRatio="xMidYMid slice"
      aria-label={groupId}
    >
      {round && (
        <defs>
          <clipPath id={`flag-clip-${groupId}`}>
            <circle cx="12" cy="12" r="12" />
          </clipPath>
        </defs>
      )}
      <g clipPath={round ? `url(#flag-clip-${groupId})` : undefined}>{content}</g>
    </svg>
  );
}
