import {
  validateProductivityAnalysis,
  validateHabitAnalysis,
  validateWorkoutAnalysis,
  validateNutritionAnalysis,
  validateDailyPlan,
  validateWeeklyReport,
  validateSuggestion
} from '../schemas/aiSchemas';

/**
 * Frontend AI Client Service
 * Dispatches requests to the secure backend `/api/ai` endpoints with response caching and real-time streaming.
 */
class AIService {
  constructor() {
    this.baseUrl = '/api/ai';
    this._localProvider = null;
    this.getReport = this.getReport.bind(this);
    this.getWeeklyReport = this.getWeeklyReport.bind(this);
  }

  async _getLocalProvider() {
    if (!this._localProvider) {
      const { LocalDeterministicProvider } = await import('../../../server/ai/providers/localProvider.js');
      this._localProvider = new LocalDeterministicProvider();
    }
    return this._localProvider;
  }

  _isStaticHostUnavailable(res) {
    return res.status === 404 || res.status === 405 || res.status === 501;
  }

  _isJsonResponse(res) {
    return (res.headers.get('content-type') || '').includes('application/json');
  }

  async getStatus() {
    try {
      const res = await fetch(`${this.baseUrl}/status`);
      if (!res.ok || !this._isJsonResponse(res)) {
        throw new Error('Status check unavailable');
      }
      return await res.json();
    } catch (err) {
      return {
        activeProvider: 'local_deterministic',
        isCloudConfigured: false,
        offline: true,
        localMode: true,
        error: err.message
      };
    }
  }

  /**
   * Diagnostic live test connection
   */
  async testConnection() {
    try {
      const res = await fetch(`${this.baseUrl}/test-connection`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Connection test failed (${res.status})`);
      }
      return await res.json();
    } catch (err) {
      return {
        success: false,
        connected: false,
        error: err.message
      };
    }
  }

  /**
   * Diagnostic details query
   */
  async getDiagnostics() {
    try {
      const res = await fetch(`${this.baseUrl}/diagnostics`);
      if (!res.ok) throw new Error('Diagnostics check failed');
      return await res.json();
    } catch (err) {
      return {
        success: false,
        connected: false,
        error: err.message
      };
    }
  }

  /**
   * Real-time Server-Sent Events (SSE) streaming chat
   */
  async streamChatMessage({ messages, mode = 'normal', context = {}, preferences = {}, onChunk, onDone, onError, abortSignal }) {
    const payload = { messages, mode, context, preferences };

    const runLocalFallback = async () => {
      const local = await this._getLocalProvider();
      let accumulatedText = '';
      await local.generateStreamResponse(
        messages,
        { mode, context, preferences },
        (chunk) => {
          if (abortSignal?.aborted) return;
          accumulatedText += chunk;
          if (onChunk) onChunk(chunk, accumulatedText);
        }
      );
      if (onDone) onDone(accumulatedText);
      return { text: accumulatedText, provider: 'local_deterministic', isLocalFallback: true };
    };

    try {
      const res = await fetch(`${this.baseUrl}/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: abortSignal
      });

      if (this._isStaticHostUnavailable(res) || (res.ok && (res.headers.get('content-type') || '').includes('text/html'))) {
        return await runLocalFallback();
      }

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `Streaming request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let buffer = '';
      let accumulatedText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (trimmed.startsWith('data: ')) {
            const dataStr = trimmed.slice(6).trim();
            if (dataStr === '[DONE]') {
              continue;
            }
            try {
              const parsed = JSON.parse(dataStr);
              if (parsed.error) {
                throw new Error(parsed.error);
              }
              if (parsed.chunk) {
                accumulatedText += parsed.chunk;
                if (onChunk) onChunk(parsed.chunk, accumulatedText);
              }
            } catch (pErr) {
              if (dataStr !== '[DONE]') {
                // Ignore transient chunks
              }
            }
          }
        }
      }

      if (onDone) onDone(accumulatedText);
      return { text: accumulatedText };
    } catch (err) {
      if (err.name === 'AbortError') {
        if (onDone) onDone('');
        return { aborted: true };
      }
      // Graceful fallback when backend API is offline / unreachable
      if (err instanceof TypeError || /failed to fetch|network/i.test(err.message)) {
        try {
          return await runLocalFallback();
        } catch (fallbackErr) {
          if (onError) onError(fallbackErr);
          throw fallbackErr;
        }
      }
      if (onError) onError(err);
      throw err;
    }
  }

  async sendChatMessage(messages, context = {}, mode = 'normal', preferences = {}) {
    const payload = { messages, context, mode, preferences };
    try {
      const res = await fetch(`${this.baseUrl}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (this._isStaticHostUnavailable(res) || (res.ok && !this._isJsonResponse(res))) {
        const local = await this._getLocalProvider();
        const result = await local.generateResponse(messages, { mode, context, preferences });
        return { text: result.text || result, provider: 'local_deterministic', isLocalFallback: true };
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `AI Chat error (${res.status})`);
      }

