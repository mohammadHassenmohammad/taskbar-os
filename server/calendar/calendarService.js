import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleCalendarProvider } from './providers/googleCalendarProvider.js';

const __filename = import.meta?.url ? fileURLToPath(import.meta.url) : '';
const __dirname = __filename ? path.dirname(__filename) : '';
const DATA_DIR = __dirname ? path.resolve(__dirname, '../data') : '';
const AUTH_FILE = DATA_DIR ? path.join(DATA_DIR, 'calendar_auth.json') : '';
const CONFIG_FILE = DATA_DIR ? path.join(DATA_DIR, 'calendar_config.json') : '';
const CACHE_FILE = DATA_DIR ? path.join(DATA_DIR, 'calendar_events_cache.json') : '';

/**
 * TaskBar OS — Authoritative Calendar Service
 * Coordinates external calendar providers, token lifecycles, and synchronization.
 */
export class CalendarService {
  constructor() {
    this.ensureDataDir();
    this.config = this.loadConfig();
    this.tokens = this.loadTokens();
    this.eventsCache = this.loadEventsCache();
    this.lastSync = null;
    this.lastError = null;

    this.googleProvider = new GoogleCalendarProvider(this.config.google || {});
  }

  ensureDataDir() {
    if (!DATA_DIR) return;
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
    } catch (e) {
      console.warn('[CalendarService] Could not create data dir:', e.message);
    }
  }

  loadConfig() {
    try {
      if (CONFIG_FILE && fs.existsSync(CONFIG_FILE)) {
        return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
      }
    } catch (e) {
      console.warn('[CalendarService] Error reading config file:', e.message);
    }
    return {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID || '',
        clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
        defaultTimezone: 'Asia/Kolkata'
      }
    };
  }

  saveConfig(newConfig) {
    this.config = { ...this.config, ...newConfig };
    if (this.config.google) {
      this.googleProvider.setConfig(this.config.google);
    }
    try {
      if (!CONFIG_FILE) return this.config;
      this.ensureDataDir();
      fs.writeFileSync(CONFIG_FILE, JSON.stringify(this.config, null, 2), 'utf8');
    } catch (e) {
      console.error('[CalendarService] Error saving config file:', e.message);
    }
    return this.config;
  }

  loadTokens() {
    try {
      if (AUTH_FILE && fs.existsSync(AUTH_FILE)) {
        return JSON.parse(fs.readFileSync(AUTH_FILE, 'utf8'));
      }
    } catch (e) {
      console.warn('[CalendarService] Error reading auth file:', e.message);
    }
    return null;
  }

  saveTokens(tokens) {
    this.tokens = tokens;
    try {
      if (!AUTH_FILE) return;
      this.ensureDataDir();
      if (tokens) {
        fs.writeFileSync(AUTH_FILE, JSON.stringify(tokens, null, 2), 'utf8');
      } else if (fs.existsSync(AUTH_FILE)) {
        fs.unlinkSync(AUTH_FILE);
      }
    } catch (e) {
      console.error('[CalendarService] Error saving tokens:', e.message);
    }
  }

  loadEventsCache() {
    try {
      if (CACHE_FILE && fs.existsSync(CACHE_FILE)) {
        return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
      }
    } catch (e) {
      console.warn('[CalendarService] Error reading cache file:', e.message);
    }
    return [];
  }

  saveEventsCache(events = []) {
    this.eventsCache = events;
    try {
      if (!CACHE_FILE) return;
      this.ensureDataDir();
      fs.writeFileSync(CACHE_FILE, JSON.stringify(events, null, 2), 'utf8');
    } catch (e) {
      console.error('[CalendarService] Error saving events cache:', e.message);
    }
  }

  /**
   * Return sanitised status for frontend & JARVIS (no credentials exposed)
   */
  getStatus() {
    const isConfigured = this.googleProvider.isConfigured();
    const isConnected = Boolean(this.tokens && this.tokens.accessToken);
    return {
      provider: 'google',
      isConfigured,
      isConnected,
      email: this.tokens?.email || null,
      connectedAt: this.tokens?.connectedAt || null,
      lastSync: this.lastSync,
      lastError: this.lastError,
      cachedEventsCount: (this.eventsCache || []).length,
      defaultTimezone: this.config.google?.defaultTimezone || 'Asia/Kolkata',
      scope: this.tokens?.scope || null
    };
  }

  getAuthUrl(redirectUri) {
    return this.googleProvider.getAuthUrl(redirectUri);
  }

  async handleOAuthCallback(code, redirectUri) {
    try {
      const tokens = await this.googleProvider.exchangeCodeForTokens(code, redirectUri);
      this.saveTokens(tokens);
      this.lastError = null;
      // Auto-trigger sync on successful connection
      await this.syncCalendar();
      return { success: true, email: tokens.email };
    } catch (err) {
      this.lastError = err.message;
      throw err;
    }
  }

  async disconnect() {
    this.saveTokens(null);
    this.saveEventsCache([]);
    this.lastSync = null;
    this.lastError = null;
    return { success: true, disconnected: true };
  }

  async listCalendars() {
    if (!this.tokens) throw new Error('No calendar account connected.');
    return await this.googleProvider.listCalendars(this.tokens, (newTokens) => this.saveTokens(newTokens));
  }

  /**
   * Synchronizes calendar events across a wide temporal window
   */
  async syncCalendar({ daysPast = 45, daysFuture = 45 } = {}) {
    if (!this.tokens) {
      return { success: false, reason: 'NOT_CONNECTED', count: 0, events: [] };
    }

    try {
      const now = Date.now();
      const timeMin = new Date(now - (daysPast * 86400000)).toISOString();
      const timeMax = new Date(now + (daysFuture * 86400000)).toISOString();

      const events = await this.googleProvider.getEvents(
        this.tokens,
        'primary',
        { timeMin, timeMax, maxResults: 500 },
        (newTokens) => this.saveTokens(newTokens)
      );

      this.saveEventsCache(events);
      this.lastSync = new Date().toISOString();
      this.lastError = null;

      return {
        success: true,
        count: events.length,
        lastSync: this.lastSync,
        events
      };
    } catch (err) {
      this.lastError = err.message;
      console.error('[CalendarService] Sync failed:', err.message);
      // Return cached events if available rather than empty
      return {
        success: false,
        error: err.message,
        count: (this.eventsCache || []).length,
        events: this.eventsCache || []
      };
    }
  }

  /**
   * Authoritative event query with date range & local timezone resolution
   */
  async getEvents({ startDate = null, endDate = null, query = '', calendarId = 'primary' } = {}) {
    // If not connected, return empty list with clean status
    if (!this.tokens) {
      return {
        isConnected: false,
        count: 0,
        events: [],
        message: 'Google Calendar is not currently connected.'
      };
    }

    let events = [];

    // Try fresh fetch if online, fallback to cache on error
    try {
      const options = { query };
      if (startDate) {
        options.timeMin = startDate.includes('T') ? startDate : `${startDate}T00:00:00Z`;
      }
      if (endDate) {
        options.timeMax = endDate.includes('T') ? endDate : `${endDate}T23:59:59Z`;
      }

      events = await this.googleProvider.getEvents(
        this.tokens,
        calendarId,
        options,
        (newTokens) => this.saveTokens(newTokens)
      );
    } catch (err) {
      console.warn('[CalendarService] Live fetch failed, using cached events:', err.message);
      events = this.eventsCache || [];
      if (startDate || endDate) {
        events = events.filter(e => {
          const eDate = e.startDate || (e.start ? e.start.split('T')[0] : '');
          if (startDate && eDate < startDate) return false;
          if (endDate && eDate > endDate) return false;
          return true;
        });
      }
      if (query) {
        const q = query.toLowerCase();
        events = events.filter(e => (e.summary && e.summary.toLowerCase().includes(q)) || (e.description && e.description.toLowerCase().includes(q)));
      }
    }

    return {
      isConnected: true,
      count: events.length,
      events
    };
  }

  /**
   * Retrieves events for a specific target day (YYYY-MM-DD)
   */
  async getEventsForDate(dateStr) {
    if (!dateStr) return { isConnected: Boolean(this.tokens), count: 0, events: [] };
    const cleanDate = dateStr.split('T')[0];
    const startDate = `${cleanDate}T00:00:00`;
    const endDate = `${cleanDate}T23:59:59`;
    return await this.getEvents({ startDate, endDate });
  }

  /**
   * Retrieves events for a date interval [startDate, endDate] inclusive
   */
  async getEventsByDateRange(startDate, endDate) {
    const cleanStart = (startDate || '').split('T')[0];
    const cleanEnd = (endDate || '').split('T')[0];
    return await this.getEvents({ startDate: cleanStart, endDate: cleanEnd });
  }

  /**
   * Creates an event
   */
  async createEvent(eventData, calendarId = 'primary') {
    if (!this.tokens) throw new Error('No calendar account connected.');
    const created = await this.googleProvider.createEvent(
      this.tokens,
      calendarId,
      eventData,
      (newTokens) => this.saveTokens(newTokens)
    );

    // Update local cache
    this.eventsCache = [created, ...this.eventsCache];
    this.saveEventsCache(this.eventsCache);
    return created;
  }

  /**
   * Updates an event
   */
  async updateEvent(eventId, eventData, calendarId = 'primary') {
    if (!this.tokens) throw new Error('No calendar account connected.');
    const updated = await this.googleProvider.updateEvent(
      this.tokens,
      calendarId,
      eventId,
      eventData,
      (newTokens) => this.saveTokens(newTokens)
    );

    // Update local cache
    this.eventsCache = this.eventsCache.map(e => e.id === eventId ? updated : e);
    this.saveEventsCache(this.eventsCache);
    return updated;
  }

  /**
   * Deletes an event
   */
  async deleteEvent(eventId, calendarId = 'primary') {
    if (!this.tokens) throw new Error('No calendar account connected.');
    const res = await this.googleProvider.deleteEvent(
      this.tokens,
      calendarId,
      eventId,
      (newTokens) => this.saveTokens(newTokens)
    );

    // Remove from local cache
    this.eventsCache = this.eventsCache.filter(e => e.id !== eventId);
    this.saveEventsCache(this.eventsCache);
    return res;
  }
}

// Singleton service instance for server runtime
export const calendarService = new CalendarService();

