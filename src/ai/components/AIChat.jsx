import React, { useState, useRef, useEffect } from 'react';
import { Icon } from '../../components/common/Icon';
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
  Bot,
  Mic, MicOff, Volume2, VolumeX,
  Compass, Archive, Shield, Zap, ChevronLeft, ChevronRight
} from '../../components/common/icons';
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

export default function AIChat({ ai, onReturnToHud, handleVoiceInput = true }) {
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

    const unsubMsg = handleVoiceInput
      ? voiceManager.onMessage((transcript) => {
          if (transcript && transcript.trim() && sendMessageRef.current) {
            const textToSend = transcript.trim();
            setInputText('');
            voiceManager.clearTranscripts();
            sendMessageRef.current(textToSend);
          }
        })
      : () => {};

    return () => {
      unsubVoice();
      unsubMsg();
    };
  }, [handleVoiceInput]);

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
      voiceManager.unlockAudio();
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
      background: 'var(--bg-card)',
      borderRadius: 'var(--radius-xl)',
      border: '1px solid var(--border-subtle)',
      boxShadow: 'var(--shadow-sm)',
      overflow: 'hidden',
      position: 'relative',
      boxSizing: 'border-box'
    }}>
      {/* 1. COLLAPSIBLE CONVERSATIONS ARCHIVES DRAWER */}
      <div style={{
        width: sidebarOpen ? 250 : 0,
        minWidth: sidebarOpen ? 250 : 0,
        maxWidth: 250,
        borderRight: sidebarOpen ? '1px solid var(--border-subtle)' : 'none',
        background: 'var(--bg-surface)',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        zIndex: 10,
        flexShrink: 0,
        height: '100%',
        minHeight: 0,
        transition: 'all var(--transition-base)',
        overflow: 'hidden'
      }}>
        {/* Drawer Header */}
        <div style={{
          padding: '12px 14px',
          borderBottom: '1px solid var(--border-subtle)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexShrink: 0
        }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => createNewConversation()}
            style={{ width: '100%', justifyContent: 'center' }}
          >
            <Plus size={14} />
            <span>New Chat</span>
          </button>
        </div>

        {/* Conversation Search */}
        <div style={{ padding: '8px 12px', flexShrink: 0 }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            background: 'var(--bg-base)',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--radius-md)',
            padding: '5px 8px'
          }}>
            <Search size={12} color="var(--text-muted)" />
            <input
              type="text"
              placeholder="Search chats..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-primary)',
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
            <div style={{ padding: '20px 12px', textAlign: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
              No chats yet.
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
                    borderRadius: 'var(--radius-md)',
                    background: isActive ? 'rgba(var(--accent-primary-rgb), 0.12)' : 'transparent',
                    border: isActive ? '1px solid var(--accent-primary)' : '1px solid transparent',
                    color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
                    cursor: 'pointer',
                    transition: 'all var(--transition-fast)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                    <MessageSquare size={13} color={isActive ? 'var(--accent-primary)' : 'var(--text-muted)'} />
                    {isEditing ? (
                      <input
                        type="text"
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onBlur={() => handleSaveRename(conv.id)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSaveRename(conv.id)}
                        autoFocus
                        style={{
                          background: 'var(--bg-base)',
                          border: '1px solid var(--accent-primary)',
                          borderRadius: 'var(--radius-sm)',
                          color: 'var(--text-primary)',
                          fontSize: 11,
                          padding: '2px 4px',
                          width: '100%',
                          outline: 'none'
                        }}
                      />
                    ) : (
                      <span style={{
                        fontSize: 12,
                        fontWeight: isActive ? 700 : 500,
                        color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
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
                        style={{ padding: 2, color: 'var(--text-muted)' }}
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

      {/* 2. MAIN CONVERSATIONAL STREAM ARENA */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0, height: '100%', minHeight: 0 }}>
        {/* Header Bar */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface)',
          flexWrap: 'wrap',
          gap: 10,
          flexShrink: 0
        }}>
          {/* Left: JARVIS Identity & Context Indicators */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 32,
              height: 32,
              borderRadius: 'var(--radius-md)',
              background: 'rgba(var(--accent-primary-rgb), 0.12)',
              color: 'var(--accent-primary)',
              border: '1px solid rgba(var(--accent-primary-rgb), 0.25)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <Bot size={18} />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h3 style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  JARVIS Conversational Stream
                </h3>
              </div>

              {/* Context Indicator Badges */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 600 }}>Live Context:</span>
                {contextBadges.map((b, i) => (
                  <span
                    key={i}
                    style={{
                      fontSize: 10,
                      fontWeight: 600,
                      padding: '1px 6px',
                      borderRadius: 'var(--radius-sm)',
                      background: b.active ? 'rgba(var(--accent-primary-rgb), 0.1)' : 'var(--bg-hover)',
                      border: b.active ? '1px solid rgba(var(--accent-primary-rgb), 0.25)' : '1px solid var(--border-subtle)',
                      color: b.active ? 'var(--accent-primary)' : 'var(--text-muted)'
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
              className={`btn btn-xs ${sidebarOpen ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setSidebarOpen(prev => !prev)}
              style={{ fontSize: 11, fontWeight: 600, gap: 5 }}
              title={sidebarOpen ? "Hide Chat History" : "Show Chat History"}
            >
              <Archive size={12} />
              <span>Chats ({conversations?.length || 0})</span>
            </button>

            {isSpeaking && (
              <button
                type="button"
                className="btn btn-danger btn-xs"
                onClick={() => voiceManager.stopSpeaking()}
                style={{ fontSize: 11, gap: 4 }}
                title="Silence JARVIS voice output"
              >
                <VolumeX size={12} />
                <span>Silence</span>
              </button>
            )}

            <button
              type="button"
              className={`btn btn-xs ${voiceActive ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => {
                const nextVal = !voiceActive;
                if (typeof updateVoiceSettings === 'function') {
                  updateVoiceSettings({ voiceOutputEnabled: nextVal, voiceEnabled: nextVal });
                }
                voiceManager.setVoiceOutput(nextVal);
              }}
              title={voiceActive ? 'Mute JARVIS voice response' : 'Enable JARVIS voice response'}
              style={{ fontSize: 11, gap: 4 }}
            >
              {voiceActive ? <Volume2 size={12} /> : <VolumeX size={12} />}
              <span>{voiceActive ? 'Voice: ON' : 'Muted'}</span>
            </button>

            {voiceActive && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => {
                  const nextMode = (voiceSettings?.voiceMode || 'neural') === 'neural' ? 'instant' : 'neural';
                  if (typeof updateVoiceSettings === 'function') {
                    updateVoiceSettings({ voiceMode: nextMode });
                  }
                }}
                title={(voiceSettings?.voiceMode || 'neural') === 'neural'
                  ? 'HD Neural voice (expressive, single seamless clip). Click for Instant browser voice.'
                  : 'Instant browser voice (0s wait). Click for HD Neural Gemini voice.'}
                style={{ fontSize: 10.5, fontWeight: 700, padding: '3px 8px' }}
              >
                {(voiceSettings?.voiceMode || 'neural') === 'neural' ? 'HD' : '⚡ Instant'}
              </button>
            )}

            {isStreaming && (
              <button
                type="button"
                className="btn btn-danger btn-xs"
                onClick={stopGeneration}
                style={{ fontSize: 11, gap: 4 }}
              >
                <Square size={11} fill="currentColor" />
                <span>Stop</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={regenerateLastResponse}
              disabled={messages.length === 0 || loading || isStreaming}
              title="Regenerate last response"
              style={{ fontSize: 11, gap: 4 }}
            >
              <RefreshCw size={12} className={loading ? 'spin' : ''} />
              <span>Retry</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={clearConversation}
              disabled={messages.length === 0}
              style={{ fontSize: 11, gap: 4 }}
              title="Clear conversation"
            >
              <Trash2 size={12} />
              <span>Clear</span>
            </button>

            {onReturnToHud && (
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={onReturnToHud}
                style={{ fontSize: 11, fontWeight: 700, gap: 5 }}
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
                borderRadius: 'var(--radius-lg)',
                background: 'rgba(var(--accent-primary-rgb), 0.12)',
                color: 'var(--accent-primary)',
                border: '1px solid rgba(var(--accent-primary-rgb), 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 12
              }}>
                <Sparkles size={22} />
              </div>

              <h4 style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px' }}>
                JARVIS is Online & Ready
              </h4>
              <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', maxWidth: 480, margin: '0 0 20px', lineHeight: 1.5 }}>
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
                    onClick={() => {
                      try { voiceManager.unlockAudio(); } catch {}
                      sendMessage(prompt);
                    }}
                    style={{
                      background: 'var(--bg-surface)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-md)',
                      padding: '12px 16px',
                      color: 'var(--text-primary)',
                      fontSize: 12,
                      fontWeight: 600,
                      textAlign: 'left',
                      cursor: 'pointer',
                      transition: 'all var(--transition-fast)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = 'var(--accent-primary)';
                      e.currentTarget.style.background = 'var(--bg-hover)';
                      e.currentTarget.style.transform = 'translateY(-1px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'var(--border-subtle)';
                      e.currentTarget.style.background = 'var(--bg-surface)';
                      e.currentTarget.style.transform = 'none';
                    }}
                  >
                    <span>{prompt}</span>
                    <span style={{ color: 'var(--accent-primary)', fontSize: 14 }}>→</span>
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
              {isStreaming && streamingContent && (
                <AIMessage
                  message={{
                    id: 'streaming_active',
                    role: 'assistant',
                    content: streamingContent,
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
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(var(--accent-primary-rgb), 0.08)',
                  border: '1px solid rgba(var(--accent-primary-rgb), 0.2)',
                  width: 'fit-content',
                  color: 'var(--accent-primary)',
                  fontSize: 12,
                  fontWeight: 600
                }}>
                  <RefreshCw size={13} className="spin" color="var(--accent-primary)" />
                  <span>Consulting intelligence engine...</span>
                </div>
              )}

              {error && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(239, 68, 68, 0.1)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  color: 'var(--color-danger)',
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
          borderTop: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface)',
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
              placeholder={isListening ? "Listening... speak now (auto-sends on pause)" : "Ask JARVIS anything... (Shift+Enter for newline)"}
              rows={1}
              disabled={loading || isStreaming}
              style={{
                width: '100%',
                background: 'var(--bg-base)',
                border: isListening ? '1.5px solid var(--accent-primary)' : '1px solid var(--border-default)',
                borderRadius: 'var(--radius-md)',
                padding: '11px 40px',
                color: 'var(--text-primary)',
                fontSize: 13,
                fontWeight: 500,
                resize: 'none',
                outline: 'none',
                minHeight: '42px',
                maxHeight: '120px',
                fontFamily: 'inherit',
                transition: 'all var(--transition-fast)',
                boxShadow: isListening ? '0 0 16px rgba(var(--accent-primary-rgb), 0.3)' : 'none'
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
                color: isListening ? 'var(--accent-primary)' : 'var(--text-muted)'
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

          {isStreaming ? (
            <button
              type="button"
              className="btn btn-danger"
              onClick={stopGeneration}
              style={{ height: 42, padding: '0 16px', borderRadius: 'var(--radius-md)', display: 'flex', alignItems: 'center', gap: 6 }}
              title="Stop generating"
            >
              <Square size={15} fill="currentColor" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!inputText.trim() || loading}
              className="btn btn-primary"
              style={{
                height: 42,
                padding: '0 20px',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexShrink: 0
              }}
            >
              <Send size={15} />
              <span>Send</span>
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
