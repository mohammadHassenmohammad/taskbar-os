import React, { useRef, useEffect, useState } from 'react';

/**
 * TaskBar OS — J.A.R.V.I.S. 3D Holographic Neural Sphere
 * 
 * Recreates the authentic Marvel / Stark Industries holographic interface:
 * - 3D Gyroscopic Orbital Rings rotating in perspective space
 * - Dense Particle Constellation & Latitude/Longitude wireframe arcs
 * - Segmented Outer Compass Gear Ring with micro telemetry notches
 * - Coronal White-Cyan Plasma Core reacting to Speech & Listening states
 * - Cinematic HUD Viewport framing with corner brackets and crosshairs
 */
export default function JarvisHologramSphere({
  voiceState = {},
  isThinking = false,
  onCoreClick,
  size = 320
}) {
  const canvasRef = useRef(null);
  const [isHovered, setIsHovered] = useState(false);
  const mouseRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId;
    let time = 0;

    // High-DPI crisp rendering
    const dpr = typeof window !== 'undefined' ? (window.devicePixelRatio || 2) : 2;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    // Pre-generate 3D particle sphere points
    const PARTICLE_COUNT = 140;
    const particles = [];
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      // Golden spiral distribution on sphere
      const y = 1 - (i / (PARTICLE_COUNT - 1)) * 2;
      const radiusAtY = Math.sqrt(1 - y * y);
      const theta = i * 2.399963; // golden angle in radians

      particles.push({
        x: Math.cos(theta) * radiusAtY,
        y: y,
        z: Math.sin(theta) * radiusAtY,
        baseRadius: 85 + (Math.random() * 20 - 10),
        size: Math.random() * 2 + 1,
        speed: 0.8 + Math.random() * 0.4
      });
    }

    const render = () => {
      time += 0.016;
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const baseR = size * 0.32;

      // Smooth mouse parallax interpolation
      mouseRef.current.x += (mouseRef.current.targetX - mouseRef.current.x) * 0.05;
      mouseRef.current.y += (mouseRef.current.targetY - mouseRef.current.y) * 0.05;

      const isSpeaking = voiceState?.isSpeaking;
      const isListening = voiceState?.isListening;
      const hasSpeech = voiceState?.interimTranscript && voiceState.interimTranscript.trim().length > 0;

      // Base rotation speeds based on state
      const rotSpeed = isSpeaking ? 1.8 : isListening ? 1.4 : isThinking ? 2.5 : 1.0;
      const rotY = time * 0.45 * rotSpeed + mouseRef.current.x * 0.6;
      const rotX = time * 0.28 * rotSpeed + mouseRef.current.y * 0.6;
      const rotZ = time * 0.18;

      // 1. HUD VIEWPORT CORNER BRACKETS & RETICLES (Identical to Stark HUD Reference)
      ctx.strokeStyle = 'rgba(183, 201, 107, 0.45)';
      ctx.lineWidth = 1.2;

      const pad = 12;
      const arm = 18;

      // Top-Left Bracket
      ctx.beginPath();
      ctx.moveTo(pad, pad + arm);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + arm, pad);
      ctx.stroke();

      // Top-Right Bracket
      ctx.beginPath();
      ctx.moveTo(size - pad - arm, pad);
      ctx.lineTo(size - pad, pad);
      ctx.lineTo(size - pad, pad + arm);
      ctx.stroke();

      // Bottom-Left Bracket
      ctx.beginPath();
      ctx.moveTo(pad, size - pad - arm);
      ctx.lineTo(pad, size - pad);
      ctx.lineTo(pad + arm, size - pad);
      ctx.stroke();

      // Bottom-Right Bracket
      ctx.beginPath();
      ctx.moveTo(size - pad - arm, size - pad);
      ctx.lineTo(size - pad, size - pad);
      ctx.lineTo(size - pad, size - pad - arm);
      ctx.stroke();

      // Top Telemetry Header Bar
      ctx.fillStyle = 'rgba(183, 201, 107, 0.25)';
      ctx.fillRect(pad + arm + 6, pad, size - (pad + arm) * 2 - 12, 2);

      // Micro ticks on top bar
      for (let i = 0; i < 6; i++) {
        const tx = pad + arm + 16 + i * 26;
        ctx.fillRect(tx, pad - 2, 8, 4);
      }

      // Telemetry Status Labels
      ctx.font = '8px monospace';
      ctx.fillStyle = 'rgba(183, 201, 107, 0.7)';
      ctx.fillText('SYS.LOC // 40.7128°N', pad + 4, size - pad - 6);
      ctx.fillText(isSpeaking ? 'VOCAL.OUT // ACTIVE' : isListening ? 'MIC.IN // LISTENING' : 'NEURAL.CORE // NOMINAL', size - pad - 110, size - pad - 6);

      // 2. RADIAL BACKGROUND GLOW & CONCENTRIC RADAR RINGS
      const bgGlow = ctx.createRadialGradient(cx, cy, 10, cx, cy, baseR * 1.5);
      if (isSpeaking) {
        bgGlow.addColorStop(0, 'rgba(183, 201, 107, 0.25)');
        bgGlow.addColorStop(0.5, 'rgba(14, 165, 233, 0.12)');
        bgGlow.addColorStop(1, 'transparent');
      } else if (isListening) {
        bgGlow.addColorStop(0, 'rgba(183, 201, 107, 0.2)');
        bgGlow.addColorStop(0.5, 'rgba(114, 169, 154, 0.15)');
        bgGlow.addColorStop(1, 'transparent');
      } else {
        bgGlow.addColorStop(0, 'rgba(183, 201, 107, 0.12)');
        bgGlow.addColorStop(0.6, 'rgba(114, 169, 154, 0.08)');
        bgGlow.addColorStop(1, 'transparent');
      }
      ctx.fillStyle = bgGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // 3. SEGMENTED OUTER GEAR RING WITH ANGLE TICKS (From Reference Image)
      const gearR = baseR * 1.32;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-time * 0.15);

      // Segmented outer arc brackets (4 large quadrants with gaps)
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(183, 201, 107, 0.4)';
      for (let q = 0; q < 4; q++) {
        const start = q * (Math.PI / 2) + 0.15;
        const end = (q + 1) * (Math.PI / 2) - 0.15;
        ctx.beginPath();
        ctx.arc(0, 0, gearR, start, end);
        ctx.stroke();
      }

      // Micro teeth / tick marks along outer perimeter
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(114, 169, 154, 0.5)';
      const TICK_COUNT = 48;
      for (let t = 0; t < TICK_COUNT; t++) {
        const angle = (t / TICK_COUNT) * Math.PI * 2;
        const isMajor = t % 6 === 0;
        const inner = gearR - (isMajor ? 8 : 4);
        const outer = gearR;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
        ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
        ctx.stroke();
      }
      ctx.restore();

      // 4. 3D GYROSCOPIC ORBITAL RINGS (Armillary Sphere Structure)
      const draw3DRing = (r, tiltX, tiltY, ringRot, dashArray, color, width = 1.2) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        if (dashArray) ctx.setLineDash(dashArray);

        ctx.beginPath();
        const SEGMENTS = 64;
        let first = true;

        for (let s = 0; s <= SEGMENTS; s++) {
          const u = (s / SEGMENTS) * Math.PI * 2;
          // Point on ring circle
          let px = Math.cos(u) * r;
          let py = Math.sin(u) * r;
          let pz = 0;

          // Rotate around ring plane
          const cosR = Math.cos(ringRot);
          const sinR = Math.sin(ringRot);
          const rx1 = px * cosR - py * sinR;
          const ry1 = px * sinR + py * cosR;

          // Apply 3D pitch (tiltX)
          const cosTX = Math.cos(tiltX);
          const sinTX = Math.sin(tiltX);
          const ry2 = ry1 * cosTX - pz * sinTX;
          const rz2 = ry1 * sinTX + pz * cosTX;

          // Apply 3D yaw (tiltY)
          const cosTY = Math.cos(tiltY);
          const sinTY = Math.sin(tiltY);
          const rx3 = rx1 * cosTY + rz2 * sinTY;
          const rz3 = -rx1 * sinTY + rz2 * cosTY;

          // Perspective depth projection
          const fov = 340;
          const scale = fov / (fov + rz3);
          const x2d = rx3 * scale;
          const y2d = ry2 * scale;

          if (first) {
            ctx.moveTo(x2d, y2d);
            first = false;
          } else {
            ctx.lineTo(x2d, y2d);
          }
        }
        ctx.stroke();
        ctx.restore();
      };

      // Ring A: Main Tilted Equatorial Belt (Continuous, electric cyan)
      draw3DRing(baseR * 1.08, rotX * 0.7, rotY, time * 0.3, [8, 4], 'rgba(183, 201, 107, 0.75)', 1.5);

      // Ring B: Polar Meridian Ring (Counter-rotating)
      draw3DRing(baseR * 0.98, rotX + Math.PI / 3, -rotY * 0.8, -time * 0.4, [14, 6], 'rgba(114, 169, 154, 0.65)', 1.2);

      // Ring C: Diagonal Fast Orbit Ring
      draw3DRing(baseR * 1.18, -rotX * 0.8, rotY * 1.2, time * 0.6, [4, 8], 'rgba(214, 164, 92, 0.5)', 1.0);

      // Ring D: Inner Dense Orbit Ring
      draw3DRing(baseR * 0.82, rotX * 1.3, rotY * 0.5, -time * 0.5, [18, 5, 2, 5], 'rgba(183, 201, 107, 0.8)', 1.4);

      // 5. 3D PARTICLE CONSTELLATION NODES & LATITUDE RIBS
      particles.forEach((p) => {
        // 3D rotation of particle
        let x1 = p.x;
        let y1 = p.y;
        let z1 = p.z;

        // Rotate around Y
        const cosY = Math.cos(rotY * p.speed);
        const sinY = Math.sin(rotY * p.speed);
        const x2 = x1 * cosY + z1 * sinY;
        const z2 = -x1 * sinY + z1 * cosY;

        // Rotate around X
        const cosX = Math.cos(rotX * p.speed);
        const sinX = Math.sin(rotX * p.speed);
        const y3 = y1 * cosX - z2 * sinX;
        const z3 = y1 * sinX + z2 * cosX;

        // Radii modulation when speaking or listening
        const pulse = isSpeaking 
          ? Math.sin(time * 8 + p.x * 4) * 8 
          : isListening 
            ? Math.cos(time * 6 + p.y * 3) * 6 
            : 0;

        const currentR = (baseR * 0.92) + pulse;

        // 3D Perspective projection
        const fov = 320;
        const scale = fov / (fov + z3 * currentR);
        const px = cx + x2 * currentR * scale;
        const py = cy + y3 * currentR * scale;
        const alpha = Math.max(0.15, Math.min(1.0, (z3 + 1) / 2));

        // Draw particle dot
        ctx.fillStyle = `rgba(183, 201, 107, ${alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(px, py, p.size * scale, 0, Math.PI * 2);
        ctx.fill();

        // Connect nearby foreground points with subtle cybernetic filaments
        if (z3 > 0.4 && p.x > 0) {
          ctx.strokeStyle = `rgba(183, 201, 107, ${alpha * 0.25})`;
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(cx + (x2 * 0.4) * currentR, cy + (y3 * 0.4) * currentR);
          ctx.stroke();
        }
      });

      // 6. CENTRAL CORONAL PLASMA NUCLEUS (The Iconic White-Blue Energy Vortex)
      const coreR = baseR * (isSpeaking ? 0.36 : isListening ? 0.32 : 0.28);
      const corePulse = Math.sin(time * 3) * 2;
      const actualCoreR = Math.max(15, coreR + corePulse);

      // Multi-layer Coronal Energy Gradient
      const coreGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, actualCoreR * 1.8);
      coreGrad.addColorStop(0, '#ffffff'); // Pure intense white nucleus
      coreGrad.addColorStop(0.25, '#B7C96B'); // Vibrant electric cyan
      coreGrad.addColorStop(0.6, 'rgba(114, 169, 154, 0.7)'); // Deep azure
      coreGrad.addColorStop(0.85, 'rgba(183, 201, 107, 0.2)');
      coreGrad.addColorStop(1, 'transparent');

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, actualCoreR * 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Sharp Core Center Disk
      ctx.fillStyle = '#ffffff';
      ctx.shadowColor = '#B7C96B';
      ctx.shadowBlur = 24;
      ctx.beginPath();
      ctx.arc(cx, cy, actualCoreR * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0; // reset shadow

      // Center Status Reticle Text inside core
      ctx.font = '900 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#021428'; // Dark contrast on white core
      const coreText = isSpeaking 
        ? 'STOP' 
        : isListening 
          ? (hasSpeech ? 'SEND' : 'LISTEN') 
          : isThinking 
            ? 'SYNC' 
            : 'JARVIS';
      ctx.fillText(coreText, cx, cy);

      // 7. EXPANDING RIPPLE WAVES ON VOICE ACTIVITY
      if (isSpeaking || isListening) {
        const waveProgress = (time * 1.5) % 1;
        const waveR = baseR * (0.4 + waveProgress * 0.85);
        const waveAlpha = (1 - waveProgress) * 0.6;
        ctx.strokeStyle = `rgba(183, 201, 107, ${waveAlpha})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, waveR, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
      if (!document.hidden) {
        animId = requestAnimationFrame(render);
      } else {
        animId = null;
      }
    };

    const handleVisibility = () => {
      if (!document.hidden && animId === null) {
        animId = requestAnimationFrame(render);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    if (!document.hidden) {
      animId = requestAnimationFrame(render);
    }
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (animId !== null) cancelAnimationFrame(animId);
    };
  }, [size, voiceState?.isSpeaking, voiceState?.isListening, voiceState?.interimTranscript, isThinking]);

  const handleMouseMove = (e) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    mouseRef.current.targetX = nx;
    mouseRef.current.targetY = ny;
  };

  const handleMouseLeave = () => {
    mouseRef.current.targetX = 0;
    mouseRef.current.targetY = 0;
    setIsHovered(false);
  };

  return (
    <div 
      style={{
        position: 'relative',
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        userSelect: 'none'
      }}
      onClick={onCoreClick}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={handleMouseLeave}
    >
      <canvas
        ref={canvasRef}
        style={{
          width: size,
          height: size,
          filter: isHovered 
            ? 'drop-shadow(0 0 16px rgba(183, 201, 107, 0.5))' 
            : 'drop-shadow(0 0 15px rgba(183, 201, 107, 0.45))',
          transition: 'filter 0.2s ease'
        }}
      />
    </div>
  );
}

