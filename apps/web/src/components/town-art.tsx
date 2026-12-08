/* Original, invented scene. It does not depict any real building or layout. */
export function TownArt() {
  const house = (x: number, y: number, wall: string, w = 74) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
      <rect width={w} height="46" fill={wall} />
      <path d={`M-8 0L${w / 2} -30L${w + 8} 0Z`} fill="#a8432a" />
      <rect x={w / 2 - 8} y="18" width="16" height="28" fill="#182140" />
      <rect x="9" y="12" width="13" height="13" fill="#26347a" />
      <rect x={w - 22} y="12" width="13" height="13" fill="#26347a" />
    </g>
  );
  const tree = (x: number, y: number, r: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x - 3} y={y} width="6" height={r + 8} fill="#5b4030" />
      <circle cx={x} cy={y} r={r} fill="#2f6b4f" />
    </g>
  );
  const person = (x: number, y: number, shirt: string) => (
    <g key={`${x}-${y}`}>
      <circle cx={x} cy={y} r="7" fill="#563218" />
      <path d={`M${x - 9} ${y + 32}v-16a9 9 0 0 1 18 0v16z`} fill={shirt} />
    </g>
  );
  return (
    <figure>
      <svg viewBox="0 0 640 400" role="img" aria-label="Illustration of an imagined town square with hills, houses, trees and people" className="w-full rounded-panel">
        <rect width="640" height="400" fill="#dbe7f0" />
        <circle cx="530" cy="70" r="30" fill="#d99a2b" />
        <path d="M0 215Q90 90 200 190Q290 60 430 185Q540 110 640 175V400H0Z" fill="#8fae9b" />
        <path d="M0 245Q160 175 330 235T640 220V400H0Z" fill="#5d8a6f" />
        <path d="M0 270H640V400H0Z" fill="#c9825a" />
        <path d="M250 400L305 270H350L430 400Z" fill="#e3b896" />
        {[house(55, 250, "#f2e3c6"), house(165, 236, "#ffffff", 64), house(400, 238, "#f2e3c6", 96), house(535, 256, "#ffffff")]}
        {[tree(30, 245, 26), tree(265, 232, 20), tree(375, 225, 24), tree(615, 250, 30)]}
        {[person(200, 330, "#26347a"), person(232, 338, "#d99a2b"), person(455, 322, "#2f6b4f")]}
      </svg>
      <figcaption className="mt-2 text-sm text-muted">Concept artwork of an imagined square. Not a screenshot, and not a map of a real place.</figcaption>
    </figure>
  );
}
