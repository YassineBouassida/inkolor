// Card illustrations of the /sur-mesure chooser (docs/design/sur-mesure.png). Decoration only.

export function BoxDrawing() {
  return (
    <svg viewBox="0 0 160 120" className="h-28 w-auto" aria-hidden>
      {/* Open lid */}
      <path d="M38 46 62 22 118 38 94 62Z" fill="#c9a272" stroke="#7a5a32" strokeWidth="2" />
      {/* Top edge, left and right faces */}
      <path d="M38 46 94 62 94 108 38 92Z" fill="#b88a55" stroke="#7a5a32" strokeWidth="2" />
      <path d="M94 62 134 46 134 92 94 108Z" fill="#a07444" stroke="#7a5a32" strokeWidth="2" />
      <path d="M38 46 78 30 134 46 94 62Z" fill="#8a6035" stroke="#7a5a32" strokeWidth="2" />
      {/* Logo label */}
      <path d="M102 76 126 67 126 80 102 89Z" fill="#6c1878" />
    </svg>
  );
}

export function DisplayDrawing() {
  return (
    <svg viewBox="0 0 120 140" className="h-28 w-auto" aria-hidden>
      {/* Side panel */}
      <path d="M86 26 100 34 100 132 86 128Z" fill="#a07444" stroke="#7a5a32" strokeWidth="1.5" />
      {/* Front with its arched header */}
      <path d="M30 128V30a28 16 0 0 1 56 0v98Z" fill="#d4ae7e" stroke="#7a5a32" strokeWidth="1.5" />
      <path d="M30 34V30a28 16 0 0 1 56 0v4Z" fill="#6c1878" />
      {[52, 70, 88, 106].map((y) => (
        <rect key={y} x="36" y={y} width="44" height="3" rx="1" fill="#a07444" />
      ))}
      {/* Bottom band */}
      <rect x="30" y="116" width="56" height="12" fill="#e5007e" />
    </svg>
  );
}

export function ProjectDrawing() {
  return (
    <svg viewBox="0 0 140 120" className="h-28 w-auto" aria-hidden>
      {/* Ruler */}
      <rect
        x="22"
        y="70"
        width="100"
        height="22"
        rx="2"
        fill="none"
        stroke="#6c1878"
        strokeWidth="3"
      />
      {[34, 48, 62, 76, 90, 104].map((x) => (
        <line key={x} x1={x} y1="70" x2={x} y2="80" stroke="#6c1878" strokeWidth="3" />
      ))}
      {/* Pencil */}
      <path d="M44 66 98 14 112 28 58 80Z" fill="#ffd100" stroke="#6c1878" strokeWidth="3" />
      <path d="M44 66 58 80 38 86Z" fill="#f2d7b0" stroke="#6c1878" strokeWidth="3" />
      <path d="M98 14 104 8a7 7 0 0 1 10 0l4 4a7 7 0 0 1 0 10l-6 6Z" fill="#e5007e" />
    </svg>
  );
}
