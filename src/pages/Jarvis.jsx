import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Bot, Sparkles, CheckSquare, Dumbbell, Utensils, Timer, Droplets, Calendar, 
  FileText, Repeat, Mic, MicOff, Radio, Settings, Volume2, Square,
  Activity, Cpu, Zap, BarChart2, MessageSquare, ArrowRight, Compass,
  ShieldCheck, Terminal, Flame, TrendingUp, RefreshCw, Layers, Send, CheckCircle2,
  X
} from 'lucide-react';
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
  const [visualizerHeights, setVisualizerHeights] = useState(() => Array(32).fill(15));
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

    voiceManager.onMessageReady = (transcript) => {
      if (sendMessageRef.current && transcript && transcript.trim()) {
        setHudInputText('');
        sendMessageRef.current(transcript.trim());
      }
    };

    return () => {
      unsubState();
      unsubMsg();
      if (voiceManager.onMessageReady) {
        voiceManager.onMessageReady = null;
      }
    };
  }, []);

  // Clear input when generation begins
  useEffect(() => {
    if (ai.loading || ai.isStreaming) {
      setHudInputText('');
    }
  }, [ai.loading, ai.isStreaming]);

  // Dynamic Audio Visualizer Animation Loop
  useEffect(() => {
    let animId;
    const updateVisualizer = () => {
      const isSpeaking = voiceState.isSpeaking;
      const isListening = voiceState.isListening;
      const isThinking = ai.loading || ai.isStreaming;

      setVisualizerHeights(prev => prev.map((_, i) => {
        if (isSpeaking) {
          const base = Math.sin(Date.now() / 150 + i * 0.4) * 35 + 55;
          return Math.max(15, Math.min(100, base + (Math.random() * 20 - 10)));
        } else if (isListening) {
          const base = Math.cos(Date.now() / 120 + i * 0.5) * 28 + 45;
          return Math.max(12, Math.min(90, base + (Math.random() * 15)));
        } else if (isThinking) {
          const wave = Math.sin(Date.now() / 180 + i * 0.3) * 20 + 35;
          return Math.max(10, Math.min(75, wave));
        } else {
          const idle = Math.sin(Date.now() / 600 + i * 0.2) * 8 + 18;
          return Math.max(8, idle);
        }
      }));

      animId = requestAnimationFrame(updateVisualizer);
    };

    animId = requestAnimationFrame(updateVisualizer);
    return () => cancelAnimationFrame(animId);
  }, [voiceState.isSpeaking, voiceState.isListening, ai.loading, ai.isStreaming]);

  // Telemetry computations from Store
  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const todayTasks = (store.tasks && store.tasks[todayKey]) || [];
  const completedTasks = todayTasks.filter(t => t.completed);
  const taskCompletionRate = todayTasks.length > 0 
    ? Math.round((completedTasks.length / todayTasks.length) * 100) 
    : 0;

  // Focus minutes today
  const todayFocusMinutes = useMemo(() => {
    const sessions = store.focusSessions || [];
    return sessions
      .filter(s => s.date === todayKey)
      .reduce((acc, s) => acc + Math.round((s.duration || 0) / 60), 0);
  }, [store.focusSessions, todayKey]);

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
      const dayTasks = (store.tasks && store.tasks[k]) || [];
      const done = dayTasks.filter(t => t.completed).length;
      const total = dayTasks.length;
      const focus = (store.focusSessions || [])
        .filter(s => s.date === k)
        .reduce((sum, s) => sum + Math.round((s.duration || 0) / 60), 0);

      days.push({
        date: label,
        completed: done,
        total: total,
        focusMinutes: focus,
        rate: total > 0 ? Math.round((done / total) * 100) : 0
      });
    }
    return days;
  }, [store.tasks, store.focusSessions]);

  const handleToggleTalkback = () => {
    voiceManager.toggleTalkback();
  };

  const handleStartListening = () => {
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
      gap: 12,
      height: '100%',
      minHeight: 'calc(100vh - 90px)',
      position: 'relative',
      maxWidth: 1200,
      margin: '0 auto',
      width: '100%'
    }}>
      {/* Embedded CSS for Keen, Simple & Immersive HUD */}
      <style>{`
        .jarvis-hud-pill {
          background: rgba(0, 0, 0, 0.45);
          border: 1px solid rgba(56, 189, 248, 0.25);
          backdrop-filter: blur(12px);
          color: #94a3b8;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .jarvis-hud-pill:hover {
          border-color: #00f0ff;
          color: #ffffff;
          box-shadow: 0 0 14px rgba(0, 240, 255, 0.35);
        }
        .jarvis-hud-pill-active {
          background: linear-gradient(135deg, rgba(0, 240, 255, 0.2), rgba(2, 132, 199, 0.3));
          border-color: #00f0ff !important;
          color: #ffffff !important;
          box-shadow: 0 0 16px rgba(0, 240, 255, 0.45);
        }
        .jarvis-chip {
          background: rgba(0, 0, 0, 0.4);
          border: 1px solid rgba(56, 189, 248, 0.25);
          border-radius: 9999px;
          padding: 6px 14px;
          color: rgba(255, 255, 255, 0.85);
          font-size: 12px;
          font-weight: 700;
          display: flex;
          align-items: center;
          gap: 6px;
          white-space: nowrap;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .jarvis-chip:hover {
          background: rgba(0, 240, 255, 0.12);
          border-color: #00f0ff;
          color: #ffffff;
          box-shadow: 0 0 12px rgba(0, 240, 255, 0.35);
          transform: translateY(-1px);
        }
        .jarvis-badge {
          background: rgba(0, 240, 255, 0.05);
          border: 1px solid rgba(0, 240, 255, 0.2);
          border-radius: 8px;
          padding: 4px 10px;
          font-size: 11px;
          font-weight: 800;
          color: #38bdf8;
          letter-spacing: 0.5px;
          display: flex;
          align-items: center;
          gap: 5px;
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
          background: 'rgba(6, 8, 16, 0.85)',
          border: '1px solid rgba(56, 189, 248, 0.2)',
          borderRadius: 16,
          backdropFilter: 'blur(16px)',
          zIndex: 10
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
              background: 'radial-gradient(circle, #00f0ff 0%, #0369a1 70%, #021428 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: voiceState.isSpeaking 
                ? '0 0 20px #00f0ff' 
                : '0 0 10px rgba(0, 240, 255, 0.5)',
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
            <div style={{ fontSize: 15, fontWeight: 900, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 8, letterSpacing: 0.5 }}>
              <span>J.A.R.V.I.S.</span>
              <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 8px #10b981' }} />
              <span style={{ fontSize: 10, color: 'rgba(255,255,255,0.4)', fontWeight: 700 }}>ONLINE</span>
            </div>
          </div>
        </div>

        {/* Center: Clean Segmented Mode Switcher */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          background: 'rgba(0, 0, 0, 0.5)',
          padding: 4,
          borderRadius: 12,
          border: '1px solid rgba(56, 189, 248, 0.2)'
        }}>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'hud' ? 'jarvis-hud-pill-active' : 'jarvis-hud-pill'}`}
            onClick={() => setViewMode('hud')}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, padding: '5px 14px', borderRadius: 8 }}
          >
            <Compass size={14} />
            <span>HUD</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'chat' ? 'jarvis-hud-pill-active' : 'jarvis-hud-pill'}`}
            onClick={() => setViewMode('chat')}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, padding: '5px 14px', borderRadius: 8 }}
          >
            <MessageSquare size={14} />
            <span>Chat Stream</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'charts' ? 'jarvis-hud-pill-active' : 'jarvis-hud-pill'}`}
            onClick={() => setViewMode('charts')}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 800, padding: '5px 14px', borderRadius: 8 }}
          >
            <BarChart2 size={14} />
            <span>Charts</span>
          </button>
        </div>

        {/* Right: Functional Settings & Talkback Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className={`btn btn-sm ${voiceState.talkbackEnabled ? 'btn-primary' : 'jarvis-hud-pill'}`}
            onClick={handleToggleTalkback}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11,
              fontWeight: 800,
              padding: '5px 10px',
              borderRadius: 8,
              background: voiceState.talkbackEnabled ? '#10b981' : undefined,
              borderColor: voiceState.talkbackEnabled ? '#10b981' : undefined
            }}
          >
            <Radio size={13} />
            <span>Talkback: {voiceState.talkbackEnabled ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => setShowVoiceSettings(true)}
            style={{ color: '#38bdf8' }}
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
            background: 'radial-gradient(circle at 50% 35%, rgba(15, 23, 42, 0.7), rgba(6, 8, 16, 0.96))',
            border: '1px solid rgba(56, 189, 248, 0.2)',
            borderRadius: 20,
            padding: '16px 20px',
            position: 'relative',
            overflow: 'hidden'
          }}
        >
          {/* Subtle Radial Glow Backlight */}
          <div style={{
            position: 'absolute',
            top: '25%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: 480,
            height: 480,
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(0, 240, 255, 0.12) 0%, rgba(2, 132, 199, 0.04) 50%, transparent 75%)',
            pointerEvents: 'none',
            zIndex: 0
          }} />

          {/* Top Floating Telemetry Badges (Keen & Minimal) */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            flexWrap: 'wrap',
            zIndex: 1
          }}>
            <div className="jarvis-badge">
              <CheckSquare size={13} color="#00f0ff" />
              <span>DIRECTIVES: {completedTasks.length}/{todayTasks.length} ({taskCompletionRate}%)</span>
            </div>
            <div className="jarvis-badge">
              <Timer size={13} color="#a855f7" />
              <span>FOCUS: {todayFocusMinutes}m</span>
            </div>
            <div className="jarvis-badge">
              <Droplets size={13} color="#0ea5e9" />
              <span>WATER: {waterGlassesToday}/8</span>
            </div>
            <div className="jarvis-badge">
              <Zap size={13} color="#10b981" />
              <span>LATENCY: ~12ms RAPID</span>
            </div>
          </div>

          {/* CENTER STAGE: 3D Holographic Neural Sphere (Pure Electric Blue) */}
          <div style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '8px 0',
            zIndex: 1
          }}>
            <JarvisHologramSphere
              voiceState={voiceState}
              isThinking={ai.loading || ai.isStreaming}
              onCoreClick={handleCoreClick}
              size={340}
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
            {visualizerHeights.map((h, idx) => (
              <div
                key={idx}
                style={{
                  flex: 1,
                  height: `${h}%`,
                  background: voiceState.isSpeaking
                    ? 'linear-gradient(to top, #00f0ff, #818cf8)'
                    : voiceState.isListening
                      ? 'linear-gradient(to top, #00f0ff, #38bdf8)'
                      : 'linear-gradient(to top, #0284c7, #38bdf8)',
                  borderRadius: 2,
                  boxShadow: (voiceState.isSpeaking || voiceState.isListening) ? '0 0 8px #00f0ff' : 'none',
                  transition: 'height 0.08s ease'
                }}
              />
            ))}
          </div>

          {/* FLOATING ONE-TOUCH COMMAND CHIPS */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            overflowX: 'auto',
            width: '100%',
            maxWidth: 820,
            padding: '4px 0',
            scrollbarWidth: 'none',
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
              const Icon = cmd.icon;
              return (
                <button
                  key={idx}
                  type="button"
                  className="jarvis-chip"
                  onClick={() => ai.sendMessage(cmd.prompt)}
                  disabled={ai.loading || ai.isStreaming}
                >
                  <Icon size={13} color="#00f0ff" />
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
                  background: 'rgba(0, 0, 0, 0.65)',
                  border: voiceState.isListening 
                    ? '1.5px solid #00f0ff' 
                    : '1px solid rgba(56, 189, 248, 0.35)',
                  borderRadius: 14,
                  padding: '12px 42px 12px 42px',
                  color: '#ffffff',
                  fontSize: 13,
                  fontWeight: 600,
                  outline: 'none',
                  boxShadow: voiceState.isListening 
                    ? '0 0 18px rgba(0, 240, 255, 0.45), inset 0 2px 4px rgba(0,0,0,0.5)' 
                    : 'inset 0 2px 4px rgba(0,0,0,0.5)',
                  transition: 'all 0.2s ease'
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
                  color: voiceState.isListening ? '#00f0ff' : 'rgba(255, 255, 255, 0.45)',
                  filter: voiceState.isListening ? 'drop-shadow(0 0 6px #00f0ff)' : 'none'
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
                    color: 'rgba(255, 255, 255, 0.4)',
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
                borderRadius: 14,
                padding: '0 20px',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 800,
                fontSize: 13,
                background: 'linear-gradient(135deg, #0284c7, #00f0ff)',
                border: 'none',
                boxShadow: '0 0 16px rgba(0, 240, 255, 0.45)',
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
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.2 }}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}
        >
          {/* Holographic Mode Return Bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 14px',
            background: 'rgba(0, 240, 255, 0.05)',
            border: '1px solid rgba(0, 240, 255, 0.25)',
            borderRadius: 12,
            marginBottom: 10
          }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 6 }}>
              <MessageSquare size={14} />
              <span>Conversational Chat Stream Mode</span>
            </div>
            <button
              type="button"
              className="btn btn-xs jarvis-hud-pill"
              onClick={() => setViewMode('hud')}
              style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 800 }}
            >
              <Compass size={12} />
              <span>Return to JARVIS HUD</span>
            </button>
          </div>

          <div style={{ flex: 1, minHeight: 0 }}>
            <AIChat ai={ai} />
          </div>
        </motion.div>
      )}

      {/* 4. VIEW MODE 3: CHARTS & SYSTEM TELEMETRY */}
      {viewMode === 'charts' && (
        <motion.div
          key="charts-view"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.2 }}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}
        >
          {/* Charts Top Return Bar */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '8px 14px',
            background: 'rgba(0, 240, 255, 0.05)',
            border: '1px solid rgba(0, 240, 255, 0.25)',
            borderRadius: 12
          }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 6 }}>
              <BarChart2 size={14} />
              <span>Productivity & Velocity Telemetry</span>
            </div>
            <button
              type="button"
              className="btn btn-xs jarvis-hud-pill"
              onClick={() => setViewMode('hud')}
              style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 800 }}
            >
              <Compass size={12} />
              <span>Return to JARVIS HUD</span>
            </button>
          </div>

          {/* Quick Metrics KPI Pods */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div style={{ background: 'rgba(6, 8, 16, 0.8)', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 14, padding: 14 }}>
              <div style={{ color: '#38bdf8', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckSquare size={13} />
                <span>TASK COMPLETION RATE</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 900, color: '#ffffff', marginTop: 4 }}>
                {taskCompletionRate}%
              </div>
              <div style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.5)', marginTop: 2 }}>
                {completedTasks.length} done of {todayTasks.length} planned today
              </div>
            </div>

            <div style={{ background: 'rgba(6, 8, 16, 0.8)', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 14, padding: 14 }}>
              <div style={{ color: '#a855f7', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Timer size={13} />
                <span>DEEP FOCUS MINUTES</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 900, color: '#ffffff', marginTop: 4 }}>
                {todayFocusMinutes} <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255, 255, 255, 0.5)' }}>min</span>
              </div>
              <div style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.5)', marginTop: 2 }}>
                Active Pomodoro productivity sessions
              </div>
            </div>

            <div style={{ background: 'rgba(6, 8, 16, 0.8)', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 14, padding: 14 }}>
              <div style={{ color: '#10b981', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Flame size={13} />
                <span>HABIT CONSISTENCY</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 900, color: '#ffffff', marginTop: 4 }}>
                {(store.habits || []).length} <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255, 255, 255, 0.5)' }}>habits</span>
              </div>
              <div style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.5)', marginTop: 2 }}>
                Active tracked atomic routines
              </div>
            </div>

            <div style={{ background: 'rgba(6, 8, 16, 0.8)', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 14, padding: 14 }}>
              <div style={{ color: '#0ea5e9', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Droplets size={13} />
                <span>HYDRATION & VITALS</span>
              </div>
              <div style={{ fontSize: 26, fontWeight: 900, color: '#ffffff', marginTop: 4 }}>
                {waterGlassesToday} / 8 <span style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255, 255, 255, 0.5)' }}>glasses</span>
              </div>
              <div style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.5)', marginTop: 2 }}>
                {Math.round((waterGlassesToday / 8) * 100)}% daily target achieved
              </div>
            </div>
          </div>

          {/* Visual Charts: 7-Day Velocity AreaChart & Focus Minutes */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, flex: 1, minHeight: 300 }}>
            <div style={{ background: 'rgba(6, 8, 16, 0.8)', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: 13, fontWeight: 900, color: '#38bdf8', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <TrendingUp size={14} />
                <span>7-Day Task Completion Velocity</span>
              </div>
              <div style={{ flex: 1, minHeight: 200 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={weeklyAnalyticsData}>
                    <defs>
                      <linearGradient id="jarvisTaskGlow" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#00f0ff" stopOpacity={0.6}/>
                        <stop offset="95%" stopColor="#00f0ff" stopOpacity={0.0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="date" stroke="rgba(255,255,255,0.5)" fontSize={11} />
                    <YAxis stroke="rgba(255,255,255,0.5)" fontSize={11} />
                    <Tooltip contentStyle={{ background: '#0a0d18', borderColor: '#00f0ff', borderRadius: 8, color: '#fff' }} />
                    <Area type="monotone" dataKey="completed" stroke="#00f0ff" strokeWidth={2} fillOpacity={1} fill="url(#jarvisTaskGlow)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div style={{ background: 'rgba(6, 8, 16, 0.8)', border: '1px solid rgba(56, 189, 248, 0.2)', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: 13, fontWeight: 900, color: '#a855f7', marginBottom: 12, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Timer size={14} />
                <span>7-Day Deep Focus Time (Minutes)</span>
              </div>
              <div style={{ flex: 1, minHeight: 200 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyAnalyticsData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="date" stroke="rgba(255,255,255,0.5)" fontSize={11} />
                    <YAxis stroke="rgba(255,255,255,0.5)" fontSize={11} />
                    <Tooltip contentStyle={{ background: '#0a0d18', borderColor: '#a855f7', borderRadius: 8, color: '#fff' }} />
                    <Bar dataKey="focusMinutes" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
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
