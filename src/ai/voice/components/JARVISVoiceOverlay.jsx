import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Mic, MicOff, Square, Send, X, Volume2, Sparkles, 
  AlertCircle, Edit2, Check 
} from 'lucide-react';
import { VOICE_STATES } from '../voiceStateManager.js';

export default function JARVISVoiceOverlay({ 
  voiceState, 
  onSend, 
  onCancel, 
  onStopSpeaking 
}) {
  const { 
    state, 
    interimTranscript, 
    lastDetectedDelivery, 
    errorMessage, 
    talkbackEnabled 
  } = voiceState;

  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState('');
  const [duration, setDuration] = useState(0);

  const isListening = state === VOICE_STATES.LISTENING;
  const isSpeaking = state === VOICE_STATES.SPEAKING || state === VOICE_STATES.GENERATING_AUDIO;
  const isProcessing = state === VOICE_STATES.PROCESSING || state === VOICE_STATES.TRANSCRIBING;

  // Track listening duration
  useEffect(() => {
    let timer = null;
    if (isListening) {
      setDuration(0);
      timer = setInterval(() => setDuration(d => d + 1), 1000);
    } else {
      setDuration(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [isListening]);

  useEffect(() => {
    if (interimTranscript) {
      setEditText(interimTranscript);
    }
  }, [interimTranscript]);

  const formatDuration = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (state === VOICE_STATES.IDLE && !errorMessage) return null;

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8 }}
        style={{
          background: 'rgba(15, 23, 42, 0.95)',
          backdropFilter: 'blur(12px)',
          border: isListening 
            ? '1px solid rgba(239, 68, 68, 0.4)' 
            : isSpeaking 
              ? '1px solid rgba(99, 102, 241, 0.4)' 
              : '1px solid var(--border-subtle)',
          borderRadius: 16,
          padding: '14px 18px',
          boxShadow: isListening 
            ? '0 8px 32px rgba(239, 68, 68, 0.2)' 
            : '0 8px 32px rgba(99, 102, 241, 0.2)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          marginBottom: 14
        }}
      >
        {/* Status Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {/* Visual Pulse / Soundwave */}
            {isListening && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                {[0.4, 0.8, 1.2, 0.6, 1.0].map((delay, idx) => (
                  <motion.div
                    key={idx}
                    animate={{ height: [8, 22, 8] }}
                    transition={{ repeat: Infinity, duration: 1.0, delay: delay * 0.2 }}
                    style={{ width: 3, background: '#ef4444', borderRadius: 2 }}
                  />
                ))}
              </div>
            )}

            {isSpeaking && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                {[0.2, 0.6, 1.0, 0.5, 0.9].map((delay, idx) => (
                  <motion.div
                    key={idx}
                    animate={{ height: [8, 24, 8] }}
                    transition={{ repeat: Infinity, duration: 0.8, delay: delay * 0.2 }}
                    style={{ width: 3, background: 'var(--accent-primary)', borderRadius: 2 }}
                  />
                ))}
              </div>
            )}

            {isProcessing && (
              <div style={{ width: 14, height: 14, borderRadius: '50%', border: '2px solid var(--accent-primary)', borderTopColor: 'transparent', animation: 'spin 0.8s linear infinite' }} />
            )}

            <span style={{
              fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: 0.8,
              color: isListening ? '#ef4444' : isSpeaking ? 'var(--accent-primary)' : 'var(--text-primary)'
            }}>
              {isListening && `Listening… (${formatDuration(duration)})`}
              {state === VOICE_STATES.TRANSCRIBING && 'Transcribing Speech…'}
              {isProcessing && 'JARVIS Processing Request…'}
              {state === VOICE_STATES.GENERATING_AUDIO && 'Synthesizing Indic Parler Speech…'}
              {state === VOICE_STATES.SPEAKING && 'JARVIS Speaking…'}
              {state === VOICE_STATES.RESTARTING_LISTENING && 'Cycling Conversation Loop…'}
            </span>

            {talkbackEnabled && (
              <span style={{ fontSize: 10, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: 'rgba(16,185,129,0.15)', color: '#10b981', border: '1px solid rgba(16,185,129,0.3)' }}>
                Talkback Loop Active
              </span>
            )}
          </div>

          {/* Delivery Style Badge */}
          {lastDetectedDelivery && isSpeaking && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-secondary)' }}>
              <Sparkles size={12} color="var(--accent-primary)" />
              <span style={{ fontWeight: 700, textTransform: 'capitalize' }}>
                Delivery: {lastDetectedDelivery.deliveryStyle?.replace('_', ' ')}
              </span>
            </div>
          )}

          {/* Quick Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {isSpeaking && (
              <button
                className="btn btn-danger btn-sm"
                onClick={onStopSpeaking}
                style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, padding: '4px 10px', fontSize: 11 }}
              >
                <Square size={12} fill="currentColor" />
                <span>Stop Speaking</span>
              </button>
            )}

            {isListening && (
              <button
                className="btn btn-ghost btn-icon btn-sm"
                onClick={onCancel}
                title="Cancel Listening"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Live Transcription Box */}
        {(interimTranscript || isListening) && (
          <div style={{ padding: '10px 14px', background: 'rgba(0,0,0,0.35)', borderRadius: 10, border: '1px solid var(--border-subtle)', minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            {isEditing ? (
              <input
                type="text"
                className="input input-sm"
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    setIsEditing(false);
                    onSend(editText);
                  }
                }}
                autoFocus
                style={{ flex: 1, fontSize: 13 }}
              />
            ) : (
              <div style={{ fontSize: 13, color: interimTranscript ? 'var(--text-primary)' : 'var(--text-muted)', fontStyle: interimTranscript ? 'normal' : 'italic' }}>
                {interimTranscript || 'Speak naturally… JARVIS is transcribing in real-time.'}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {interimTranscript && !isEditing && (
                <button
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={() => setIsEditing(true)}
                  title="Edit Transcription"
                >
                  <Edit2 size={13} />
                </button>
              )}

              {interimTranscript && (
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => onSend(isEditing ? editText : interimTranscript)}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, padding: '4px 10px' }}
                >
                  <Send size={12} />
                  <span>Send</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Error Banner */}
        {errorMessage && (
          <div style={{ padding: '8px 12px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 8, fontSize: 12, color: 'var(--color-danger)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={14} />
            <span>{errorMessage}</span>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  );
}

