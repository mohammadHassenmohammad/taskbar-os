import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Plus,
  Trash2,
  Sparkles,
  RefreshCw,
  AlertCircle,
  Square,
  MessageSquare,
  Edit2,
  Search,
  Check,
  X,
  Mic, MicOff, Volume2, VolumeX,
  Compass, Archive, Shield, Zap, ChevronLeft, ChevronRight
} from 'lucide-react';
import AIMessage from './AIMessage';
import { voiceManager, VOICE_STATES } from '../voice/voiceStateManager';
import { indicParlerTTS } from '../voice/tts/indicParlerProvider';
import { ContextualSpeechCorrector } from '../voice/contextualCorrector';
import { useStore } from '../../store/useStore';

const SUGGESTED_PROMPTS = [
  'Status briefing of today\'s tasks and schedule',
  'Plan my entire day with focus blocks and workouts',
  'What is the highest priority task I should work on right now?',
  'Review my calories and protein intake for today',
  'Show my workout schedule and recent sessions',
  'Log 2 glasses of water for today'
];

export default function AIChat({ ai, onReturnToHud }) {
  const {
    messages,
    loading,
    isStreaming,
    streamingContent,
    error,
    conversations,
    activeConvId,
    contextBadges,
    switchConversation,
    createNewConversation,
    deleteConversation,
    renameConversation,
    clearConversation,
    stopGeneration,
    sendMessage,
    regenerateLastResponse,
    approveAction
  } = ai;

  const [inputText, setInputText] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingConvId, setEditingConvId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const messagesEndRef = useRef(null);

  // Sync with Voice State Machine
  const voiceSettings = useStore(state => state.voiceSettings);
  const updateVoiceSettings = useStore(state => state.updateVoiceSettings || state.setVoiceSettings);
  const [voiceState, setVoiceState] = useState(() => voiceManager.getSnapshot());

  const voiceActive = (voiceSettings?.voiceOutputEnabled ?? voiceSettings?.voiceEnabled ?? true);

  const sendMessageRef = useRef(sendMessage);
  useEffect(() => {
    sendMessageRef.current = sendMessage;
  }, [sendMessage]);

  useEffect(() => {
    const unsubVoice = voiceManager.subscribe(snapshot => {
      setVoiceState(snapshot);
      if (snapshot.isListening) {
        setInputText(snapshot.interimTranscript || '');
      }
    });

    const unsubMsg = voiceManager.onMessage((transcript) => {
      if (transcript && transcript.trim() && sendMessageRef.current) {
        const textToSend = transcript.trim();
        setInputText('');
        voiceManager.clearTranscripts();
        sendMessageRef.current(textToSend);
      }
    });

    return () => {
      unsubVoice();
      unsubMsg();
    };
  }, []);

  // Ensure textbox is cleared immediately when sending starts
  useEffect(() => {
    if (loading || isStreaming) {
      setInputText('');
    }
  }, [loading, isStreaming]);

  const isListening = voiceState.isListening;
  const isSpeaking = voiceState.isSpeaking;

  const toggleListening = () => {
    if (isListening) {
      voiceManager.stopListening();
    } else {
      setInputText('');
      voiceManager.startListening();
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, streamingContent, loading]);

  const handleSubmit = (e) => {
    e?.preventDefault();
    const textToSend = inputText.trim();
    if (!textToSend || loading || isStreaming) return;
    try {
      indicParlerTTS.getAudioContext()?.resume().catch(() => {});
    } catch (_e) {}
    setInputText('');
    voiceManager.clearTranscripts();
    sendMessage(textToSend);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const handleStartRename = (conv) => {
    setEditingConvId(conv.id);
    setEditingTitle(conv.title);
  };

  const handleSaveRename = (convId) => {
    if (editingTitle.trim()) {
      renameConversation(convId, editingTitle.trim());
    }
    setEditingConvId(null);
  };

  const filteredConversations = (conversations || []).filter(c => 
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div style={{
      display: 'flex',
      flex: 1,
      height: '100%',
      minHeight: 0,
      background: 'radial-gradient(circle at 50% 25%, rgba(15, 23, 42, 0.75), rgba(6, 8, 16, 0.98))',
      borderRadius: 18,
      border: '1px solid rgba(56, 189, 248, 0.25)',
      overflow: 'hidden',
      position: 'relative',
      boxSizing: 'border-box'
    }}>
      {/* 1. COLLAPSIBLE CONVERSATIONS ARCHIVES DRAWER */}
      <div style={{
        width: sidebarOpen ? 250 : 0,
        minWidth: sidebarOpen ? 250 : 0,
        maxWidth: 250,
        borderRight: sidebarOpen ? '1px solid rgba(56, 189, 248, 0.2)' : 'none',
        background: 'rgba(3, 7, 18, 0.85)',
        backdropFilter: 'blur(16px)',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        zIndex: 10,
        flexShrink: 0,
        height: '100%',
        minHeight: 0,
        transition: 'all 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        overflow: 'hidden'
      }}>
        {/* Drawer Header */}
        <div style={{
          padding: '12px 14px',
          borderBottom: '1px solid rgba(56, 189, 248, 0.15)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexShrink: 0
        }}>
          <button
            type="button"
            onClick={() => createNewConversation()}
            style={{
              width: '100%',
              fontSize: 12,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              padding: '7px 12px',
              borderRadius: 8,
              background: 'linear-gradient(135deg, rgba(0, 240, 255, 0.2), rgba(2, 132, 199, 0.35))',
              border: '1px solid #00f0ff',
              color: '#ffffff',
              boxShadow: '0 0 12px rgba(0, 240, 255, 0.3)',
              cursor: 'pointer'
            }}
          >
            <Plus size={14} />
            <span>New Transmission</span>
          </button>
        </div>

        {/* Conversation Search */}
        <div style={{ padding: '8px 12px', flexShrink: 0 }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: 'rgba(0, 0, 0, 0.5)',
            border: '1px solid rgba(56, 189, 248, 0.25)',
            borderRadius: 8,
            padding: '5px 8px'
          }}>
            <Search size={12} color="#38bdf8" />
            <input
              type="text"
              placeholder="Search mission logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#ffffff',
                fontSize: 11,
                outline: 'none',
                width: '100%'
              }}
            />
          </div>
        </div>

        {/* Conversations List */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '4px 8px' }}>
          {filteredConversations.length === 0 ? (
            <div style={{ padding: '20px 12px', textAlign: 'center', fontSize: 11, color: 'rgba(255, 255, 255, 0.4)' }}>
              No mission archives.
            </div>
          ) : (
            filteredConversations.map(conv => {
              const isActive = conv.id === activeConvId;
              const isEditing = editingConvId === conv.id;

              return (
                <div
                  key={conv.id}
                  onClick={() => !isEditing && switchConversation(conv.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    margin: '3px 0',
                    borderRadius: 8,
                    background: isActive ? 'linear-gradient(135deg, rgba(0, 240, 255, 0.15), rgba(2, 132, 199, 0.2))' : 'transparent',
                    border: isActive ? '1px solid #00f0ff' : '1px solid transparent',
                    boxShadow: isActive ? '0 0 10px rgba(0, 240, 255, 0.25)' : 'none',
                    cursor: 'pointer',
                    transition: 'all 0.15s'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                    <MessageSquare size={13} color={isActive ? '#00f0ff' : 'rgba(255, 255, 255, 0.4)'} />
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onBlur={() => handleSaveRename(conv.id)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSaveRename(conv.id)}
                        autoFocus
                        style={{
                          background: '#060a14',
                          border: '1px solid #00f0ff',
                          borderRadius: 4,
                          color: '#ffffff',
                          fontSize: 11,
                          padding: '1px 4px',
                          width: '100%',
                          outline: 'none'
                        }}
                      />
                    ) : (
                      <span style={{
                        fontSize: 12,
                        fontWeight: isActive ? 800 : 500,
                        color: isActive ? '#ffffff' : 'rgba(255, 255, 255, 0.7)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {conv.title}
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    {!isEditing && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-icon btn-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleStartRename(conv);
                        }}
                        style={{ padding: 2, color: 'rgba(255, 255, 255, 0.4)' }}
                        title="Rename"
                      >
                        <Edit2 size={11} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-xs text-danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteConversation(conv.id);
                      }}
                      style={{ padding: 2 }}
                      title="Delete"
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 2. MAIN STARK CONVERSATIONAL STREAM ARENA */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, height: '100%', minHeight: 0 }}>
        {/* Header Bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          borderBottom: '1px solid rgba(56, 189, 248, 0.18)',
          background: 'rgba(6, 10, 22, 0.85)',
          flexWrap: 'wrap',
          gap: 10,
          flexShrink: 0
        }}>
          {/* Left: JARVIS Arc Core & Context Indicators */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              background: 'radial-gradient(circle, #00f0ff 0%, #0369a1 70%, #021428 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: voiceState.isSpeaking ? '0 0 16px #00f0ff' : '0 0 10px rgba(0, 240, 255, 0.5)',
              border: '1.5px solid rgba(255, 255, 255, 0.6)',
              flexShrink: 0
            }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#ffffff', boxShadow: '0 0 6px #ffffff' }} />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h3 style={{ fontSize: 14, fontWeight: 900, color: '#ffffff', margin: 0, letterSpacing: 0.5 }}>
                  J.A.R.V.I.S. INTELLIGENCE STREAM
                </h3>
                <span style={{
                  fontSize: 10,
                  fontWeight: 800,
                  color: '#00f0ff',
                  background: 'rgba(0, 240, 255, 0.12)',
                  border: '1px solid rgba(0, 240, 255, 0.3)',
                  padding: '1px 6px',
                  borderRadius: 4,
                  letterSpacing: 0.5
                }}>
                  MARK VII
                </span>
              </div>

              {/* Context Indicator Badges */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10, color: 'rgba(148, 163, 184, 0.7)', fontWeight: 700 }}>Telemetry:</span>
                {contextBadges.map((b, i) => (
                  <span
                    key={i}
                    style={{
                      fontSize: 10,
                      fontWeight: 700,
                      padding: '1px 6px',
                      borderRadius: 4,
                      background: b.active ? 'rgba(0, 240, 255, 0.08)' : 'rgba(255, 255, 255, 0.03)',
                      border: b.active ? '1px solid rgba(0, 240, 255, 0.25)' : '1px solid rgba(255, 255, 255, 0.06)',
                      color: b.active ? '#38bdf8' : 'rgba(255, 255, 255, 0.4)'
                    }}
                  >
                    {b.label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right Header Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {/* Toggle Archives Sidebar Button */}
            <button
              type="button"
              className="btn btn-xs"
              onClick={() => setSidebarOpen(prev => !prev)}
              style={{
                fontSize: 11,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                background: sidebarOpen ? 'rgba(0, 240, 255, 0.18)' : 'rgba(0, 0, 0, 0.4)',
                border: sidebarOpen ? '1px solid #00f0ff' : '1px solid rgba(56, 189, 248, 0.25)',
                color: sidebarOpen ? '#00f0ff' : 'rgba(255, 255, 255, 0.8)',
                boxShadow: sidebarOpen ? '0 0 10px rgba(0, 240, 255, 0.3)' : 'none',
                borderRadius: 8,
                padding: '4px 9px'
              }}
              title={sidebarOpen ? "Hide Transmission Archives" : "Show Transmission Archives"}
            >
              <Archive size={12} />
              <span>Archives ({conversations?.length || 0})</span>
            </button>

            {isSpeaking && (
              <button
                type="button"
                className="btn btn-xs"
                onClick={() => voiceManager.stopSpeaking()}
                style={{
                  fontSize: 11,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  background: 'rgba(239, 68, 68, 0.2)',
                  color: '#ef4444',
                  border: '1px solid rgba(239, 68, 68, 0.4)',
                  animation: 'pulse 1.2s infinite',
                  borderRadius: 8
                }}
                title="Silence JARVIS voice output"
              >
                <VolumeX size={12} />
                <span>Silence</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-xs"
              onClick={() => {
                const nextVal = !voiceActive;
                if (typeof updateVoiceSettings === 'function') {
                  updateVoiceSettings({ voiceOutputEnabled: nextVal, voiceEnabled: nextVal });
                }
                voiceManager.setVoiceOutput(nextVal);
              }}
              title={voiceActive ? 'Mute JARVIS voice response' : 'Enable JARVIS voice response'}
              style={{
                fontSize: 11,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                background: voiceActive ? 'rgba(0, 240, 255, 0.1)' : 'rgba(0, 0, 0, 0.4)',
                border: voiceActive ? '1px solid rgba(0, 240, 255, 0.35)' : '1px solid rgba(255, 255, 255, 0.1)',
                color: voiceActive ? '#00f0ff' : 'rgba(255, 255, 255, 0.4)',
                borderRadius: 8,
                padding: '4px 9px'
              }}
            >
              {voiceActive ? <Volume2 size={12} /> : <VolumeX size={12} />}
              <span>{voiceActive ? 'Voice: ON' : 'Muted'}</span>
            </button>

            {isStreaming && (
              <button
                type="button"
                className="btn btn-danger btn-xs"
                onClick={stopGeneration}
                style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, borderRadius: 8 }}
              >
                <Square size={11} fill="currentColor" />
                <span>Abort</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={regenerateLastResponse}
              disabled={messages.length === 0 || loading || isStreaming}
              title="Regenerate last transmission"
              style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, color: 'rgba(255, 255, 255, 0.7)', borderRadius: 8 }}
            >
              <RefreshCw size={12} className={loading ? 'spin' : ''} />
              <span>Retry</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={clearConversation}
              disabled={messages.length === 0}
              style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4, color: 'rgba(255, 255, 255, 0.5)', borderRadius: 8 }}
              title="Purge current stream"
            >
              <Trash2 size={12} />
              <span>Clear</span>
            </button>

            {onReturnToHud && (
              <button
                type="button"
                className="btn btn-xs"
                onClick={onReturnToHud}
                style={{
                  fontSize: 11,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  background: 'linear-gradient(135deg, rgba(0, 240, 255, 0.2), rgba(2, 132, 199, 0.35))',
                  border: '1px solid #00f0ff',
                  color: '#ffffff',
                  boxShadow: '0 0 12px rgba(0, 240, 255, 0.35)',
                  borderRadius: 8,
                  padding: '4px 10px',
                  cursor: 'pointer'
                }}
              >
                <Compass size={12} />
                <span>Return to HUD</span>
              </button>
            )}
          </div>
        </div>

        {/* Message Feed Area */}
        <div style={{
          flex: 1,
          overflowY: 'auto',
          padding: '16px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          minHeight: 0
        }}>
          {messages.length === 0 && !streamingContent ? (
            <div style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: '20px'
            }}>
              <div style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: 'radial-gradient(circle, #00f0ff 0%, #0369a1 70%, #021428 100%)',
                boxShadow: '0 0 20px rgba(0, 240, 255, 0.6)',
                border: '2px solid rgba(255, 255, 255, 0.7)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12
              }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: '#ffffff', boxShadow: '0 0 8px #ffffff' }} />
              </div>

              <h4 style={{ fontSize: 16, fontWeight: 900, color: '#ffffff', margin: '0 0 6px', letterSpacing: 0.5 }}>
                J.A.R.V.I.S. Autonomous Neural Stream
              </h4>
              <p style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.7)', maxWidth: 480, margin: '0 0 20px', lineHeight: 1.5 }}>
                Directives received verbally or in writing are parsed and executed across TaskBar OS with live context of your tasks, habits, workouts, and nutrition.
              </p>

              {/* Suggested Prompts Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                gap: 10,
                width: '100%',
                maxWidth: 640
              }}>
                {SUGGESTED_PROMPTS.map((prompt, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => sendMessage(prompt)}
                    style={{
                      background: 'rgba(6, 12, 24, 0.6)',
                      border: '1px solid rgba(56, 189, 248, 0.25)',
                      borderRadius: 12,
                      padding: '11px 16px',
                      color: '#ffffff',
                      fontSize: 12,
                      fontWeight: 600,
                      textAlign: 'left',
                      cursor: 'pointer',
                      transition: 'all 0.2s ease',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = '#00f0ff';
                      e.currentTarget.style.background = 'rgba(0, 240, 255, 0.12)';
                      e.currentTarget.style.boxShadow = '0 0 14px rgba(0, 240, 255, 0.3)';
                      e.currentTarget.style.transform = 'translateY(-1px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'rgba(56, 189, 248, 0.25)';
                      e.currentTarget.style.background = 'rgba(6, 12, 24, 0.6)';
                      e.currentTarget.style.boxShadow = 'none';
                      e.currentTarget.style.transform = 'none';
                    }}
                  >
                    <span>{prompt}</span>
                    <span style={{ color: '#00f0ff', fontSize: 14 }}>→</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map(msg => (
                <AIMessage
                  key={msg.id}
                  message={msg}
                  onApproveAction={approveAction}
                  onSelectOption={(text) => sendMessage(text)}
                />
              ))}

              {/* Streaming Content Display */}
              {isStreaming && (
                <AIMessage
                  message={{
                    id: 'streaming_active',
                    role: 'assistant',
                    content: streamingContent || 'Processing tactical directive...',
                    timestamp: new Date().toISOString()
                  }}
                />
              )}

              {/* Loading Indicator */}
              {loading && !isStreaming && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: 'rgba(0, 240, 255, 0.08)',
                  border: '1px solid rgba(0, 240, 255, 0.25)',
                  width: 'fit-content',
                  color: '#38bdf8',
                  fontSize: 12,
                  fontWeight: 700
                }}>
                  <RefreshCw size={13} className="spin" color="#00f0ff" />
                  <span>Processing tactical directives via autonomous neural bus...</span>
                </div>
              )}

              {error && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: 10,
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  color: '#ef4444',
                  fontSize: 12,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8
                }}>
                  <AlertCircle size={14} />
                  <span>{error}</span>
                </div>
              )}
            </>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Composer Input Area */}
        <form onSubmit={handleSubmit} style={{
          padding: '12px 18px',
          borderTop: '1px solid rgba(56, 189, 248, 0.2)',
          background: 'rgba(6, 10, 22, 0.9)',
          display: 'flex',
          gap: 10,
          alignItems: 'center',
          flexShrink: 0
        }}>
          <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={isListening ? "Transcribing live voice directive... (auto-sends on pause)" : "Transmit directive to JARVIS... (Shift+Enter for newline)"}
              rows={1}
              disabled={loading || isStreaming}
              style={{
                width: '100%',
                background: isListening ? 'rgba(0, 240, 255, 0.08)' : 'rgba(0, 0, 0, 0.65)',
                border: isListening ? '1.5px solid #00f0ff' : '1px solid rgba(56, 189, 248, 0.35)',
                borderRadius: 12,
                padding: '11px 40px 11px 40px',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 600,
                resize: 'none',
                outline: 'none',
                minHeight: '42px',
                maxHeight: '120px',
                fontFamily: 'inherit',
                transition: 'all 0.2s ease',
                boxShadow: isListening ? '0 0 16px rgba(0, 240, 255, 0.45), inset 0 2px 4px rgba(0,0,0,0.5)' : 'inset 0 2px 4px rgba(0,0,0,0.5)'
              }}
            />

            {/* Left Mic Icon / Indicator */}
            <div 
              onClick={toggleListening}
              style={{
                position: 'absolute',
                left: 14,
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
                color: isListening ? '#00f0ff' : 'rgba(255, 255, 255, 0.45)',
                filter: isListening ? 'drop-shadow(0 0 6px #00f0ff)' : 'none'
              }}
              title={isListening ? 'Listening… click to stop' : 'Voice Input (Click to speak)'}
            >
              {isListening ? <MicOff size={16} /> : <Mic size={16} />}
            </div>

            {/* Right Clear Button if text exists */}
            {inputText && (
              <button
                type="button"
                onClick={() => {
                  setInputText('');
                  if (isListening) {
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

          {isStreaming ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={stopGeneration}
              style={{ height: 42, padding: '0 16px', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 6, fontWeight: 800 }}
              title="Stop generating"
            >
              <Square size={15} fill="currentColor" />
              <span>Abort</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!inputText.trim() || loading}
              style={{
                height: 42,
                padding: '0 20px',
                borderRadius: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontWeight: 800,
                fontSize: 13,
                background: !inputText.trim() || loading 
                  ? 'rgba(255, 255, 255, 0.1)' 
                  : 'linear-gradient(135deg, #0284c7, #00f0ff)',
                color: !inputText.trim() || loading 
                  ? 'rgba(255, 255, 255, 0.3)' 
                  : '#ffffff',
                border: 'none',
                boxShadow: !inputText.trim() || loading 
                  ? 'none' 
                  : '0 0 16px rgba(0, 240, 255, 0.45)',
                cursor: !inputText.trim() || loading ? 'not-allowed' : 'pointer',
                transition: 'all 0.2s ease',
                flexShrink: 0
              }}
            >
              <Send size={15} />
              <span>Execute</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