      return await res.json();
    } catch (err) {
      if (err instanceof TypeError || /failed to fetch|network/i.test(err.message)) {
        const local = await this._getLocalProvider();
        const result = await local.generateResponse(messages, { mode, context, preferences });
        return { text: result.text || result, provider: 'local_deterministic', isLocalFallback: true };
      }
      throw err;
    }
  }

  async analyze(type, data = {}) {
    let raw;
    try {
      const res = await fetch(`${this.baseUrl}/analyze`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, data })
      });

      if (this._isStaticHostUnavailable(res) || (res.ok && !this._isJsonResponse(res))) {
        const local = await this._getLocalProvider();
        if (type === 'productivity') raw = await local.analyzeProductivity(data);
        else if (type === 'habits') raw = await local.analyzeHabits(data);
        else if (type === 'workouts') raw = await local.analyzeWorkouts(data);
        else if (type === 'nutrition') raw = await local.analyzeNutrition(data);
        else raw = { summary: 'Analysis completed locally.', isLocalFallback: true };
      } else {
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Analysis error (${res.status})`);
        }
        const json = await res.json();
        raw = json.analysis;
      }
    } catch (err) {
      if (err instanceof TypeError || /failed to fetch|network/i.test(err.message)) {
        const local = await this._getLocalProvider();
        if (type === 'productivity') raw = await local.analyzeProductivity(data);
        else if (type === 'habits') raw = await local.analyzeHabits(data);
        else if (type === 'workouts') raw = await local.analyzeWorkouts(data);
        else if (type === 'nutrition') raw = await local.analyzeNutrition(data);
        else raw = { summary: 'Analysis completed locally.', isLocalFallback: true };
      } else {
        throw err;
      }
    }

    switch (type) {
      case 'productivity':
        return validateProductivityAnalysis(raw);
      case 'habits':
        return validateHabitAnalysis(raw);
      case 'workouts':
        return validateWorkoutAnalysis(raw);
      case 'nutrition':
        return validateNutritionAnalysis(raw);
      default:
        return raw;
    }
  }

  /**
   * Generates or retrieves cached daily plan
   */
  async getDailyPlan(context = {}, forceRegenerate = false) {
    const todayStr = context.today || new Date().toISOString().split('T')[0];
    const cacheKey = `taskbar_ai_daily_plan_${todayStr}`;

    if (!forceRegenerate) {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        try {
          return JSON.parse(cached);
        } catch {
          // invalid cache, continue
        }
      }
    }

    const res = await fetch(`${this.baseUrl}/plan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ context })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Daily plan generation error (${res.status})`);
    }

    const json = await res.json();
    const validated = validateDailyPlan(json.plan);
    try {
      localStorage.setItem(cacheKey, JSON.stringify(validated));
    } catch {
      // ignore quota err
    }
    return validated;
  }

  /**
   * Generates periodic (weekly/monthly) intelligence report with 15-min cache
   */
  async getReport(period = 'weekly', data = {}, force = false) {
    const cacheKey = `taskbar_ai_report_${period}`;
    if (!force) {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (Date.now() - parsed.timestamp < 15 * 60 * 1000 && parsed.data) {
            return parsed.data;
          }
        } catch {
          // ignore cache error
        }
      }
    }

    let rawReport;
    try {
      const res = await fetch(`${this.baseUrl}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ period, data })
      });

      if (this._isStaticHostUnavailable(res) || (res.ok && !this._isJsonResponse(res))) {
        const local = await this._getLocalProvider();
        rawReport = await local.generateWeeklyReport({ ...data, period });
      } else {
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || `Report generation error (${res.status})`);
        }
        const json = await res.json();
        rawReport = json.report;
      }
    } catch (err) {
      if (err instanceof TypeError || /failed to fetch|network/i.test(err.message)) {
        const local = await this._getLocalProvider();
        rawReport = await local.generateWeeklyReport({ ...data, period });
      } else {
        throw err;
      }
    }

    const validated = validateWeeklyReport(rawReport);
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ data: validated, timestamp: Date.now() }));
    } catch {
      // ignore quota err
    }
    return validated;
  }

  /**
   * Generates weekly intelligence dossier (alias for backward compatibility)
   */
  async getWeeklyReport(data = {}) {
    return this.getReport('weekly', data, false);
  }

  /**
   * Retrieves proactive recommendations
   */
  async getSuggestions(data = {}) {
    try {
      const res = await fetch(`${this.baseUrl}/suggestions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data })
      });

      if (this._isStaticHostUnavailable(res) || (res.ok && !this._isJsonResponse(res))) {
        const local = await this._getLocalProvider();
        const list = await local.generateSuggestions(data);
        return (Array.isArray(list) ? list : []).map(validateSuggestion);
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Suggestions fetch error (${res.status})`);
      }

      const json = await res.json();
      const list = Array.isArray(json.suggestions) ? json.suggestions : [];
      return list.map(validateSuggestion);
    } catch (err) {
      if (err instanceof TypeError || /failed to fetch|network/i.test(err.message)) {
        const local = await this._getLocalProvider();
        const list = await local.generateSuggestions(data);
        return (Array.isArray(list) ? list : []).map(validateSuggestion);
      }
      throw err;
    }
  }
}

export const aiService = new AIService();
export default aiService;
