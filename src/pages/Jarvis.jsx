import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Icon } from '../components/common/Icon';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Bot, Sparkles, CheckSquare, Dumbbell, Utensils, Timer, Droplets, Calendar, 
  FileText, Repeat, Mic, MicOff, Radio, Settings, Volume2, Square,
  Activity, Cpu, Zap, BarChart2, MessageSquare, ArrowRight, Compass,
  ShieldCheck, Terminal, Flame, TrendingUp, RefreshCw, Layers, Send, CheckCircle2,
  X
} from '../components/common/icons';
import { format, subDays } from 'date-fns';
import { 
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, 
  Tooltip, ResponsiveContainer 
} from 'recharts';

import { useAI } from '../ai/hooks/useAI';
import AIChat from '../ai/components/AIChat';
import AIStatus from '../ai/components/AIStatus';
import VoiceSettingsPanel from '../ai/voice/components/VoiceSettingsPanel';
import JarvisHologramSphere from '../ai/components/JarvisHologramSphere';
import { voiceManager } from '../ai/voice/voiceStateManager';
import { useStore } from '../store/useStore';

export default function Jarvis() {
  const ai = useAI();
  const store = useStore();
  const [viewMode, setViewMode] = useState('hud'); // 'hud' | 'chat' | 'charts'
  const [voiceState, setVoiceState] = useState(() => voiceManager.getSnapshot());
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const [hudInputText, setHudInputText] = useState('');
  const visualizerBarRefs = useRef([]);
  const sendMessageRef = useRef(ai.sendMessage);

  useEffect(() => {
    sendMessageRef.current = ai.sendMessage;
  }, [ai.sendMessage]);

  // Subscribe to voice state updates and stream spoken words directly into input field
  useEffect(() => {
    const unsubState = voiceManager.subscribe((snapshot) => {
      setVoiceState(snapshot);
      if (snapshot.isListening && snapshot.interimTranscript) {
        setHudInputText(snapshot.interimTranscript);
      }
    });

    const unsubMsg = voiceManager.onMessage((transcript) => {
      if (sendMessageRef.current && transcript && transcript.trim()) {
        setHudInputText('');
        sendMessageRef.current(transcript.trim());
      }
    });

    return () => {
      unsubState();
      unsubMsg();
    };
  }, []);

  // Clear input when generation begins
  useEffect(() => {
    if (ai.loading || ai.isStreaming) {
      setHudInputText('');
    }
  }, [ai.loading, ai.isStreaming]);

  // Zero-re-render GPU Audio Visualizer (pure transform: scaleY via refs)
  // Pauses cleanly when tab is hidden, viewMode !== 'hud', or reduced-motion is preferred.
  useEffect(() => {
    if (viewMode !== 'hud') return;
    const prefersReduced = typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      visualizerBarRefs.current.forEach((el) => {
        if (el) el.style.transform = 'scaleY(0.18)';
      });
      return;
    }

    let animId = null;
    let isRunning = true;

    const updateVisualizer = (now) => {
      if (!isRunning || document.hidden) {
        animId = null;
        return;
      }
      const isSpeaking = voiceState.isSpeaking;
      const isListening = voiceState.isListening;
      const isThinking = ai.loading || ai.isStreaming;
      const bars = visualizerBarRefs.current;

      for (let i = 0; i < bars.length; i++) {
        const el = bars[i];
        if (!el) continue;
        let ratio;
        if (isSpeaking) {
          ratio = Math.max(0.15, Math.min(1, (Math.sin(now / 150 + i * 0.4) * 0.35 + 0.55) + (Math.random() * 0.16 - 0.08)));
        } else if (isListening) {
          ratio = Math.max(0.12, Math.min(0.9, (Math.cos(now / 120 + i * 0.5) * 0.28 + 0.45) + Math.random() * 0.12));
        } else if (isThinking) {
          ratio = Math.max(0.1, Math.min(0.75, Math.sin(now / 180 + i * 0.3) * 0.2 + 0.35));
        } else {
          ratio = Math.max(0.08, Math.sin(now / 600 + i * 0.2) * 0.08 + 0.18);
        }
        el.style.transform = `scaleY(${ratio.toFixed(3)})`;
      }

      animId = requestAnimationFrame(updateVisualizer);
    };

    const handleVisibility = () => {
      if (!document.hidden && animId === null && isRunning) {
        animId = requestAnimationFrame(updateVisualizer);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    if (!document.hidden) {
      animId = requestAnimationFrame(updateVisualizer);
    }

    return () => {
      isRunning = false;
      document.removeEventListener('visibilitychange', handleVisibility);
      if (animId !== null) cancelAnimationFrame(animId);
    };
  }, [viewMode, voiceState.isSpeaking, voiceState.isListening, ai.loading, ai.isStreaming]);

  // Telemetry computations from Store
  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const todayTasks = useMemo(() => {
    if (typeof store.getTasksForDate === 'function') {
      return store.getTasksForDate(todayKey) || [];
    }
    const t = store.tasks?.[todayKey];
    return Array.isArray(t) ? t : [];
  }, [store, todayKey]);
  const completedTasks = todayTasks.filter(t => t && t.completed);
  const taskCompletionRate = todayTasks.length > 0 
    ? Math.round((completedTasks.length / todayTasks.length) * 100) 
    : 0;

  // Focus minutes today (from completed pomodoro history)
  const todayFocusMinutes = useMemo(() => {
    const history = Array.isArray(store.pomodoro?.history) ? store.pomodoro.history : [];
    return history
      .filter(s => {
        const d = s?.date || (s?.completedAt ? String(s.completedAt).slice(0, 10) : '');
        return d === todayKey && s?.mode !== 'short-break' && s?.mode !== 'long-break';
      })
      .reduce((acc, s) => acc + (Number(s.duration) || 0), 0);
  }, [store.pomodoro?.history, todayKey]);

  // Water glasses today
  const waterGlassesToday = useMemo(() => {
    const completions = (store.waterCompletions && store.waterCompletions[todayKey]) || {};
    return Object.values(completions).filter(Boolean).length;
  }, [store.waterCompletions, todayKey]);

  // 7-day productivity telemetry for Chart Mode
  const weeklyAnalyticsData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = subDays(new Date(), i);
      const k = format(d, 'yyyy-MM-dd');
      const label = format(d, 'EEE');
      const dayTasks = typeof store.getTasksForDate === 'function' ? (store.getTasksForDate(k) || []) : (Array.isArray(store.tasks?.[k]) ? store.tasks[k] : []);
      const done = dayTasks.filter(t => t.completed).length;
      const total = dayTasks.length;
      const history = Array.isArray(store.pomodoro?.history) ? store.pomodoro.history : [];
      const focus = history
        .filter(s => {
          const dStr = s?.date || (s?.completedAt ? String(s.completedAt).slice(0, 10) : '');
          return dStr === k && s?.mode !== 'short-break' && s?.mode !== 'long-break';
        })
        .reduce((sum, s) => sum + (Number(s.duration) || 0), 0);

      days.push({
        date: label,
        completed: done,
        total: total,
        focusMinutes: focus,
        rate: total > 0 ? Math.round((done / total) * 100) : 0
      });
    }
    return days;
  }, [store.tasks, store.pomodoro?.history]);

  const handleToggleTalkback = () => {
    voiceManager.toggleTalkback();
  };

  const handleStartListening = () => {
    try { voiceManager.unlockAudio(); } catch {}
    if (voiceState.isListening) {
      const text = (hudInputText || voiceState.interimTranscript || voiceState.currentTranscript || '').trim();
      if (text) {
        voiceManager.commitCurrentSpeech();
      } else {
        voiceManager.stopListening(false);
      }
    } else {
      voiceManager.startListening();
    }
  };

  const handleCoreClick = () => {
    if (voiceState.isSpeaking) {
      voiceManager.stopSpeaking(); // Instant Barge-in
    } else if (voiceState.isListening) {
      const text = (hudInputText || voiceState.interimTranscript || voiceState.currentTranscript || '').trim();
      if (text) {
        voiceManager.commitCurrentSpeech();
      } else {
        voiceManager.stopListening(false);
      }
    } else {
      voiceManager.startListening();
    }
  };

  const handleSendHudInput = (e) => {
    e?.preventDefault();
    if (ai.loading || ai.isStreaming) return;
    try { voiceManager.unlockAudio(); } catch {}

    if (hudInputText.trim()) {
      const text = hudInputText.trim();
      setHudInputText('');
      if (voiceState.isListening) {
        voiceManager.stopListening(false);
      }
      ai.sendMessage(text);
      return;
    }

    if (voiceState.isListening) {
      voiceManager.commitCurrentSpeech();
    }
  };

  return (
    <div className="jarvis-control-module" style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 10,
      height: '100%',
      maxHeight: '100%',
      overflow: 'hidden',
      position: 'relative',
      maxWidth: 1200,
      margin: '0 auto',
      width: '100%',
      boxSizing: 'border-box'
    }}>
      {/* Embedded CSS for Keen, Simple & Immersive HUD with TaskBar OS Design System */}
      <style>{`
        .jarvis-hud-pill {
          background: transparent;
          border: 1px solid transparent;
          color: var(--text-secondary);
          font-size: 12px;
          font-weight: 600;
          padding: 6px 14px;
          border-radius: var(--radius-md);
          display: flex;
          align-items: center;
          gap: 6px;
          cursor: pointer;
          transition: transform var(--transition-fast), opacity var(--transition-fast), background-color var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast), box-shadow var(--transition-fast);
        }
        .jarvis-hud-pill:hover {
          background: var(--bg-hover);
          color: var(--text-primary);
        }
        .jarvis-hud-pill-active {
          background: var(--bg-card) !important;
          border-color: var(--border-default) !important;
          color: var(--text-primary) !important;
          box-shadow: var(--shadow-sm) !important;
        }
        .jarvis-chip {
          background: var(--bg-surface);
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-full);
          padding: 7px 14px;
          color: var(--text-secondary);
          font-size: 12px;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
          cursor: pointer;
          transition: transform var(--transition-fast), opacity var(--transition-fast), background-color var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast), box-shadow var(--transition-fast);
        }
        .jarvis-chip:hover {
          background: var(--bg-hover);
          border-color: var(--accent-primary);
          color: var(--text-primary);
          box-shadow: 0 0 12px rgba(var(--accent-primary-rgb), 0.2);
          transform: translateY(-1px);
        }
        .jarvis-badge {
          background: var(--bg-surface);
          border: 1px solid var(--border-subtle);
          border-radius: var(--radius-full);
          padding: 5px 12px;
          font-size: 11.5px;
          font-weight: 700;
          color: var(--text-secondary);
          display: flex;
          align-items: center;
          gap: 6px;
          transition: transform var(--transition-fast), opacity var(--transition-fast), background-color var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast), box-shadow var(--transition-fast);
        }
        .jarvis-badge:hover {
          border-color: var(--border-default);
          color: var(--text-primary);
        }
      `}</style>

      {/* 1. KEEN, SIMPLE TOP CONTROL BAR */}
      <motion.div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          padding: '10px 18px',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-sm)',
          zIndex: 10,
          flexShrink: 0
        }}
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {/* Left: J.A.R.V.I.S. Core Identity */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div 
            onClick={handleCoreClick}
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              background: 'radial-gradient(circle, var(--accent-primary) 0%, #30362B 70%, #11130F 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: voiceState.isSpeaking 
                ? '0 0 14px var(--accent-primary)' 
                : '0 0 8px rgba(var(--accent-primary-rgb), 0.35)',
              cursor: 'pointer',
              border: '1.5px solid rgba(255, 255, 255, 0.6)'
            }}
          >
            <div style={{
              width: 10,
              height: 10,
              borderRadius: '50%',
              background: '#ffffff',
              boxShadow: '0 0 8px #ffffff'
            }} />
          </div>
          <div>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>J.A.R.V.I.S.</span>
              <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: 'var(--color-success)', boxShadow: '0 0 8px var(--color-success)' }} />
              <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 700 }}>ONLINE</span>
            </div>
          </div>
        </div>

        {/* Center: Clean Segmented Mode Switcher */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          background: 'var(--bg-base)',
          padding: 3,
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border-subtle)'
        }}>
          <button
            type="button"
            className={`jarvis-hud-pill ${viewMode === 'hud' ? 'jarvis-hud-pill-active' : ''}`}
            onClick={() => setViewMode('hud')}
          >
            <Compass size={14} />
            <span>HUD</span>
          </button>

          <button
            type="button"
            className={`jarvis-hud-pill ${viewMode === 'chat' ? 'jarvis-hud-pill-active' : ''}`}
            onClick={() => setViewMode('chat')}
          >
            <MessageSquare size={14} />
            <span>Chat Stream</span>
          </button>

          <button
            type="button"
            className={`jarvis-hud-pill ${viewMode === 'charts' ? 'jarvis-hud-pill-active' : ''}`}
            onClick={() => setViewMode('charts')}
          >
            <BarChart2 size={14} />
            <span>Charts</span>
          </button>
        </div>

        {/* Right: Functional Settings & Talkback Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className={`btn btn-sm ${voiceState.talkbackEnabled ? 'btn-primary' : 'btn-ghost'}`}
            onClick={handleToggleTalkback}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11,
              fontWeight: 700,
              padding: '5px 12px',
              borderRadius: 'var(--radius-md)'
            }}
          >
            <Radio size={13} />
            <span>Talkback: {voiceState.talkbackEnabled ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => setShowVoiceSettings(true)}
            style={{ color: 'var(--text-secondary)' }}
          >
            <Settings size={15} />
          </button>

          <AIStatus status={ai.status} />
        </div>
      </motion.div>

      {/* 2. VIEW MODE 1: PURE IMMERSIVE 3D HOLOGRAPHIC STARK COCKPIT */}
      {viewMode === 'hud' && (
        <motion.div
          key="hud-view"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.2 }}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'radial-gradient(circle at 50% 30%, var(--bg-card) 0%, var(--bg-surface) 100%)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-xl)',
            padding: '14px 20px',
            position: 'relative',
            overflow: 'hidden',
            maxHeight: '100%',
            boxShadow: 'var(--shadow-sm)'
          }}
        >
          {/* Subtle Radial Glow Backlight */}
          <div style={{
            position: 'absolute',
            top: '25%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 440,
            height: 440,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(var(--accent-primary-rgb), 0.12) 0%, rgba(var(--accent-primary-rgb), 0.03) 50%, transparent 75%)',
            pointerEvents: 'none',
            zIndex: 0
          }} />

          {/* Top Floating Telemetry Badges (Keen & Minimal) */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            flexWrap: 'wrap',
            zIndex: 1
          }}>
            <div className="jarvis-badge">
              <CheckSquare size={13} color="var(--color-info)" />
              <span>DIRECTIVES: {completedTasks.length}/{todayTasks.length} ({taskCompletionRate}%)</span>
            </div>
            <div className="jarvis-badge">
              <Timer size={13} color="var(--accent-secondary)" />
              <span>FOCUS: {todayFocusMinutes}m</span>
            </div>
            <div className="jarvis-badge">
              <Droplets size={13} color="var(--color-info)" />
              <span>WATER: {waterGlassesToday}/8</span>
            </div>
            <div className="jarvis-badge">
              <Zap size={13} color="var(--color-success)" />
              <span>LATENCY: ~12ms RAPID</span>
            </div>
          </div>

          {/* CENTER STAGE: 3D Holographic Neural Sphere */}
          <div style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '2px 0',
            zIndex: 1
          }}>
            <JarvisHologramSphere
              voiceState={voiceState}
              isThinking={ai.loading || ai.isStreaming}
              onCoreClick={handleCoreClick}
              size={275}
            />
          </div>

          {/* AUDIO WAVEFORM HALO (Reactivity when speaking/listening) */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 3,
            width: '100%',
            maxWidth: 380,
            height: 32,
            padding: '2px 8px',
            zIndex: 1
          }}>
            {Array.from({ length: 32 }).map((_, idx) => (
              <div
                key={idx}
                ref={(el) => { visualizerBarRefs.current[idx] = el; }}
                style={{
                  flex: 1,
                  height: '100%',
                  transform: 'scaleY(0.18)',
                  transformOrigin: 'bottom center',
                  willChange: 'transform',
                  background: voiceState.isSpeaking
                    ? 'linear-gradient(to top, var(--accent-primary), var(--accent-secondary))'
                    : voiceState.isListening
                      ? 'linear-gradient(to top, var(--accent-primary), var(--color-info))'
                      : 'linear-gradient(to top, rgba(var(--accent-primary-rgb), 0.35), var(--color-info))',
                  borderRadius: 2,
                  boxShadow: (voiceState.isSpeaking || voiceState.isListening) ? '0 0 6px var(--accent-primary)' : 'none',
                }}
              />
            ))}
          </div>

          {/* LIVE HUD RESPONSE PREVIEW (Instant sub-second visible reply while on HUD) */}
          {(ai.isStreaming || ai.loading || (ai.messages.length > 0 && ai.messages[ai.messages.length - 1]?.role === 'assistant')) && (
            <div
              onClick={() => setViewMode('chat')}
              title="Open full chat stream"
              style={{
                width: '100%',
                maxWidth: 640,
                padding: '10px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-surface)',
                border: '1px solid rgba(var(--accent-primary-rgb), 0.25)',
                color: 'var(--text-primary)',
                fontSize: 12.5,
                lineHeight: 1.45,
                maxHeight: 84,
                overflowY: 'auto',
                cursor: 'pointer',
                zIndex: 1,
                display: 'flex',
                gap: 8,
                alignItems: 'flex-start'
              }}
            >
              <span style={{ color: 'var(--accent-primary)', fontWeight: 800, fontSize: 10.5, letterSpacing: 0.6, flexShrink: 0, marginTop: 2 }}>
                JARVIS
              </span>
              <span style={{ flex: 1, minWidth: 0, color: ai.streamingContent || !ai.loading ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                {ai.streamingContent || (ai.loading ? 'Thinking…' : ai.messages[ai.messages.length - 1]?.content)}
              </span>
            </div>
          )}

          {/* FLOATING ONE-TOUCH COMMAND CHIPS */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexWrap: 'wrap',
            gap: 8,
            width: '100%',
            maxWidth: 860,
            padding: '4px 8px',
            zIndex: 1
          }}>
            {[
              { label: 'Status Briefing', icon: Activity, prompt: 'Give me a concise status briefing of today\'s tasks and schedule' },
              { label: 'Plan My Day', icon: Calendar, prompt: 'Plan my entire day with focus blocks and workouts' },
              { label: 'Next Priority', icon: CheckSquare, prompt: 'What is the highest priority task I should work on right now?' },
              { label: 'Start 25m Focus', icon: Timer, prompt: 'Start a 25-minute focus session' },
              { label: 'Log Water', icon: Droplets, prompt: 'Log 2 glasses of water for today' },
              { label: 'Workout Plan', icon: Dumbbell, prompt: 'Show my workout schedule and recent sessions' },
              { label: 'Nutrition', icon: Utensils, prompt: 'Review my calories and protein intake for today' }
            ].map((cmd, idx) => {
              const CmdIcon = cmd.icon;
              return (
                <button
                  key={idx}
                  type="button"
                  className="jarvis-chip"
                  onClick={() => {
                    try { voiceManager.unlockAudio(); } catch {}
                    ai.sendMessage(cmd.prompt);
                  }}
                  disabled={ai.loading || ai.isStreaming}
                >
                  <CmdIcon size={13} color="var(--accent-primary)" />
                  <span>{cmd.label}</span>
                </button>
              );
            })}
          </div>

          {/* DIRECT HUD PROMPT INPUT BAR (VOICE STREAMS LIVE INTO INPUT FIELD) */}
          <form
            onSubmit={handleSendHudInput}
            style={{
              width: '100%',
              maxWidth: 640,
              display: 'flex',
              gap: 8,
              marginTop: 10,
              zIndex: 1
            }}
          >
            <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
              <input
                type="text"
                value={hudInputText}
                onChange={(e) => setHudInputText(e.target.value)}
                placeholder={voiceState.isListening ? "Listening to your speech... (auto-sends on pause)" : "Enter verbal or written directive for JARVIS..."}
                style={{
                  width: '100%',
                  background: 'var(--bg-base)',
                  border: voiceState.isListening 
                    ? '1.5px solid var(--accent-primary)' 
                    : '1px solid var(--border-default)',
                  borderRadius: 'var(--radius-md)',
                  padding: '12px 42px',
                  color: 'var(--text-primary)',
                  fontSize: 13,
                  fontWeight: 600,
                  outline: 'none',
                  boxShadow: voiceState.isListening 
                    ? '0 0 16px rgba(var(--accent-primary-rgb), 0.35)' 
                    : 'inset 0 2px 4px rgba(0,0,0,0.2)',
                  transition: 'transform var(--transition-fast), opacity var(--transition-fast), background-color var(--transition-fast), border-color var(--transition-fast), color var(--transition-fast)'
                }}
              />

              {/* Left Mic Icon Indicator */}
              <div 
                onClick={handleStartListening}
                style={{
                  position: 'absolute',
                  left: 14,
                  display: 'flex',
                  alignItems: 'center',
                  cursor: 'pointer',
                  color: voiceState.isListening ? 'var(--accent-primary)' : 'var(--text-muted)',
                  filter: voiceState.isListening ? 'drop-shadow(0 0 6px var(--accent-primary))' : 'none'
                }}
              >
                <Mic size={16} />
              </div>

              {/* Right Clear Button if text exists */}
              {hudInputText && (
                <button
                  type="button"
                  onClick={() => {
                    setHudInputText('');
                    if (voiceState.isListening) {
                      voiceManager.stopListening(false);
                    }
                  }}
                  style={{
                    position: 'absolute',
                    right: 12,
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-muted)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    padding: 4
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={!hudInputText.trim() || ai.loading || ai.isStreaming}
              className="btn btn-primary"
              style={{
                borderRadius: 'var(--radius-md)',
                padding: '0 20px',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 700,
                fontSize: 13,
                flexShrink: 0
              }}
            >
              <Send size={15} />
              <span>Execute</span>
            </button>
          </form>
        </motion.div>
      )}

      {/* 3. VIEW MODE 2: CONVERSATIONAL CHAT STREAM */}
      {viewMode === 'chat' && (
        <motion.div
          key="chat-view"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.15 }}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, height: '100%', overflow: 'hidden' }}
        >
          <AIChat ai={ai} onReturnToHud={() => setViewMode('hud')} handleVoiceInput={false} />
        </motion.div>
      )}

      {/* 4. VIEW MODE 3: CHARTS & SYSTEM TELEMETRY */}
      {viewMode === 'charts' && (
        <motion.div
          key="charts-view"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 8 }}
          transition={{ duration: 0.15 }}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0, overflowY: 'auto', paddingRight: 4 }}
        >
          {/* Quick Metrics KPI Pods */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div className="stat-card" style={{ padding: '16px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="stat-label">Task Completion Rate</span>
                <CheckSquare size={16} color="var(--color-info)" />
              </div>
              <div className="stat-value" style={{ marginTop: 6, fontSize: 24 }}>
                {taskCompletionRate}%
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                {completedTasks.length} done of {todayTasks.length} planned today
              </div>
            </div>

            <div className="stat-card" style={{ padding: '16px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="stat-label">Deep Focus Time</span>
                <Timer size={16} color="var(--accent-secondary)" />
              </div>
              <div className="stat-value" style={{ marginTop: 6, fontSize: 24 }}>
                {todayFocusMinutes} <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)' }}>min</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                Active Pomodoro productivity sessions
              </div>
            </div>

            <div className="stat-card" style={{ padding: '16px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="stat-label">Habit Consistency</span>
                <Flame size={16} color="var(--color-success)" />
              </div>
              <div className="stat-value" style={{ marginTop: 6, fontSize: 24 }}>
                {(store.habits || []).length} <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)' }}>habits</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                Active tracked atomic routines
              </div>
            </div>

            <div className="stat-card" style={{ padding: '16px 20px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="stat-label">Hydration & Vitals</span>
                <Droplets size={16} color="var(--color-info)" />
              </div>
              <div className="stat-value" style={{ marginTop: 6, fontSize: 24 }}>
                {waterGlassesToday} / 8 <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-muted)' }}>glasses</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                {Math.round((waterGlassesToday / 8) * 100)}% daily target achieved
              </div>
            </div>
          </div>

          {/* Visual Charts: 7-Day Velocity AreaChart & Focus Minutes */}
          <div className="r-grid-2" style={{ gap: 14, flex: 1, minHeight: 300 }}>
            <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <TrendingUp size={14} color="var(--accent-primary)" />
                <span>7-Day Task Completion Velocity</span>
              </div>
              <div style={{ flex: 1, minHeight: 200 }}>
                <ResponsiveContainer width="100%" height="100%" debounce={80}>
                  <AreaChart data={weeklyAnalyticsData}>
                    <defs>
                      <linearGradient id="jarvisTaskGlow" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="var(--accent-primary)" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="var(--accent-primary)" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="date" stroke="var(--text-muted)" fontSize={11} />
                    <YAxis stroke="var(--text-muted)" fontSize={11} />
                    <Tooltip contentStyle={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)', borderRadius: 8, color: 'var(--text-primary)' }} />
                    <Area type="monotone" dataKey="completed" stroke="var(--accent-primary)" strokeWidth={2} fillOpacity={1} fill="url(#jarvisTaskGlow)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--accent-secondary)', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Timer size={14} />
                <span>7-Day Deep Focus Time (Minutes)</span>
              </div>
              <div style={{ flex: 1, minHeight: 200 }}>
                <ResponsiveContainer width="100%" height="100%" debounce={80}>
                  <BarChart data={weeklyAnalyticsData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="date" stroke="var(--text-muted)" fontSize={11} />
                    <YAxis stroke="var(--text-muted)" fontSize={11} />
                    <Tooltip contentStyle={{ background: 'var(--bg-card)', borderColor: 'var(--border-default)', borderRadius: 8, color: '#fff' }} />
                    <Bar dataKey="focusMinutes" fill="var(--accent-secondary)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* Voice Settings Modal */}
      <VoiceSettingsPanel
        isOpen={showVoiceSettings}
        onClose={() => setShowVoiceSettings(false)}
      />
    </div>
  );
}
