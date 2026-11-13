import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Bot, Sparkles, CheckSquare, Dumbbell, Utensils, Timer, Droplets, Calendar, 
  FileText, Repeat, Mic, MicOff, Radio, Settings, Volume2, Square,
  Activity, Cpu, Zap, BarChart2, MessageSquare, ArrowRight, Compass,
  ShieldCheck, Terminal, Flame, TrendingUp, RefreshCw, Layers, Send, CheckCircle2,
  X, CornerDownLeft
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

  // Subscribe to voice state updates and hook message dispatch
  useEffect(() => {
    const unsubState = voiceManager.subscribe((snapshot) => {
      setVoiceState(snapshot);
    });

    const unsubMsg = voiceManager.onMessage((transcript) => {
      if (sendMessageRef.current && transcript && transcript.trim()) {
        sendMessageRef.current(transcript.trim());
      }
    });

    voiceManager.onMessageReady = (transcript) => {
      if (sendMessageRef.current && transcript && transcript.trim()) {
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

  // Dynamic Audio Visualizer Animation Loop
  useEffect(() => {
    let animId;
    const updateVisualizer = () => {
      const isSpeaking = voiceState.isSpeaking;
      const isListening = voiceState.isListening;
      const isThinking = ai.loading || ai.isStreaming;

      setVisualizerHeights(prev => prev.map((_, i) => {
        if (isSpeaking) {
          // Dynamic lively speech wave
          const base = Math.sin(Date.now() / 150 + i * 0.4) * 35 + 55;
          return Math.max(15, Math.min(100, base + (Math.random() * 20 - 10)));
        } else if (isListening) {
          // Energetic pulse when listening to user
          const base = Math.cos(Date.now() / 120 + i * 0.5) * 28 + 45;
          return Math.max(12, Math.min(90, base + (Math.random() * 15)));
        } else if (isThinking) {
          // Rolling ripple wave during thinking
          const wave = Math.sin(Date.now() / 180 + i * 0.3) * 20 + 35;
          return Math.max(10, Math.min(75, wave));
        } else {
          // Ambient breathing idle state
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
  
  const topPendingTask = todayTasks.find(t => !t.completed);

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

  // Active or last assistant message for live HUD transcription
  const lastAssistantMessage = [...(ai.messages || [])]
    .reverse()
    .find(m => m.role === 'assistant');

  const handleToggleTalkback = () => {
    voiceManager.toggleTalkback();
  };

  const handleStartListening = () => {
    if (voiceState.isListening) {
      const text = (voiceState.interimTranscript || voiceState.currentTranscript || '').trim();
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
      const text = (voiceState.interimTranscript || voiceState.currentTranscript || '').trim();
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

    // If input text is present, send it
    if (hudInputText.trim()) {
      const text = hudInputText.trim();
      setHudInputText('');
      ai.sendMessage(text);
      return;
    }

    // If speech was captured while listening, commit and send it!
    if (voiceState.interimTranscript && voiceState.interimTranscript.trim()) {
      voiceManager.commitCurrentSpeech();
    }
  };

  return (
    <div className="jarvis-control-module" style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 14,
      height: '100%',
      minHeight: 'calc(100vh - 100px)',
      position: 'relative'
    }}>
      {/* HUD Embedded CSS for Holographic Glow and Keyframe Animations */}
      <style>{`
        @keyframes jarvisRingRotateCw {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @keyframes jarvisRingRotateCcw {
          from { transform: rotate(360deg); }
          to { transform: rotate(0deg); }
        }
        @keyframes jarvisPulseCore {
          0%, 100% { transform: scale(1); opacity: 0.92; filter: drop-shadow(0 0 15px rgba(0, 240, 255, 0.6)); }
          50% { transform: scale(1.05); opacity: 1; filter: drop-shadow(0 0 28px rgba(0, 240, 255, 0.95)); }
        }
        @keyframes jarvisRadarSweep {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        .jarvis-hud-glow-btn {
          position: relative;
          background: rgba(0, 240, 255, 0.08);
          border: 1px solid rgba(0, 240, 255, 0.35);
          color: #38bdf8;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .jarvis-hud-glow-btn:hover {
          background: rgba(0, 240, 255, 0.18);
          border-color: #00f0ff;
          color: #ffffff;
          box-shadow: 0 0 16px rgba(0, 240, 255, 0.4);
          transform: translateY(-1px);
        }
        .jarvis-hud-active-btn {
          background: linear-gradient(135deg, rgba(0, 240, 255, 0.25), rgba(99, 102, 241, 0.3));
          border-color: #00f0ff !important;
          color: #ffffff !important;
          box-shadow: 0 0 14px rgba(0, 240, 255, 0.5);
        }
        .jarvis-hud-card {
          background: radial-gradient(circle at 50% 0%, rgba(15, 23, 42, 0.8), rgba(6, 8, 16, 0.95));
          border: 1px solid rgba(56, 189, 248, 0.2);
          border-radius: 18px;
          backdrop-filter: blur(16px);
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.05);
        }
        .jarvis-hud-card:hover {
          border-color: rgba(56, 189, 248, 0.35);
        }
        @media (max-width: 1100px) {
          .jarvis-hud-main-grid {
            grid-template-columns: 1fr !important;
          }
          .jarvis-header-bar {
            flex-direction: column !important;
            align-items: stretch !important;
          }
        }
      `}</style>

      {/* TOP CONTROL BAR: Stark Holographic Header & Central Mode Switcher */}
      <motion.div
        className="jarvis-hud-card jarvis-header-bar"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          padding: '12px 18px',
          zIndex: 10
        }}
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        {/* Left: JARVIS Identity & Holographic Arc Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 260 }}>
          <div 
            onClick={handleCoreClick}
            style={{
              width: 42,
              height: 42,
              borderRadius: '50%',
              background: 'radial-gradient(circle, #00f0ff 0%, #0369a1 60%, #021428 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: voiceState.isSpeaking 
                ? '0 0 25px #00f0ff, inset 0 0 10px #ffffff' 
                : '0 0 15px rgba(0, 240, 255, 0.4)',
              cursor: 'pointer',
              border: '2px solid rgba(255, 255, 255, 0.4)',
              position: 'relative',
              flexShrink: 0
            }}
          >
            <div style={{
              width: 14,
              height: 14,
              borderRadius: '50%',
              background: '#ffffff',
              boxShadow: '0 0 10px #ffffff',
              animation: 'jarvisPulseCore 2.5s infinite ease-in-out'
            }} />
          </div>
          <div>
            <div style={{ fontSize: 16, fontWeight: 900, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 8, letterSpacing: 0.5 }}>
              <span>J.A.R.V.I.S. INTERFACE</span>
              <span style={{
                fontSize: 9,
                fontWeight: 800,
                padding: '2px 7px',
                borderRadius: 4,
                background: 'rgba(0, 240, 255, 0.15)',
                color: '#38bdf8',
                border: '1px solid rgba(0, 240, 255, 0.3)',
                letterSpacing: 0.8
              }}>
                MARK VII • HUD
              </span>
            </div>
            <div style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.55)', display: 'flex', alignItems: 'center', gap: 6, marginTop: 2 }}>
              <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', background: '#10b981' }} />
              Autonomous Neural Bus • Rapid Conversational Voice Engine
            </div>
          </div>
        </div>

        {/* Center: Dedicated Mode Switcher (Holographic HUD vs Chat Stream vs System Charts) */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          background: 'rgba(0, 0, 0, 0.45)',
          padding: 4,
          borderRadius: 12,
          border: '1px solid rgba(56, 189, 248, 0.25)',
          flexShrink: 0
        }}>
          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'hud' ? 'jarvis-hud-active-btn' : 'jarvis-hud-glow-btn'}`}
            onClick={() => setViewMode('hud')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              fontWeight: 800,
              padding: '6px 12px',
              borderRadius: 8
            }}
          >
            <Compass size={14} />
            <span>Holographic HUD</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'chat' ? 'jarvis-hud-active-btn' : 'jarvis-hud-glow-btn'}`}
            onClick={() => setViewMode('chat')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              fontWeight: 800,
              padding: '6px 12px',
              borderRadius: 8
            }}
          >
            <MessageSquare size={14} />
            <span>Chat Stream</span>
          </button>

          <button
            type="button"
            className={`btn btn-sm ${viewMode === 'charts' ? 'jarvis-hud-active-btn' : 'jarvis-hud-glow-btn'}`}
            onClick={() => setViewMode('charts')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12,
              fontWeight: 800,
              padding: '6px 12px',
              borderRadius: 8
            }}
          >
            <BarChart2 size={14} />
            <span>Charts & Telemetry</span>
          </button>
        </div>

        {/* Right: Functional Voice Controls, Barge-In & Settings */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'nowrap', flexShrink: 0 }}>
          {/* Live Voice Input Trigger */}
          <button
            type="button"
            className={`btn btn-sm ${voiceState.isListening ? 'btn-danger' : 'jarvis-hud-glow-btn'}`}
            onClick={handleStartListening}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontWeight: 800,
              padding: '6px 12px',
              borderRadius: 8,
              boxShadow: voiceState.isListening ? '0 0 14px rgba(239, 68, 68, 0.6)' : undefined
            }}
          >
            {voiceState.isListening ? <MicOff size={14} /> : <Mic size={14} />}
            <span>{voiceState.isListening ? 'Listening…' : 'Voice Input'}</span>
          </button>

          {/* Dedicated Talkback Continuous Loop Button */}
          <button
            type="button"
            className={`btn btn-sm ${voiceState.talkbackEnabled ? 'btn-primary' : 'jarvis-hud-glow-btn'}`}
            onClick={handleToggleTalkback}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              fontWeight: 700,
              padding: '6px 12px',
              borderRadius: 8,
              background: voiceState.talkbackEnabled ? '#10b981' : undefined,
              borderColor: voiceState.talkbackEnabled ? '#10b981' : undefined,
              boxShadow: voiceState.talkbackEnabled ? '0 0 12px rgba(16, 185, 129, 0.4)' : undefined
            }}
          >
            <Radio size={14} />
            <span>Talkback: {voiceState.talkbackEnabled ? 'ON' : 'OFF'}</span>
          </button>

          {/* Barge-In / Stop Speaking Trigger */}
          {voiceState.isSpeaking && (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => voiceManager.stopSpeaking()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                fontWeight: 800,
                padding: '6px 12px',
                borderRadius: 8,
                boxShadow: '0 0 15px rgba(239, 68, 68, 0.8)'
              }}
            >
              <Square size={13} fill="currentColor" />
              <span>Stop / Interrupt</span>
            </button>
          )}

          {/* Voice Engine Settings */}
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

      {/* VIEW MODE 1: HOLOGRAPHIC JARVIS HUD */}
      {viewMode === 'hud' && (
        <motion.div
          key="hud-view"
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.98 }}
          transition={{ duration: 0.25 }}
          className="jarvis-hud-main-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(260px, 310px) 1fr minmax(260px, 310px)',
            gap: 16,
            flex: 1,
            minHeight: 0
          }}
        >
          {/* LEFT TELEMETRY POD: System Protocols & OS Vitals */}
          <div className="jarvis-hud-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(56, 189, 248, 0.2)', paddingBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 900, color: '#38bdf8', letterSpacing: 0.8 }}>
                <Activity size={15} />
                <span>SYSTEM TELEMETRY</span>
              </div>
              <span style={{ fontSize: 10, color: '#10b981', fontWeight: 800 }}>LIVE SYNC</span>
            </div>

            {/* Protocol 1: Daily Mission Progress */}
            <div style={{
              background: 'rgba(0, 240, 255, 0.04)',
              border: '1px solid rgba(0, 240, 255, 0.15)',
              borderRadius: 12,
              padding: 12
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, fontSize: 12 }}>
                <span style={{ color: 'rgba(255, 255, 255, 0.7)', fontWeight: 700 }}>Daily Directives</span>
                <span style={{ color: '#00f0ff', fontWeight: 900 }}>{completedTasks.length} / {todayTasks.length}</span>
              </div>
              <div style={{
                height: 8,
                background: 'rgba(255, 255, 255, 0.08)',
                borderRadius: 4,
                overflow: 'hidden',
                position: 'relative'
              }}>
                <div style={{
                  height: '100%',
                  width: `${taskCompletionRate}%`,
                  background: 'linear-gradient(90deg, #0284c7, #00f0ff)',
                  boxShadow: '0 0 10px #00f0ff',
                  transition: 'width 0.4s ease'
                }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, fontSize: 10, color: 'rgba(255, 255, 255, 0.45)' }}>
                <span>Completion Velocity</span>
                <span>{taskCompletionRate}%</span>
              </div>
            </div>

            {/* Protocol 2: Focus & Bio Metrics */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <div style={{
                background: 'rgba(99, 102, 241, 0.08)',
                border: '1px solid rgba(99, 102, 241, 0.25)',
                borderRadius: 12,
                padding: '12px 10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#a5b4fc', fontSize: 11, fontWeight: 700 }}>
                  <Timer size={13} />
                  <span>Deep Focus</span>
                </div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#ffffff', marginTop: 4 }}>
                  {todayFocusMinutes} <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255, 255, 255, 0.5)' }}>min</span>
                </div>
              </div>

              <div style={{
                background: 'rgba(56, 189, 248, 0.08)',
                border: '1px solid rgba(56, 189, 248, 0.25)',
                borderRadius: 12,
                padding: '12px 10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#7dd3fc', fontSize: 11, fontWeight: 700 }}>
                  <Droplets size={13} />
                  <span>Hydration</span>
                </div>
                <div style={{ fontSize: 18, fontWeight: 900, color: '#ffffff', marginTop: 4 }}>
                  {waterGlassesToday} <span style={{ fontSize: 11, fontWeight: 600, color: 'rgba(255, 255, 255, 0.5)' }}>/ 8 gl</span>
                </div>
              </div>
            </div>

            {/* Protocol 3: Neural Diagnostics */}
            <div style={{
              background: 'rgba(0, 0, 0, 0.35)',
              border: '1px solid rgba(255, 255, 255, 0.08)',
              borderRadius: 12,
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              fontSize: 11
            }}>
              <div style={{ color: '#38bdf8', fontWeight: 800, letterSpacing: 0.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Cpu size={13} />
                <span>NEURAL ENGINE STATUS</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(255, 255, 255, 0.65)' }}>
                <span>Core Provider</span>
                <span style={{ color: '#ffffff', fontWeight: 700 }}>
                  {ai.status?.activeProvider === 'gemini' ? 'Gemini 3.5' : 'Deterministic OS'}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(255, 255, 255, 0.65)' }}>
                <span>Voice Latency</span>
                <span style={{ color: '#10b981', fontWeight: 700 }}>~12ms Rapid Bus</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'rgba(255, 255, 255, 0.65)' }}>
                <span>Continuous Loop</span>
                <span style={{ color: voiceState.talkbackEnabled ? '#10b981' : 'rgba(255, 255, 255, 0.4)', fontWeight: 700 }}>
                  {voiceState.talkbackEnabled ? 'Active' : 'Standby'}
                </span>
              </div>
            </div>

            {/* Fast Mode Return Buttons inside Pod */}
            <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <button
                type="button"
                className="btn btn-sm jarvis-hud-glow-btn"
                onClick={() => setViewMode('chat')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  fontWeight: 800,
                  padding: '9px 12px',
                  borderRadius: 10
                }}
              >
                <MessageSquare size={14} />
                <span>Open Full Chat Stream</span>
              </button>

              <button
                type="button"
                className="btn btn-sm jarvis-hud-glow-btn"
                onClick={() => setViewMode('charts')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  fontWeight: 800,
                  padding: '9px 12px',
                  borderRadius: 10
                }}
              >
                <BarChart2 size={14} />
                <span>View Performance Charts</span>
              </button>
            </div>
          </div>

          {/* CENTER POD: The Authentic Stark Holographic Arc Reactor Core */}
          <div className="jarvis-hud-card" style={{
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'relative',
            overflow: 'hidden'
          }}>
            {/* Holographic Radar Sweep & Background Grid */}
            <div style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              background: 'radial-gradient(circle at 50% 40%, rgba(0, 240, 255, 0.08) 0%, transparent 65%)',
              zIndex: 0
            }} />

            {/* THE HOLOGRAPHIC ARC REACTOR UNIT */}
            <div style={{
              position: 'relative',
              width: 270,
              height: 270,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '6px 0',
              zIndex: 1
            }}>
              {/* Outer Rotating Segmented HUD Ring (Clockwise) */}
              <div style={{
                position: 'absolute',
                width: 260,
                height: 260,
                borderRadius: '50%',
                border: '2px dashed rgba(0, 240, 255, 0.35)',
                animation: 'jarvisRingRotateCw 35s linear infinite',
                pointerEvents: 'none'
              }} />

              {/* Mid Orbital Ring with Tick Marks (Counter-Clockwise) */}
              <div style={{
                position: 'absolute',
                width: 215,
                height: 215,
                borderRadius: '50%',
                border: '1px solid rgba(56, 189, 248, 0.45)',
                borderTopColor: 'transparent',
                borderBottomColor: 'transparent',
                animation: 'jarvisRingRotateCcw 22s linear infinite',
                boxShadow: '0 0 20px rgba(0, 240, 255, 0.2)',
                pointerEvents: 'none'
              }} />

              {/* Radar Sweep Beam */}
              <div style={{
                position: 'absolute',
                width: 195,
                height: 195,
                borderRadius: '50%',
                background: 'conic-gradient(from 0deg, rgba(0, 240, 255, 0.2) 0deg, transparent 60deg, transparent 360deg)',
                animation: 'jarvisRadarSweep 6s linear infinite',
                pointerEvents: 'none'
              }} />

              {/* Inner Pulsing Core / Tactile Interaction Button (No ugly browser tooltip) */}
              <motion.div
                onClick={handleCoreClick}
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.96 }}
                style={{
                  width: 145,
                  height: 145,
                  borderRadius: '50%',
                  background: voiceState.isSpeaking
                    ? 'radial-gradient(circle, #00f0ff 0%, #0284c7 50%, #032b4b 100%)'
                    : voiceState.isListening
                      ? 'radial-gradient(circle, #f59e0b 0%, #d97706 50%, #451a03 100%)'
                      : ai.loading || ai.isStreaming
                        ? 'radial-gradient(circle, #a855f7 0%, #7c3aed 50%, #2e1065 100%)'
                        : 'radial-gradient(circle, #38bdf8 0%, #0284c7 45%, #071e3d 100%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  border: '3px solid rgba(255, 255, 255, 0.7)',
                  boxShadow: voiceState.isSpeaking
                    ? '0 0 50px #00f0ff, inset 0 0 25px #ffffff'
                    : voiceState.isListening
                      ? '0 0 45px #f59e0b, inset 0 0 20px #ffffff'
                      : '0 0 35px rgba(0, 240, 255, 0.5), inset 0 0 15px rgba(255, 255, 255, 0.4)',
                  position: 'relative',
                  userSelect: 'none',
                  animation: 'jarvisPulseCore 3s infinite ease-in-out'
                }}
              >
                {/* Arc Reactor Center Graphic */}
                <div style={{
                  width: 52,
                  height: 52,
                  borderRadius: '50%',
                  background: 'rgba(255, 255, 255, 0.95)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#0369a1',
                  boxShadow: '0 0 20px #ffffff'
                }}>
                  {voiceState.isSpeaking ? (
                    <Volume2 size={24} color="#0284c7" />
                  ) : voiceState.isListening ? (
                    <Mic size={24} color="#d97706" />
                  ) : ai.loading || ai.isStreaming ? (
                    <RefreshCw size={22} color="#7c3aed" className="animate-spin" />
                  ) : (
                    <Bot size={24} color="#0284c7" />
                  )}
                </div>

                <div style={{
                  marginTop: 8,
                  fontSize: 10,
                  fontWeight: 900,
                  letterSpacing: 1.1,
                  color: '#ffffff',
                  textShadow: '0 0 8px rgba(0, 0, 0, 0.8)'
                }}>
                  {voiceState.isSpeaking 
                    ? 'CLICK TO STOP' 
                    : voiceState.isListening 
                      ? (voiceState.interimTranscript ? 'CLICK TO SEND' : 'LISTENING') 
                      : ai.loading || ai.isStreaming 
                        ? 'PROCESSING' 
                        : 'CLICK TO SPEAK'}
                </div>
              </motion.div>
            </div>

            {/* LIVE AUDIO FREQUENCY WAVEFORM VISUALIZER */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
              width: '100%',
              maxWidth: 420,
              height: 40,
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
                        ? 'linear-gradient(to top, #f59e0b, #ef4444)'
                        : 'linear-gradient(to top, #0284c7, #38bdf8)',
                    borderRadius: 2,
                    boxShadow: voiceState.isSpeaking ? '0 0 8px #00f0ff' : 'none',
                    transition: 'height 0.08s ease'
                  }}
                />
              ))}
            </div>

            {/* LIVE HOLOGRAPHIC SUBTITLES / CAPTION SCREEN */}
            <div style={{
              width: '100%',
              maxWidth: 620,
              background: 'rgba(0, 0, 0, 0.65)',
              border: '1px solid rgba(0, 240, 255, 0.25)',
              borderRadius: 14,
              padding: '12px 16px',
              minHeight: 78,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              zIndex: 1,
              marginTop: 8
            }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 10,
                color: '#38bdf8',
                fontWeight: 800,
                letterSpacing: 0.8,
                marginBottom: 4
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: voiceState.isListening ? '#f59e0b' : voiceState.isSpeaking ? '#00f0ff' : '#10b981',
                    boxShadow: voiceState.isListening ? '0 0 8px #f59e0b' : 'none'
                  }} />
                  <span>
                    {voiceState.isListening 
                      ? '⚡ LIVE USER VOICE STREAM' 
                      : voiceState.isSpeaking 
                        ? '🔊 JARVIS VOCAL TRANSMISSION' 
                        : '📡 HUD TRANSMISSION TAPE'}
                  </span>
                </div>
                <span style={{ color: 'rgba(255, 255, 255, 0.45)', fontSize: 10 }}>
                  {voiceState.isListening 
                    ? (voiceState.interimTranscript ? 'Pause to auto-send' : 'Listening...') 
                    : voiceState.isSpeaking 
                      ? 'AUDIO ACTIVE' 
                      : 'READY'}
                </span>
              </div>

              <div style={{
                fontSize: 13,
                fontWeight: 600,
                color: '#f8fafc',
                lineHeight: 1.5,
                maxHeight: 70,
                overflowY: 'auto',
                wordBreak: 'break-word',
                whiteSpace: 'pre-wrap'
              }}>
                {voiceState.isListening ? (
                  <span style={{ color: '#fbbf24', fontStyle: 'italic' }}>
                    "{voiceState.interimTranscript || 'Listening to your speech directive...'}"
                  </span>
                ) : ai.isStreaming ? (
                  <span style={{ color: '#38bdf8' }}>
                    {ai.streamingContent || 'Synthesizing response...'}
                  </span>
                ) : lastAssistantMessage ? (
                  <span>
                    {lastAssistantMessage.content?.length > 180 
                      ? `${lastAssistantMessage.content.slice(0, 180)}…` 
                      : lastAssistantMessage.content}
                  </span>
                ) : (
                  <span style={{ color: 'rgba(255, 255, 255, 0.5)' }}>
                    "All systems nominal. Standing by for verbal or text directive, sir."
                  </span>
                )}
              </div>

              {/* Direct Speech Action Row when speech is captured */}
              {voiceState.isListening && voiceState.interimTranscript && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  marginTop: 8,
                  paddingTop: 8,
                  borderTop: '1px solid rgba(0, 240, 255, 0.2)'
                }}>
                  <span style={{ fontSize: 11, color: '#38bdf8', fontWeight: 700 }}>
                    Speech captured • Auto-sending on pause
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-xs btn-primary"
                      onClick={() => voiceManager.commitCurrentSpeech()}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 5,
                        fontWeight: 800,
                        background: 'linear-gradient(135deg, #0284c7, #00f0ff)',
                        border: 'none',
                        boxShadow: '0 0 10px rgba(0, 240, 255, 0.5)',
                        borderRadius: 6,
                        padding: '4px 10px'
                      }}
                    >
                      <Send size={11} />
                      <span>Execute Now</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-xs btn-secondary"
                      onClick={() => voiceManager.stopListening(false)}
                      style={{ borderRadius: 6, padding: '4px 8px', fontSize: 11 }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* DIRECT HUD PROMPT INPUT BAR */}
            <form
              onSubmit={handleSendHudInput}
              style={{
                width: '100%',
                maxWidth: 620,
                display: 'flex',
                gap: 8,
                marginTop: 10,
                zIndex: 1
              }}
            >
              <div style={{ position: 'relative', flex: 1 }}>
                <input
                  type="text"
                  value={hudInputText}
                  onChange={(e) => setHudInputText(e.target.value)}
                  placeholder={voiceState.interimTranscript ? `Voice input: "${voiceState.interimTranscript}"` : "Enter verbal or written directive for JARVIS..."}
                  style={{
                    width: '100%',
                    background: 'rgba(0, 0, 0, 0.5)',
                    border: '1px solid rgba(56, 189, 248, 0.35)',
                    borderRadius: 12,
                    padding: '10px 14px',
                    color: '#ffffff',
                    fontSize: 13,
                    outline: 'none',
                    boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.4)'
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={(!hudInputText.trim() && !voiceState.interimTranscript) || ai.loading || ai.isStreaming}
                className="btn btn-primary"
                style={{
                  borderRadius: 12,
                  padding: '0 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontWeight: 800,
                  background: 'linear-gradient(135deg, #0284c7, #00f0ff)',
                  border: 'none',
                  boxShadow: '0 0 15px rgba(0, 240, 255, 0.4)',
                  flexShrink: 0
                }}
              >
                <Send size={15} />
                <span>Execute</span>
              </button>
            </form>
          </div>

          {/* RIGHT TACTICAL POD: Active Directives & Instant Holographic Chips */}
          <div className="jarvis-hud-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(56, 189, 248, 0.2)', paddingBottom: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 900, color: '#38bdf8', letterSpacing: 0.8 }}>
                <Terminal size={15} />
                <span>TACTICAL DIRECTIVES</span>
              </div>
              <span style={{ fontSize: 10, color: '#38bdf8', fontWeight: 800 }}>READY</span>
            </div>

            {/* Directive 1: Primary Mission Focus */}
            <div style={{
              background: 'rgba(0, 240, 255, 0.04)',
              border: '1px solid rgba(0, 240, 255, 0.15)',
              borderRadius: 12,
              padding: 12
            }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'rgba(255, 255, 255, 0.5)', letterSpacing: 0.6, marginBottom: 6 }}>
                PRIMARY ACTIVE TARGET
              </div>
              {topPendingTask ? (
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
                  <CheckCircle2 size={16} color="#38bdf8" style={{ marginTop: 2, flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#ffffff' }}>
                      {topPendingTask.title}
                    </div>
                    {topPendingTask.category && (
                      <div style={{ fontSize: 11, color: '#38bdf8', marginTop: 2 }}>
                        Sector: {topPendingTask.category}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: '#10b981', fontWeight: 700 }}>
                  ✓ All daily tactical operations completed.
                </div>
              )}
            </div>

            {/* Quick Command Directives with internal clean scrolling */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1, minHeight: 0 }}>
              <div style={{ fontSize: 10, fontWeight: 800, color: 'rgba(255, 255, 255, 0.5)', letterSpacing: 0.6 }}>
                INSTANT VOICE PROTOCOLS
              </div>

              <div style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                overflowY: 'auto',
                maxHeight: 'calc(100vh - 410px)',
                minHeight: 200,
                paddingRight: 4,
                scrollbarWidth: 'none'
              }}>
                {[
                  { label: 'Status Briefing', icon: Activity, prompt: 'Give me a concise status briefing of today\'s tasks and schedule' },
                  { label: 'Plan My Day', icon: Calendar, prompt: 'Plan my entire day with focus blocks and workouts' },
                  { label: 'Next Task Priority', icon: CheckSquare, prompt: 'What is the highest priority task I should work on right now?' },
                  { label: 'Start 25m Focus', icon: Timer, prompt: 'Start a 25-minute focus session' },
                  { label: 'Log 2 Glasses Water', icon: Droplets, prompt: 'Log 2 glasses of water for today' },
                  { label: 'Workout Schedule', icon: Dumbbell, prompt: 'Show my workout schedule and recent sessions' },
                  { label: 'Nutrition Check', icon: Utensils, prompt: 'Review my calories and protein intake for today' }
                ].map((cmd, idx) => {
                  const Icon = cmd.icon;
                  return (
                    <button
                      key={idx}
                      type="button"
                      className="btn btn-sm jarvis-hud-glow-btn"
                      onClick={() => ai.sendMessage(cmd.prompt)}
                      disabled={ai.loading || ai.isStreaming}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '8px 12px',
                        borderRadius: 10,
                        fontSize: 12,
                        fontWeight: 700
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <Icon size={14} color="#00f0ff" />
                        <span>{cmd.label}</span>
                      </div>
                      <ArrowRight size={12} style={{ opacity: 0.6 }} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </motion.div>
      )}

      {/* VIEW MODE 2: CONVERSATIONAL CHAT STREAM */}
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
            marginBottom: 12
          }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8', display: 'flex', alignItems: 'center', gap: 6 }}>
              <MessageSquare size={14} />
              <span>Full Conversational Stream Mode Active</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-xs jarvis-hud-glow-btn"
                onClick={() => setViewMode('hud')}
                style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 800 }}
              >
                <Compass size={12} />
                <span>Return to Holographic HUD</span>
              </button>
              <button
                type="button"
                className="btn btn-xs jarvis-hud-glow-btn"
                onClick={() => setViewMode('charts')}
                style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 800 }}
              >
                <BarChart2 size={12} />
                <span>Switch to Charts</span>
              </button>
            </div>
          </div>

          <div style={{ flex: 1, minHeight: 0 }}>
            <AIChat ai={ai} />
          </div>
        </motion.div>
      )}

      {/* VIEW MODE 3: CHARTS & SYSTEM TELEMETRY */}
      {viewMode === 'charts' && (
        <motion.div
          key="charts-view"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.2 }}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0 }}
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
              <span>JARVIS Autonomous Productivity & Performance Telemetry</span>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-xs jarvis-hud-glow-btn"
                onClick={() => setViewMode('hud')}
                style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 800 }}
              >
                <Compass size={12} />
                <span>Return to Holographic HUD</span>
              </button>
              <button
                type="button"
                className="btn btn-xs jarvis-hud-glow-btn"
                onClick={() => setViewMode('chat')}
                style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 800 }}
              >
                <MessageSquare size={12} />
                <span>Open Chat Stream</span>
              </button>
            </div>
          </div>

          {/* Quick Metrics KPI Pods */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
            <div className="jarvis-hud-card" style={{ padding: 16 }}>
              <div style={{ color: '#38bdf8', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                <CheckSquare size={14} />
                <span>TASK COMPLETION RATE</span>
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#ffffff', marginTop: 6 }}>
                {taskCompletionRate}%
              </div>
              <div style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.5)', marginTop: 2 }}>
                {completedTasks.length} done of {todayTasks.length} planned today
              </div>
            </div>

            <div className="jarvis-hud-card" style={{ padding: 16 }}>
              <div style={{ color: '#a855f7', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Timer size={14} />
                <span>DEEP FOCUS MINUTES</span>
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#ffffff', marginTop: 6 }}>
                {todayFocusMinutes} <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255, 255, 255, 0.5)' }}>min</span>
              </div>
              <div style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.5)', marginTop: 2 }}>
                Active Pomodoro productivity sessions
              </div>
            </div>

            <div className="jarvis-hud-card" style={{ padding: 16 }}>
              <div style={{ color: '#10b981', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Flame size={14} />
                <span>HABIT CONSISTENCY</span>
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#ffffff', marginTop: 6 }}>
                {(store.habits || []).length} <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255, 255, 255, 0.5)' }}>habits</span>
              </div>
              <div style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.5)', marginTop: 2 }}>
                Active tracked atomic routines
              </div>
            </div>

            <div className="jarvis-hud-card" style={{ padding: 16 }}>
              <div style={{ color: '#0ea5e9', fontSize: 11, fontWeight: 800, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Droplets size={14} />
                <span>HYDRATION & VITALS</span>
              </div>
              <div style={{ fontSize: 28, fontWeight: 900, color: '#ffffff', marginTop: 6 }}>
                {waterGlassesToday} / 8 <span style={{ fontSize: 14, fontWeight: 600, color: 'rgba(255, 255, 255, 0.5)' }}>glasses</span>
              </div>
              <div style={{ fontSize: 11, color: 'rgba(255, 255, 255, 0.5)', marginTop: 2 }}>
                {Math.round((waterGlassesToday / 8) * 100)}% daily target achieved
              </div>
            </div>
          </div>

          {/* Visual Charts: 7-Day Velocity AreaChart & Focus Minutes */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, flex: 1, minHeight: 320 }}>
            <div className="jarvis-hud-card" style={{ padding: 18, display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: 13, fontWeight: 900, color: '#38bdf8', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                <TrendingUp size={15} />
                <span>7-Day Task Completion Velocity</span>
              </div>
              <div style={{ flex: 1, minHeight: 220 }}>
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
                    <Tooltip 
                      contentStyle={{ background: '#0a0d18', borderColor: '#00f0ff', borderRadius: 8, color: '#fff' }} 
                    />
                    <Area 
                      type="monotone" 
                      dataKey="completed" 
                      stroke="#00f0ff" 
                      strokeWidth={2}
                      fillOpacity={1} 
                      fill="url(#jarvisTaskGlow)" 
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="jarvis-hud-card" style={{ padding: 18, display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: 13, fontWeight: 900, color: '#a855f7', marginBottom: 14, display: 'flex', alignItems: 'center', gap: 6 }}>
                <Timer size={15} />
                <span>7-Day Deep Focus Time (Minutes)</span>
              </div>
              <div style={{ flex: 1, minHeight: 220 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={weeklyAnalyticsData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" />
                    <XAxis dataKey="date" stroke="rgba(255,255,255,0.5)" fontSize={11} />
                    <YAxis stroke="rgba(255,255,255,0.5)" fontSize={11} />
                    <Tooltip 
                      contentStyle={{ background: '#0a0d18', borderColor: '#a855f7', borderRadius: 8, color: '#fff' }} 
                    />
                    <Bar 
                      dataKey="focusMinutes" 
                      fill="#8b5cf6" 
                      radius={[4, 4, 0, 0]} 
                    />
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