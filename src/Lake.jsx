import React from "react";

// Fixed points keep the scenery still while the clock ticks.
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const noise = (i) => Math.abs(Math.sin(i * 374.17) * 971.44) % 1;
const ridge = (height, seed) =>
  "M0 360 " +
  range(241, (i) => {
    const x = i * 4,
      edge = Math.abs(x / 480 - 1);
    const y =
      342 -
      edge ** 1.45 * height +
      edge *
        (17 * Math.sin(x / 46 + seed) +
          6 * Math.cos(x / 14) +
          4 * noise(i + seed));
    return "L" + x + " " + Math.round(y);
  }).join("") +
  "V360Z";

export const Lake = React.memo(function Lake() {
  return (
    <svg
      aria-hidden="true"
      className="lake"
      viewBox="0 0 960 480"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="var(--sky)" />
          <stop offset="1" stopColor="var(--mist)" />
        </linearGradient>
        <linearGradient id="water" x2="0" y2="1">
          <stop stopColor="var(--water)" />
          <stop offset="1" stopColor="var(--shore)" />
        </linearGradient>
        <radialGradient id="glow">
          <stop stopColor="var(--orb)" stopOpacity=".45" />
          <stop offset="1" stopColor="var(--orb)" stopOpacity="0" />
        </radialGradient>
        <path
          id="fir"
          d="M0 0 -4 13 -2 12 -7 22 -4 21 -10 32 -6 31 -12 43 -1 42 -1 46 1 46 1 42 12 43 6 31 10 32 4 21 7 22 2 12 4 13Z"
        />
      </defs>
      <rect width="960" height="360" fill="url(#sky)" />
      <g className="stars" fill="white">
        {range(100, (i) => (
          <circle
            key={i}
            cx={960 * noise(i)}
            cy={260 * noise(i + 125)}
            r={noise(i + 11) * 1.5}
            opacity={noise(i + 7) * 0.85}
          />
        ))}
      </g>
      <circle cx="778" cy="158" r="156" fill="url(#glow)" />

      <g
        fill="none"
        stroke="var(--ridge)"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <path d="M104 158q8 0 11 6 3-7 11-9m7-14q6 1 9 5 1-5 9-7m-2 37q6 1 8 4 2-4 7-6" />
      </g>
      {[197, 153, 100, 66].map((h, i) => (
        <path
          key={h}
          d={ridge(h, i * 2.2)}
          fill="var(--ridge)"
          opacity={0.16 + i * 0.14}
        />
      ))}
      <rect y="359" width="960" height="121" fill="url(#water)" />
      {range(105, (i) => (
        <rect
          key={i}
          x={noise(i) * 960}
          y={362 + noise(i + 101) * 114}
          width={3 + noise(i + 82) * 72}
          height="1.4"
          rx="1"
          fill="var(--mist)"
          opacity={0.25 * noise(i + 27)}
        />
      ))}
      <g className="lake-glints">
        {range(25, (i) => (
          <rect
            key={i}
            x={740 + noise(i + 35) * 42}
            y={360 + i * 3}
            width={noise(i + 93) * 58}
            height="2"
            rx="1"
            fill="var(--orb)"
            opacity={0.34 - i * 0.012}
          />
        ))}
      </g>
      {[0, 1].map((side) => (
        <g
          key={side}
          transform={side ? "translate(960 16) scale(-1 1.04)" : ""}
          fill="var(--shore)"
        >
          <path d="M0 308Q70 312 155 353T291 389L0 397Z" />
          {range(95, (i) => {
            const scale = (1 - i / 108) * (0.22 + noise(i + side * 11) * 1.5);
            return (
              <use
                key={i}
                href="#fir"
                transform={
                  "translate(" +
                  i * 2.8 +
                  " " +
                  (312 + i * 0.82 - scale * 43) +
                  ") scale(" +
                  scale +
                  ")"
                }
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
});
