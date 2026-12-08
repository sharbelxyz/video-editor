import React from "react";
import {AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig} from "remotion";
import {C, FONT_BODY, FONT_HEAD} from "./theme";

/**
 * A position marker for a long enumeration - "reason 3 of 7" - that stays on
 * screen for the whole item.
 *
 * It is on screen for minutes at a time, so it is built to be IGNORABLE: small,
 * top-left, low contrast, no motion once it has arrived. The only thing that
 * moves is the change between items, which is the one moment it has to be
 * noticed. A graphic that lives this long has to earn its place by being quiet.
 */
export type CountBadgeProps = {
  index: number;
  total: number;
  label: string;
  /** what the enumeration is: "reason", "mistake" */
  noun?: string;
};

export const CountBadge: React.FC<CountBadgeProps> = ({index, total, label, noun = "reason"}) => {
  const frame = useCurrentFrame();
  const {fps, durationInFrames} = useVideoConfig();

  const inP = spring({frame, fps, config: {damping: 18, mass: 0.7, stiffness: 140}});
  const out = 1 - interpolate(frame, [durationInFrames - 12, durationInFrames - 3], [0, 1],
    {extrapolateLeft: "clamp", extrapolateRight: "clamp"});
  const R = 54;

  return (
    <AbsoluteFill style={{opacity: Math.min(inP, out) * 0.92}}>
      <div style={{
        position: "absolute", left: 150, top: 150,
        display: "flex", alignItems: "center", gap: 26,
        transform: `translateX(${((1 - inP) * -26).toFixed(1)}px)`,
      }}>
        <svg width={R * 2 + 8} height={R * 2 + 8}>
          {/* the ring fills to show progress through the list */}
          <circle cx={R + 4} cy={R + 4} r={R} fill="rgba(6,5,5,.72)"
                  stroke="rgba(250,250,250,.20)" strokeWidth={3} />
          <circle
            cx={R + 4} cy={R + 4} r={R}
            fill="none" stroke={C.accent} strokeWidth={5} strokeLinecap="butt"
            strokeDasharray={2 * Math.PI * R}
            strokeDashoffset={2 * Math.PI * R * (1 - (index / total) * inP)}
            transform={`rotate(-90 ${R + 4} ${R + 4})`}
          />
          <text
            x={R + 4} y={R + 4} textAnchor="middle" dominantBaseline="central"
            style={{fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 50, fill: C.paper}}
          >{index}</text>
        </svg>
        <div>
          <div style={{
            fontFamily: FONT_BODY, fontSize: 21, fontWeight: 700,
            letterSpacing: ".34em", textTransform: "uppercase",
            color: C.accentLit, marginBottom: 8,
          }}>{noun} {index} / {total}</div>
          <div style={{
            fontFamily: FONT_HEAD, fontWeight: 900, fontSize: 46,
            letterSpacing: "-.008em", color: C.paper,
            textShadow: "0 4px 26px rgba(0,0,0,.9)",
            maxWidth: 900,
          }}>{label}</div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
