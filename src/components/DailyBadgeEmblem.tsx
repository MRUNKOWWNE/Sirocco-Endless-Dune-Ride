import React from 'react';
import type { BadgeId } from '../game/types';

interface DailyBadgeEmblemProps {
  badgeId: BadgeId;
  size?: number;
  earned?: boolean;
}

export const DailyBadgeEmblem: React.FC<DailyBadgeEmblemProps> = ({
  badgeId,
  size = 44,
  earned = true,
}) => {
  const opacity = earned ? 1 : 0.45;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
      style={{ opacity }}
    >
      {/* Outer desert medallion rim */}
      <circle
        cx="24"
        cy="24"
        r="21.5"
        fill="#1e1815"
        stroke={earned ? '#f2c16b' : '#8f7d6a'}
        strokeWidth="1.6"
      />
      <circle
        cx="24"
        cy="24"
        r="17.5"
        stroke={earned ? '#f2c16b' : '#8f7d6a'}
        strokeOpacity="0.32"
        strokeWidth="1"
        strokeDasharray="2 2.5"
      />

      {badgeId === 'dune-strider' && (
        <>
          <circle cx="29" cy="17" r="4" fill="#f5be5b" />
          <path d="M10 31L20 19L27 27L32 22L38 31H10Z" fill="#f4e6d2" />
          <path d="M20 19L23.5 27H27L20 19Z" fill="#b88868" />
        </>
      )}

      {badgeId === 'sirocco-rider' && (
        <>
          <path
            d="M12 20C17 15 26 15 31 19C34 21.5 32 25 28 25H14"
            stroke="#e8744f"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
          <path
            d="M15 28H32C35 28 36 31 33 32.5"
            stroke="#f4e6d2"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path d="M24 11L27 14L24 17L21 14L24 11Z" fill="#f5be5b" />
        </>
      )}

      {badgeId === 'sun-keeper' && (
        <>
          <circle cx="24" cy="24" r="10.5" stroke="#f5be4f" strokeWidth="1.4" strokeOpacity="0.65" />
          <path
            d="M24 12L31 24L24 36L17 24L24 12Z"
            fill="#ff9838"
            stroke="#3d220d"
            strokeWidth="1.4"
          />
          <path d="M24 15L28 24L24 33V15Z" fill="#ffe08a" />
        </>
      )}

      {badgeId === 'horizon-weaver' && (
        <>
          <path
            d="M13 33V21C13 15 18 12 24 12C30 12 35 15 35 21V33"
            stroke="#d9b38c"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path d="M11 33H37" stroke="#5bc2d4" strokeWidth="2" strokeLinecap="round" />
          <circle cx="24" cy="22" r="3" fill="#f6c778" />
        </>
      )}

      {badgeId === 'starlight-nomad' && (
        <>
          <path
            d="M27.5 14C22.2 14.8 18.5 19.6 19.3 25C20 29.8 24 33.4 28.8 33.8C24.5 35.4 19.4 33.8 16.8 29.7C13.9 25.1 15.2 19 19.8 16.1C22.2 14.5 25 13.8 27.5 14Z"
            fill="#e4ddf7"
          />
          <path d="M31 17L32.4 20.4L35.8 21.8L32.4 23.2L31 26.6L29.6 23.2L26.2 21.8L29.6 20.4L31 17Z" fill="#f5be5b" />
        </>
      )}

      {badgeId === 'ridge-sovereign' && (
        <>
          <path d="M15 33L18 18L24 12L30 18L33 33H15Z" fill="#d9b38c" />
          <path d="M24 12L30 18L33 33H24V12Z" fill="#9c735a" />
          <path d="M24 16L26.5 20L24 24L21.5 20L24 16Z" fill="#e85d38" />
        </>
      )}
    </svg>
  );
};
