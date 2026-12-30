import { useState, useEffect, useCallback, useRef } from 'react';
import { aiService } from '../services/aiService';
import { prepareFullContext, getContextBadges } from '../services/aiContextService';
import { aiMemoryService } from '../services/aiMemoryService';
import { useStore } from '../../store/useStore';
import toast from 'react-hot-toast';

import { ActionExecutionService } from '../services/actionExecutionService';
import { voiceManager } from '../voice/voiceStateManager';

export function useAI() {
  const store = useStore();
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const [error, setError] = useState(null);
  
  // AbortController + synchronous send lock for preventing duplicate requests
  const abortControllerRef = useRef(null);
  const isSendingRef = useRef(false);

  const appendUniqueMessage = (list, msg) => {
    const safeList = Array.isArray(list) ? list : [];
    if (!msg || !msg.id) return safeList;
    if (safeList.some(m => m && m.id === msg.id)) return safeList;
    return [...safeList, msg];
  };

  // Multi-conversation state
  const [conversations, setConversations] = useState(() => aiMemoryService.getConversations());
  const [activeConvId, setActiveConvId] = useState(() => {
    const saved = aiMemoryService.getActiveConversationId();
    if (saved && aiMemoryService.getConversation(saved)) return saved;
    const list = aiMemoryService.getConversations();
    if (list.length > 0) return list[0].id;
    const initial = aiMemoryService.createConversation('normal', 'Getting Started');
    return initial.id;
  });

  const activeConv = conversations.find(c => c.id === activeConvId) || conversations[0] || null;
  const messages = activeConv ? activeConv.messages || [] : [];
  const currentMode = activeConv ? activeConv.mode || 'normal' : 'normal';

  // Live context badges for header UI
  const contextBadges = getContextBadges(store);

  // Refresh status on mount
  const refreshStatus = useCallback(async () => {
    const s = await aiService.getStatus();
    setStatus(s);
    return s;
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  // Persist conversations whenever activeConv messages/mode changes
  const updateActiveConversation = useCallback((updater) => {
    setConversations(prev => {
      const idx = prev.findIndex(c => c.id === activeConvId);
      if (idx === -1) return prev;
      const updated = updater(prev[idx]);
      const nextList = [...prev];
      nextList[idx] = updated;
      aiMemoryService.saveConversation(updated);
      return nextList;
    });
  }, [activeConvId]);

  // Switch Conversation
  const switchConversation = (id) => {
    if (isStreaming) stopGeneration();
    aiMemoryService.setActiveConversationId(id);
    setActiveConvId(id);
  };

  // Create New Conversation
  const createNewConversation = (mode = 'normal', title = 'New Conversation') => {
    if (isStreaming) stopGeneration();
    const newConv = aiMemoryService.createConversation(mode, title);
    setConversations(aiMemoryService.getConversations());
    setActiveConvId(newConv.id);
    return newConv;
  };

  // Delete Conversation
  const deleteConversation = (id) => {
    aiMemoryService.deleteConversation(id);
    const updated = aiMemoryService.getConversations();
    setConversations(updated);
    if (activeConvId === id) {
      if (updated.length > 0) {
        setActiveConvId(updated[0].id);
      } else {
        const fresh = aiMemoryService.createConversation('normal', 'New Conversation');
        setConversations([fresh]);
        setActiveConvId(fresh.id);
      }
    }
    toast.success('Conversation removed');
  };

  // Rename Conversation
  const renameConversation = (id, newTitle) => {
    aiMemoryService.renameConversation(id, newTitle);
    setConversations(aiMemoryService.getConversations());
  };

  // Change personality mode for active conversation
  const setMode = (newMode) => {
    updateActiveConversation(conv => ({
      ...conv,
      mode: newMode
    }));
  };

  // Clear messages in current conversation
  const clearConversation = () => {
    if (isStreaming) stopGeneration();
    updateActiveConversation(conv => ({
      ...conv,
      messages: []
    }));
    toast.success('Conversation messages cleared');
  };

  // Stop Generation & Interruption
  const stopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    voiceManager.stopSpeaking();
    isSendingRef.current = false;
    setStreamingContent('');
    setIsStreaming(false);
    setLoading(false);
  };

  // Send Message with Real-Time Streaming Speech support
  const sendMessage = async (userText, historyOverride = null) => {
    if (!userText || !userText.trim() || isSendingRef.current || loading || isStreaming) return;
    isSendingRef.current = true;

    // Unlock audio immediately inside user gesture chain so Gemini neural WAV plays reliably
    try { voiceManager.unlockAudio(); } catch {}

    // Interrupt any previous audio or playback immediately
    voiceManager.stopSpeaking();

    const userMsg = {
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      content: userText.trim(),
      timestamp: new Date().toISOString()
    };

    const baseHistory = Array.isArray(historyOverride) ? historyOverride : messages;
    const newHistory = appendUniqueMessage(baseHistory, userMsg);

    // Update local state immediately with user message
    updateActiveConversation(conv => ({
      ...conv,
      messages: historyOverride ? newHistory : appendUniqueMessage(conv.messages, userMsg)
    }));

    setLoading(true);
    setIsStreaming(true);
    setStreamingContent('');
    setError(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      // 1. Direct Autonomous Action Execution (if user commanded a supported action)
      let directExecution = null;
      try {
        directExecution = await ActionExecutionService.detectAndExecuteDirectCommand(userText.trim());
      } catch (execErr) {
        console.warn('[useAI] Pre-execution error:', execErr);
      }

      // Refresh store context so AI has the latest committed data (including just-logged food, tasks, etc.)
      const currentFreshStore = useStore.getState();
      const context = prepareFullContext(currentFreshStore);
      const preferences = aiMemoryService.getPreferences();

      // Check if voice output is active
      const vSettings = currentFreshStore.voiceSettings || {};
      const isVoiceActive = (vSettings.voiceOutputEnabled ?? vSettings.voiceEnabled ?? true) || voiceManager.talkbackEnabled;

      // Start streaming speech session immediately
      if (isVoiceActive) {
        voiceManager.startStreamingSpeech(userText.trim(), vSettings);
      }

      let streamAccumulator = '';
      let streamCompleted = false;

      await aiService.streamChatMessage({
        messages: newHistory,
        mode: currentMode,
        context,
        preferences,
        abortSignal: controller.signal,
        onChunk: (chunk, total) => {
          streamAccumulator = total;
          setStreamingContent(total);

          // Stream token directly to cohesive neural speech buffer
          if (isVoiceActive) {
            voiceManager.feedSpeechToken(chunk, vSettings);
          }
        },
        onDone: async (finalText) => {
          if (streamCompleted) return;
          streamCompleted = true;

          // Complete streaming speech session
          if (isVoiceActive) {
            voiceManager.finishStreamingSpeech(vSettings);
          }

          const contentToSave = (finalText || streamAccumulator || '').trim();
          if (contentToSave) {
            const currentStore = useStore.getState();
            const perms = currentStore.integrationPermissions || {};

            // If autonomous actions enabled and proposal exists in contentToSave, auto-execute if not already done
            if (perms.autonomousActions && !directExecution) {
              const mealMatch = contentToSave.match(/Log meal[:\s]+"([^"]+)"/i) ||
                                contentToSave.match(/Logging\s+([^\n.]+?)\s+to your nutrition tracker/i);
              if (mealMatch) {
                try {
                  await ActionExecutionService.executeAction('log_meal', { description: mealMatch[1].trim() });
                } catch (e) {
                  console.warn('[useAI] Auto-executing meal proposal error:', e);
                }
              }
            }

            const metrics = voiceManager.lastMetrics || null;

            const aiMsg = {
              id: `msg_${Date.now() + 1}_${Math.random().toString(36).slice(2, 6)}`,
              role: 'assistant',
              content: contentToSave,
              timestamp: new Date().toISOString(),
              mode: currentMode,
              directExecution,
              metrics
            };

            updateActiveConversation(conv => ({
              ...conv,
              messages: appendUniqueMessage(conv.messages, aiMsg)
            }));
          }
          setStreamingContent('');
          setIsStreaming(false);
          setLoading(false);
          abortControllerRef.current = null;
          isSendingRef.current = false;
        },
        onError: (err) => {
          if (isVoiceActive) {
            voiceManager.stopSpeaking();
          }
          throw err;
        }
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        // Generation manually stopped
        toast('Generation stopped', { icon: '⏹️' });
      } else {
        console.error('AI Companion Error:', err);
        setError(err.message);
        toast.error(err.message, { icon: '⚠️' });
      }
      setStreamingContent('');
      setIsStreaming(false);
      setLoading(false);
      abortControllerRef.current = null;
      isSendingRef.current = false;
    }
  };

  // Regenerate last response
  const regenerateLastResponse = () => {
    if (messages.length === 0 || isSendingRef.current || loading || isStreaming) return;
    const lastUserIdx = [...messages].map(m => m.role).lastIndexOf('user');
    if (lastUserIdx === -1) return;

    const lastUserMsg = messages[lastUserIdx].content;
    const trimmed = messages.slice(0, lastUserIdx);

    // Pass trimmed history directly so stale state never duplicates messages
    sendMessage(lastUserMsg, trimmed);
  };

  // Action Proposal Approval Workflow (Integrated with Central ActionExecutionService)
  const approveAction = async (action) => {
    try {
      if (!action) return;
      const type = action.type || action.action;
      const payload = action.payload || action;

      const result = await ActionExecutionService.executeAction(type, payload);
      if (result && result.success && result.message) {
        // Append confirmation to chat conversation
        const confirmMsg = {
          id: `msg_${Date.now()}_conf`,
          role: 'assistant',
          content: `✅ **Action Confirmed:** ${result.message}`,
          timestamp: new Date().toISOString()
        };
        updateActiveConversation(conv => ({
          ...conv,
          messages: [...(conv.messages || []), confirmMsg]
        }));
      }
      return result;
    } catch (err) {
      console.error('Failed to execute AI proposal:', err);
      toast.error(err.message || 'Could not apply suggested action');
    }
  };

  return {
    status,
    refreshStatus,
    loading,
    isStreaming,
    streamingContent,
    error,
    conversations,
    activeConvId,
    activeConv,
    messages,
    currentMode,
    contextBadges,
    switchConversation,
    createNewConversation,
    deleteConversation,
    renameConversation,
    setMode,
    clearConversation,
    stopGeneration,
    sendMessage,
    regenerateLastResponse,
    approveAction
  };
}
