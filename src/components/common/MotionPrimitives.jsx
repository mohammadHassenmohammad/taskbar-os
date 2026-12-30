import { useRef, useState, useEffect } from 'react';
import { motion, useReducedMotion, useInView, useScroll } from 'framer-motion';

/**
 * SpotlightCard — React Bits inspired interactive surface.
 * Uses direct CSS custom properties (--mx, --my) on the DOM ref so moving the cursor
 * triggers ZERO React re-renders. Disabled automatically on touch / reduced-motion.
 */
export function SpotlightCard({
  children,
  className = 'card',
  style = {},
  spotlightColor = 'rgba(var(--accent-primary-rgb), 0.14)',
  onClick,
  ...rest
}) {
  const ref = useRef(null);
  const rectRef = useRef(null);
  const prefersReduced = useReducedMotion();

  const handleMouseEnter = () => {
    if (prefersReduced || !ref.current) return;
    if (typeof window !== 'undefined' && window.matchMedia && !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    rectRef.current = ref.current.getBoundingClientRect();
  };

  const handleMouseMove = (e) => {
    if (prefersReduced || !ref.current || !rectRef.current) return;
    const rect = rectRef.current;
    ref.current.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    ref.current.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  const handleMouseLeave = () => {
    rectRef.current = null;
  };

  return (
    <div
      ref={ref}
      className={`spotlight-card ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      style={{
        position: 'relative',
        overflow: 'hidden',
        '--spot-color': spotlightColor,
        ...style,
      }}
      {...rest}
    >
      <div className="spotlight-card-glow" aria-hidden="true" />
      <div style={{ position: 'relative', zIndex: 1, height: '100%' }}>
        {children}
      </div>
    </div>
  );
}

/**
 * TiltGlassPanel — Selective 3D glassmorphic surface with physical weight.
 * Zero React re-renders: mutates CSS custom properties (--rx, --ry, --sx, --sy)
 * inside requestAnimationFrame strictly on fine-pointer desktop devices.
 * Respects prefers-reduced-motion and eco-mode automatically.
 */
export function TiltGlassPanel({
  children,
  className = '',
  style = {},
  maxTilt = 4.5,
  perspective = 900,
  onClick,
  ...rest
}) {
  const ref = useRef(null);
  const rectRef = useRef(null);
  const rafRef = useRef(null);
  const targetRef = useRef({ rx: 0, ry: 0, sx: 50, sy: 0 });
  const prefersReduced = useReducedMotion();

  const canTilt = () => {
    if (prefersReduced) return false;
    if (typeof document !== 'undefined' && document.documentElement.classList.contains('eco-mode')) return false;
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    }
    return false;
  };

  const flush = () => {
    rafRef.current = null;
    const el = ref.current;
    if (!el) return;
    const { rx, ry, sx, sy } = targetRef.current;
    el.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    el.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    el.style.setProperty('--sx', `${sx.toFixed(1)}%`);
    el.style.setProperty('--sy', `${sy.toFixed(1)}%`);
  };

  const handleMouseEnter = () => {
    if (!canTilt() || !ref.current) return;
    rectRef.current = ref.current.getBoundingClientRect();
  };

  const handleMouseMove = (e) => {
    if (!rectRef.current || !ref.current) return;
    const rect = rectRef.current;
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    targetRef.current = {
      rx: (0.5 - py) * maxTilt * 2,
      ry: (px - 0.5) * maxTilt * 2,
      sx: px * 100,
      sy: py * 100,
    };
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(flush);
    }
  };

  const handleMouseLeave = () => {
    rectRef.current = null;
    if (!ref.current) return;
    targetRef.current = { rx: 0, ry: 0, sx: 50, sy: 0 };
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(flush);
    }
  };

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div
      className="ds-tilt-stage"
      style={{ perspective: `${perspective}px` }}
    >
      <div
        ref={ref}
        className={`ds-tilt-panel ${className}`.trim()}
        onMouseEnter={handleMouseEnter}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onClick={onClick}
        style={style}
        {...rest}
      >
        <div className="ds-tilt-sheen" aria-hidden="true" />
        <div className="ds-tilt-content">{children}</div>
      </div>
    </div>
  );
}

/**
 * CountUp — React Bits inspired numeric counter for KPIs.
 * Animates smoothly from 0 (or previous value) using requestAnimationFrame
 * with easeOutCubic pacing and tabular-nums stability.
 */
export function CountUp({
  value = 0,
  duration = 520,
  decimals = 0,
  prefix = '',
  suffix = '',
  formatter = null,
}) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 'some' });
  const prefersReduced = useReducedMotion();
  const numericValue = Number.isFinite(Number(value)) ? Number(value) : 0;
  const prevRef = useRef(prefersReduced ? numericValue : 0);

  const formatVal = (val) => {
    const rounded = decimals > 0 ? val.toFixed(decimals) : Math.round(val);
    const text = formatter ? formatter(Number(rounded)) : Number(rounded).toLocaleString();
    return `${prefix}${text}${suffix}`;
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (prefersReduced) {
      el.textContent = formatVal(numericValue);
      prevRef.current = numericValue;
      return;
    }
    if (!inView) return;

    const startVal = prevRef.current;
    const endVal = numericValue;
    if (startVal === endVal) {
      el.textContent = formatVal(endVal);
      return;
    }

    let rafId;
    const startTime = performance.now();

    const tick = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + (endVal - startVal) * eased;
      el.textContent = formatVal(current);

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        el.textContent = formatVal(endVal);
        prevRef.current = endVal;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [numericValue, duration, inView, prefersReduced, decimals, prefix, suffix, formatter]);

  return (
    <span ref={ref} style={{ fontVariantNumeric: 'tabular-nums' }}>
      {formatVal(prefersReduced ? numericValue : prevRef.current)}
    </span>
  );
}

/**
 * RevealText — React Bits inspired Blur-to-Sharp heading entrance.
 * Uses subtle transform + opacity + optional blur that respects reduced motion.
 */
export function RevealText({
  children,
  as = 'span',
  delay = 0,
  className = '',
  style = {},
}) {
  const prefersReduced = useReducedMotion();
  const MotionTag = motion[as] || motion.span;

  if (prefersReduced) {
    const Tag = as;
    return (
      <Tag className={className} style={style}>
        {children}
      </Tag>
    );
  }

  return (
    <MotionTag
      className={className}
      style={{ display: 'inline-block', ...style }}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </MotionTag>
  );
}

/**
 * PageTransition — Lightweight GPU-only page entrance wrapper.
 */
export function PageTransition({ children, pageKey }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <>{children}</>;
  }

  return (
    <motion.div
      key={pageKey}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
      style={{ minHeight: '100%' }}
    >
      {children}
    </motion.div>
  );
}

/**
 * ScrollProgressBar — Ultra-lightweight 60/120Hz compositor-only scroll indicator.
 * Direct MotionValue binding (zero trailing spring wake-up frames, zero React re-renders).
 */
export function ScrollProgressBar({ containerRef }) {
  const prefersReduced = useReducedMotion();
  const [scrollable, setScrollable] = useState(false);
  const { scrollYProgress } = useScroll({ container: containerRef });

  useEffect(() => {
    const el = containerRef?.current;
    if (!el) return;
    const check = () => {
      setScrollable(el.scrollHeight > el.clientHeight + 8);
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    window.addEventListener('resize', check, { passive: true });
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', check);
    };
  }, [containerRef]);

  if (prefersReduced || !scrollable) return null;

  return (
    <motion.div
      aria-hidden="true"
      className="ds-scroll-progress"
      style={{ scaleX: scrollYProgress }}
    />
  );
}

/**
 * PageLoader — Theme-matched Suspense fallback for lazy-loaded routes.
 */
export function PageLoader({ label = 'Loading module…' }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '50vh',
        gap: 14,
        color: 'var(--text-muted)',
      }}
      role="status"
      aria-live="polite"
    >
      <div className="spinner" style={{ width: 26, height: 26, borderWidth: 2.5 }} />
      <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.8, textTransform: 'uppercase' }}>
        {label}
      </span>
    </div>
  );
}

