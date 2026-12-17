import { phases, sceneLight } from "./sceneLight.js";
import React, { memo, useId } from "react";
import { Lake } from "./Lake.jsx";

const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const noise = (i) => Math.abs(Math.sin(i * 94.67) * 1973.65) % 1;
// Landscape occupies the right of the timer, leaving a quiet margin for text.
const Summit = memo(function Summit() {
  const id = useId().replaceAll(":", "");
  const fill = (name) => "url(#" + id + name + ")";
  return (
    <svg
      aria-hidden="true"
      className="lake summit"
      viewBox="0 0 960 320"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={id + "air"} x2="0" y2="1">
          <stop stopColor="var(--ff-air)" />
          <stop offset=".69" stopColor="var(--ff-haze)" />
          <stop offset="1" stopColor="var(--ff-water)" />
        </linearGradient>
        <linearGradient id={id + "peak"} x2=".1" y2="1">
          <stop stopColor="var(--ff-fuji)" />
          <stop offset="1" stopColor="var(--ff-cloud)" />
        </linearGradient>
        <linearGradient id={id + "shore"} x2="0" y2="1">
          <stop stopColor="var(--ff-cloud)" />
          <stop offset="1" stopColor="var(--ff-fuji)" />
        </linearGradient>
        <radialGradient id={id + "halo"}>
          <stop stopColor="var(--ff-sun)" stopOpacity=".75" />
          <stop offset="1" stopColor="var(--ff-sun)" stopOpacity="0" />
        </radialGradient>
        <path
          id={id + "pine"}
          d="M0 -32l-3 9 2-1-5 9 3-1-6 10 5-3-7 9 10-2v4h2v-4l10 2-8-10 5 2-6-9 4 2-5-10 3 1Z"
        />
      </defs>
      <rect width="960" height="320" fill={fill("air")} />
      <g className="stars" fill="white">
        {range(52, (i) => (
          <circle
            key={i}
            cx={380 + noise(i) * 580}
            cy={noise(93 + i) * 120}
            r={0.5 + noise(i + 47) * 0.8}
            opacity={noise(i + 141) * 0.85}
          />
        ))}
      </g>
      <ellipse cx="817" cy="120" rx="146" ry="135" fill={fill("halo")} />
      <g className="summit-cloud" fill="var(--ff-cloud)" opacity=".52">
        <path d="M340 94q48-4 84-3 39-19 79-6 44-4 92 9zm81 5h122l-53 3zM776 74q57-4 77-8 21-15 56-3 28 0 75 11z" />
        <path d="M585 59q35-6 40-5 28-9 76 5zm-84 78q38-10 58-4 28-3 68 4z" />
      </g>
      <path
        fill={fill("peak")}
        d="M215 233Q403 214 524 171L572 148 599 142 642 119 675 94 688 94 695 91 708 92 718 90 731 94 751 112 769 128 801 146 817 150Q884 191 983 207V246H215Z"
      />
      <path
        fill="var(--ff-fuji)"
        opacity=".51"
        d="M700 97l-19 36 8-6-36 48 17-10-54 53-138 9 134-58-93 25 120-45z"
      />
      <path
        fill="var(--ff-cloud)"
        opacity=".34"
        d="M709 97l10 26 29 35-9-24 53 45-13-20 72 34 26 3-102-55z"
      />
      <path
        fill="var(--ff-snow)"
        d="M594 145L642 119 675 94 688 94 695 91 708 92 718 90 731 94 751 112 769 128 801 146 766 134 776 144 742 122 751 138 724 115 731 131 719 123 708 111 703 132 696 121 667 157 686 121 660 137 671 119 628 151 649 129Z"
      />
      <path
        fill="var(--ff-fuji)"
        opacity=".4"
        d="M676 99l15 1 5-3 13 1 11-3 8 4-16 2-17 2z"
      />
      <g fill="var(--ff-cloud)" opacity=".66" className="summit-fog">
        <path d="M399 173q74-10 119-8 48-8 111 0l125 8zm260 9q145-14 201-6l100 6zm54 7h132l-66 3z" />
      </g>
      <path
        fill="var(--ff-fuji)"
        opacity=".46"
        d="M0 198l314-30 91 16 76 14 37-4 30 7 62 7 96-9 60 4 122-22 72-26v105H0z"
      />
      <path
        fill="var(--ff-hill)"
        opacity=".75"
        d="M0 123l110 36 61 4 104 30 49-7 53 17 56 2 115 29 237-14 57-21 30 1 88-34v99H0z"
      />
      <rect y="226" width="960" height="94" fill={fill("shore")} />
      <g fill="var(--ff-snow)" opacity=".42" className="summit-fog">
        {range(67, (i) => (
          <rect
            key={i}
            x={noise(i) * 960}
            y={228 + noise(i + 71) * 92}
            width={14 + noise(101 + i) * 94}
            height={0.3 + noise(i + 42) * 1.1}
          />
        ))}
      </g>
      <g fill="var(--ff-ink)">
        <path d="M960 194q-57 7-100 26l-85 16 101 2-55 6 139 1zM0 169l210 43 102 22 138 13-92 4 30 3H0Z" />
        {range(58, (i) => (
          <use
            key={i}
            href={"#" + id + "pine"}
            transform={
              "translate(" +
              (966 - i * 2.5) +
              " " +
              (197 + i * 0.72) +
              ") scale(" +
              (0.24 + noise(i) * 0.81) * (1 - i / 60) +
              ")"
            }
          />
        ))}
      </g>
      <g
        stroke="var(--ff-ink)"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
        opacity=".85"
      >
        <path d="M526 106q7-1 11 4 2-7 10-8m-40 21q6 0 9 4 2-5 8-7m29-29q5 0 8 3 1-5 7-7" />
      </g>
    </svg>
  );
});
export function Scenery({ scene }) {
  if (scene === "plain") return null;
  return scene === "lake" ? <Lake /> : <Summit />;
}
export function SceneryPicker({ settings, update }) {
  return (
    <section className="scene-picker" aria-label="專注場景">
      <div>
        <strong>專注場景</strong>
        <label>
          <input
            type="checkbox"
            checked={settings.softMotion !== false}
            onChange={(e) => update({ softMotion: e.target.checked })}
          />
          柔和動態
        </label>
      </div>
      <div>
        {[
          ["summit", "雪峰"],
          ["lake", "湖光"],
          ["plain", "素紙"],
        ].map(([id, title]) => (
          <button
            key={id}
            aria-pressed={(settings.scene || "summit") === id}
            onClick={() => update({ scene: id })}
          >
            <span className="scene-sample" data-scene={id}>
              {id === "lake" ? (
                <span className="mini-ridge" />
              ) : (
                <Scenery scene={id} />
              )}
            </span>
            {title}
          </button>
        ))}
      </div>
      <label className="scene-light">
        場景光線
        <select
          aria-label="場景光線"
          disabled={settings.scene === "plain"}
          value={
            settings.sceneLight === "auto"
              ? "auto"
              : sceneLight(settings.sceneLight)
          }
          onChange={(e) => update({ sceneLight: e.target.value })}
        >
          <option value="original">原色</option>
          <option value="auto">跟隨本機時間</option>
          {phases.slice(1).map(([key, name]) => (
            <option value={key} key={key}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {settings.sceneLight === "auto" && settings.scene !== "plain" && (
        <small>
          清晨 05 時 · 上午 08 時 · 午後 12 時 · 傍晚 17 時 · 夜間 19 時
        </small>
      )}
    </section>
  );
}

export function EmptyArt() {
  return (
    <svg
      viewBox="0 0 150 66"
      aria-hidden="true"
      className="empty-art"
      width="124"
      height="55"
    >
      <circle cx="109" cy="29" r="22" fill="var(--ff-sun)" opacity=".75" />
      <path
        d="M5 50Q20 36 30 39L65 47L95 33L123 44L147 50Z"
        fill="var(--ff-fuji)"
        opacity=".25"
      />
      <g
        stroke="var(--accent)"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.2"
      >
        <path
          d="M10 29Q4 5 26 15T45 23T26 22T56 29"
          fill="none"
          strokeDasharray="2 4"
        />
        <path d="M48 22L99 7L76 40L67 29Z" fill="var(--surface)" />
        <path d="M67 29L99 7L61 25L62 35Z" fill="var(--selected)" />
        <path d="M4 51h137m-108 5h33m-9 5h33m-2-5h21" opacity=".5" />
      </g>
    </svg>
  );
}
