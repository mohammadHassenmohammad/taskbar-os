import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { 
  Bot, Sparkles, CheckSquare, Dumbbell, Utensils, Timer, Droplets, Calendar, 
  FileText, Repeat, Mic, Radio, Settings, Volume2, Square 
} from 'lucide-react';
import { useAI } from '../ai/hooks/useAI';
import AIChat from '../ai/components/AIChat';
import AIStatus from '../ai/components/AIStatus';
import JARVISVoiceOverlay from '../ai/voice/components/JARVISVoiceOverlay';
import VoiceSettingsPanel from '../ai/voice/components/VoiceSettingsPanel';
import { voiceManager } from '../ai/voice/voiceStateManager';

export default function Jarvis() {
  const ai = useAI();
  const [voiceState, setVoiceState] = useState(() => voiceManager.getSnapshot());
  const [showVoiceSettings, setShowVoiceSettings] = useState(false);
  const sendMessageRef = useRef(ai.sendMessage);

  useEffect(() => {
    sendMessageRef.current = ai.sendMessage;
  }, [ai.sendMessage]);

  // Subscribe to voice state updates and hook message dispatch
  useEffect(() => {
    const unsubscribe = voiceManager.subscribe((snapshot) => {
      setVoiceState(snapshot);
    });

    voiceManager.onMessageReady = (transcript) => {
      if (sendMessageRef.current) {
        sendMessageRef.current(transcript);
      }
    };

    return () => {
      unsubscribe();
      voiceManager.onMessageReady = null;
    };
  }, []);

  const handleToggleTalkback = () => {
    voiceManager.toggleTalkback();
  };

  const handleStartListening = () => {
    if (voiceState.isListening) {
      voiceManager.stopListening();
    } else {
      voiceManager.startListening();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, height: '100%', minHeight: 'calc(100vh - 120px)' }}>
      {/* JARVIS Control Centre Header */}
      <motion.div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
          padding: '12px 16px',
          background: 'var(--bg-card)',
          borderRadius: 'var(--radius-lg, 16px)',
          border: '1px solid var(--border-subtle)'
        }}
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{
            width: 42,
            height: 42,
            borderRadius: 12,
            background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: 'var(--shadow-glow)',
            fontSize: 20
          }}>
            🤖
          </div>
          <div>
            <div style={{ fontSize: 17, fontWeight: 900, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>JARVIS Autonomous Control Centre</span>
              <span style={{
                fontSize: 10,
                fontWeight: 800,
                padding: '2px 6px',
                borderRadius: 4,
                background: 'rgba(99, 102, 241, 0.15)',
                color: 'var(--accent-primary)',
                letterSpacing: 0.5
              }}>
                CENTRAL ENGINE
              </span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Direct natural-language command & control across Tasks, Habits, Gym, Diet & Focus
            </div>
          </div>
        </div>

        {/* Voice Controls & Live Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {/* Live Microphone Trigger */}
          <button
            className={`btn btn-sm ${voiceState.isListening ? 'btn-danger' : 'btn-primary'}`}
            onClick={handleStartListening}
            style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800 }}
            title={voiceState.isListening ? 'Click to stop listening' : 'Start listening'}
          >
            <Mic size={14} />
            <span>{voiceState.isListening ? 'Listening…' : 'Voice Input'}</span>
          </button>

          {/* Dedicated Talkback Continuous Conversation Button */}
          <button
            className={`btn btn-sm ${voiceState.talkbackEnabled ? 'btn-primary' : 'btn-secondary'}`}
            onClick={handleToggleTalkback}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700,
              background: voiceState.talkbackEnabled ? '#10b981' : undefined,
              borderColor: voiceState.talkbackEnabled ? '#10b981' : undefined
            }}
            title={voiceState.talkbackEnabled ? 'Disable Talkback continuous loop' : 'Enable Talkback hands-free continuous loop'}
          >
            <Radio size={14} />
            <span>Talkback: {voiceState.talkbackEnabled ? 'ON' : 'OFF'}</span>
          </button>

          {/* Barge-In / Stop Speaking Button */}
          {voiceState.isSpeaking && (
            <button
              className="btn btn-danger btn-sm"
              onClick={() => voiceManager.stopSpeaking()}
              style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 700 }}
              title="Stop speaking"
            >
              <Square size={13} fill="currentColor" />
              <span>Stop Speaking</span>
            </button>
          )}

          {/* Voice Settings Gear */}
          <button
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => setShowVoiceSettings(true)}
            title="JARVIS Voice & Kokoro Settings"
            style={{ color: 'var(--text-muted)' }}
          >
            <Settings size={15} />
          </button>

          <AIStatus status={ai.status} />
        </div>
      </motion.div>

      {/* Quick Natural Command Bar */}
      <motion.div
        style={{
          display: 'flex',
          gap: 8,
          overflowX: 'auto',
          paddingBottom: 4,
          scrollbarWidth: 'none'
        }}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.1 }}
      >
        {[
          { label: 'Capture note for today', icon: FileText, prompt: 'Add note "Review quarterly roadmap"' },
          { label: 'Create new routine', icon: Repeat, prompt: 'Create routine "Morning Code Review"' },
          { label: 'Plan my whole day', icon: Calendar, prompt: 'Plan my entire day with focus blocks and workout' },
          { label: 'What should I work on?', icon: CheckSquare, prompt: 'What should I work on today based on my pending tasks?' },
          { label: 'Start 25m Focus', icon: Timer, prompt: 'Start a 25-minute focus session' },
          { label: 'Log 2 glasses of water', icon: Droplets, prompt: 'Log 2 glasses of water for today' },
          { label: 'Show workout schedule', icon: Dumbbell, prompt: 'Show my workout schedule and recent sessions' },
          { label: 'Review today\'s nutrition', icon: Utensils, prompt: 'Review my calories and protein intake for today' }
        ].map((item, idx) => {
          const Icon = item.icon;
          return (
            <button
              key={idx}
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={() => ai.sendMessage(item.prompt)}
              disabled={ai.loading || ai.isStreaming}
              style={{
                fontSize: 11,
                fontWeight: 600,
                padding: '6px 10px',
                borderRadius: 8,
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                whiteSpace: 'nowrap',
                flexShrink: 0
              }}
            >
              <Icon size={12} color="var(--accent-primary)" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </motion.div>

      {/* Voice Activity Overlay (Visible when listening, transcribing, or speaking) */}
      <JARVISVoiceOverlay
        voiceState={voiceState}
        onSend={(text) => {
          voiceManager.stopListening();
          ai.sendMessage(text);
        }}
        onCancel={() => voiceManager.stopListening()}
        onStopSpeaking={() => voiceManager.stopSpeaking()}
      />

      {/* Main Full-Height Conversational Workspace */}
      <div style={{ flex: 1, minHeight: 0 }}>
        <AIChat ai={ai} />
      </div>

      {/* Voice Settings Modal */}
      <VoiceSettingsPanel
        isOpen={showVoiceSettings}
        onClose={() => setShowVoiceSettings(false)}
      />
    </div>
  );
}
