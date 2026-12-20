/**
 * A little San Francisco cable car, side on, facing +x with its wheels on y = 0, in green and
 * yellow. It stays level, centred on the origin, for an svg whose viewBox
 * is "-14 -9 28 18" or larger.
 */
export function CableCar() {
  return (
    <g transform="scale(0.85) translate(0 8.5)">
      {/* A larger, invisible shape to grab. */}
      <rect x="-17" y="-20" width="34" height="24" fill="transparent" />
      <g
        className="schedule-timeline__car-body"
        strokeWidth="0.6"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        {/* Grip reaching down into the cable slot. */}
        <path d="M0 -3.4V0.6" stroke="#4a3b30" />
        {/* Wheels and underframe. */}
        <circle cx="-8.5" cy="-1.5" r="1.5" fill="#4a3b30" stroke="none" />
        <circle cx="8.5" cy="-1.5" r="1.5" fill="#4a3b30" stroke="none" />
        <path d="M-13.6 -3.2H13.6" stroke="#4a3b30" strokeWidth="0.9" />
        {/* Green lower panel, slightly bowed ends. */}
        <path
          d="M-13.4 -3.4L-13.8 -7.6H13.8L13.4 -3.4Z"
          fill="#3f6a4c"
          stroke="#2b4433"
        />
        {/* Yellow enclosed cabin in the middle. */}
        <rect x="-8.2" y="-13.6" width="16.4" height="6" fill="#e9c75f" stroke="#7a6230" />
        {/* Its windows. */}
        <g fill="#f6efd9" stroke="#7a6230" strokeWidth="0.4">
          <rect x="-6.9" y="-12.6" width="3.6" height="3.4" rx="0.4" />
          <rect x="-1.8" y="-12.6" width="3.6" height="3.4" rx="0.4" />
          <rect x="3.3" y="-12.6" width="3.6" height="3.4" rx="0.4" />
        </g>
        {/* Open bench ends: just the roof posts. */}
        <path
          d="M-13.4 -7.6V-13.6M-10.8 -7.6V-13.6M10.8 -7.6V-13.6M13.4 -7.6V-13.6"
          stroke="#2b4433"
          strokeWidth="0.55"
        />
        {/* Roof, overhanging both ends, and the clerestory on top. */}
        <path
          d="M-15 -13.4Q-14.6 -15.4 -12.6 -15.6H12.6Q14.6 -15.4 15 -13.4Z"
          fill="#3f6a4c"
          stroke="#2b4433"
        />
        <rect x="-6.5" y="-17" width="13" height="1.4" rx="0.5" fill="#e9c75f" stroke="#7a6230" />
        {/* Headlamp. */}
        <circle cx="14" cy="-5.6" r="0.8" fill="#f6dc8e" stroke="#2b4433" strokeWidth="0.35" />
      </g>
    </g>
  );
}
