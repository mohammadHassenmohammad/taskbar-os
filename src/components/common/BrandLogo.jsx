import { memo } from 'react';

/**
 * BrandLogo — TaskBar OS "Modular Datum Mark"
 *
 * Variants:
 *  - 'primary'    : Symbol + "TaskBar OS" wordmark
 *  - 'horizontal' : Framed app mark + vertical hairline + "TaskBar" + OS tag
 *  - 'compact'    : Tight symbol + "TB OS" mark for footers/mobile headers
 *  - 'symbol'     : Pure geometric T-datum symbol only (transparent)
 *  - 'app-icon'   : Framed Industrial Graphite tile with Tactical Olive beacon
 *
 * Tones:
 *  - 'auto'  : Uses live CSS theme variables (dark & light adaptive, zero flash)
 *  - 'dark'  : Fixed colors for dark surfaces (#F0EFE7 / #B7C96B / #818879)
 *  - 'light' : Fixed colors for light surfaces (#1C2018 / #687932 / #72796A)
 *  - 'mono'  : Single-color monochrome using currentColor
 */
const TONE_MAP = {
  auto: {
    ink: 'var(--text-primary)',
    accent: 'var(--accent-primary)',
    bar: 'var(--text-muted)',
    tileBg: 'var(--bg-sidebar)',
    tileBorder: 'var(--border-default)',
  },
  dark: {
    ink: '#F0EFE7',
    accent: '#B7C96B',
    bar: '#818879',
    tileBg: '#171A15',
    tileBorder: '#343B30',
  },
  light: {
    ink: '#1C2018',
    accent: '#687932',
    bar: '#72796A',
    tileBg: '#EAE8DE',
    tileBorder: '#D2CEBE',
  },
  mono: {
    ink: 'currentColor',
    accent: 'currentColor',
    bar: 'currentColor',
    tileBg: 'transparent',
    tileBorder: 'currentColor',
  },
};

function DatumMarkSvg({ size = 28, palette, framed = false }) {
  if (framed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        style={{ display: 'block', flexShrink: 0 }}
      >
        <rect width="32" height="32" rx="8" fill={palette.tileBg} />
        <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" stroke={palette.tileBorder} strokeWidth="1.5" />
        <rect x="5" y="7" width="15" height="5" rx="1.4" fill={palette.ink} />
        <rect x="22" y="7" width="5" height="5" rx="1.4" fill={palette.accent} />
        <rect x="10.5" y="14" width="5" height="11" rx="1.4" fill={palette.ink} />
        <rect x="17.5" y="20" width="9.5" height="5" rx="1.4" fill={palette.bar} opacity={palette.ink === 'currentColor' ? 0.5 : 1} />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{ display: 'block', flexShrink: 0 }}
    >
      <rect x="4" y="6" width="17" height="5.5" rx="1.5" fill={palette.ink} />
      <rect x="23" y="6" width="5" height="5.5" rx="1.5" fill={palette.accent} />
      <rect x="10" y="14" width="5.5" height="12" rx="1.5" fill={palette.ink} />
      <rect x="18" y="20.5" width="10" height="5.5" rx="1.5" fill={palette.bar} opacity={palette.ink === 'currentColor' ? 0.5 : 1} />
    </svg>
  );
}

export const BrandLogo = memo(function BrandLogo({
  variant = 'primary',
  tone = 'auto',
  size = 28,
  className = '',
  style = {},
}) {
  const palette = TONE_MAP[tone] || TONE_MAP.auto;

  if (variant === 'symbol') {
    return (
      <span
        className={`brand-logo brand-logo--symbol ${className}`.trim()}
        role="img"
        aria-label="TaskBar OS"
        style={{ display: 'inline-flex', alignItems: 'center', lineHeight: 1, ...style }}
      >
        <DatumMarkSvg size={size} palette={palette} />
      </span>
    );
  }

  if (variant === 'app-icon') {
    return (
      <span
        className={`brand-logo brand-logo--app-icon ${className}`.trim()}
        role="img"
        aria-label="TaskBar OS"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          lineHeight: 1,
          borderRadius: Math.round(size * 0.25),
          boxShadow: 'var(--shadow-elevated)',
          ...style,
        }}
      >
        <DatumMarkSvg size={size} palette={palette} framed />
      </span>
    );
  }

  if (variant === 'compact') {
    return (
      <span
        className={`brand-logo brand-logo--compact ${className}`.trim()}
        role="img"
        aria-label="TaskBar OS"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: Math.max(6, Math.round(size * 0.3)),
          lineHeight: 1,
          ...style,
        }}
      >
        <DatumMarkSvg size={size} palette={palette} />
        <span
          style={{
            fontFamily: 'var(--font-display)',
            fontSize: Math.max(11, Math.round(size * 0.72)),
            fontWeight: 700,
            letterSpacing: '-0.02em',
            color: palette.ink,
            whiteSpace: 'nowrap',
          }}
        >
          TB
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.78em',
              color: palette.accent,
              marginLeft: 3,
              letterSpacing: '0.06em',
            }}
          >
            OS
          </span>
        </span>
      </span>
    );
  }

  if (variant === 'horizontal') {
    return (
      <span
        className={`brand-logo brand-logo--horizontal ${className}`.trim()}
        role="img"
        aria-label="TaskBar OS"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 10,
          lineHeight: 1,
          ...style,
        }}
      >
        <DatumMarkSvg size={size} palette={palette} framed />
        <span
          style={{
            width: 1,
            height: Math.round(size * 0.62),
            background: 'var(--border-default)',
            flexShrink: 0,
          }}
          aria-hidden="true"
        />
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontFamily: 'var(--font-display)',
            fontSize: Math.max(14, Math.round(size * 0.6)),
            fontWeight: 700,
            letterSpacing: '-0.025em',
            color: palette.ink,
            whiteSpace: 'nowrap',
          }}
        >
          TaskBar
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.58em',
              fontWeight: 700,
              letterSpacing: '0.08em',
              color: palette.accent,
              padding: '2px 5px',
              borderRadius: 'var(--radius-xs)',
              background: 'var(--bg-elevated)',
              border: '1px solid var(--border-active)',
            }}
          >
            OS
          </span>
        </span>
      </span>
    );
  }

  // Default: 'primary' — symbol + wordmark
  return (
    <span
      className={`brand-logo brand-logo--primary ${className}`.trim()}
      role="img"
      aria-label="TaskBar OS"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: Math.max(8, Math.round(size * 0.34)),
        lineHeight: 1,
        ...style,
      }}
    >
      <DatumMarkSvg size={size} palette={palette} />
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'baseline',
          gap: 5,
          fontFamily: 'var(--font-display)',
          fontSize: Math.max(14, Math.round(size * 0.72)),
          fontWeight: 700,
          letterSpacing: '-0.03em',
          color: palette.ink,
          whiteSpace: 'nowrap',
        }}
      >
        TaskBar
        <span
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '0.62em',
            fontWeight: 700,
            letterSpacing: '0.08em',
            color: palette.accent,
          }}
        >
          OS
        </span>
      </span>
    </span>
  );
});

export default BrandLogo;

