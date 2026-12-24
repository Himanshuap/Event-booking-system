// Label and icon (SVG path, 24x24) of each category. The colors are in styles.css: .cat-music etc.
export const CATEGORIES = {
  music: { label: 'Music', icon: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z' },
  comedy: { label: 'Comedy', icon: 'M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v4M8 22h8' },
  tech: { label: 'Tech talk', icon: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16' },
  sports: { label: 'Sports', icon: 'M7 3h10v7a5 5 0 0 1-10 0V3zM7 5H3v2a4 4 0 0 0 4 4M17 5h4v2a4 4 0 0 1-4 4M12 15v5M8 21h8' },
  theatre: { label: 'Theatre', icon: 'M4 4c5 2 11 2 16 0v8a8 8 0 0 1-16 0V4zM8 10h2M14 10h2M8.5 14.5c2 2 5 2 7 0' },
  other: { label: 'Event', icon: 'M4 6h16v13H4zM4 10h16M8 3v4M16 3v4' },
};

export function Icon({ path, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
