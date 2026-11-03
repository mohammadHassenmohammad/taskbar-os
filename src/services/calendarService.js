/**
 * TaskBar OS — Frontend Calendar Service
 * Communicates with the secure backend `/api/calendar/*` endpoints.
 */

class CalendarClientService {
  constructor() {
    this.baseUrl = '/api/calendar';
  }

  async getStatus() {
    try {
      const res = await fetch(`${this.baseUrl}/status`);
      if (!res.ok) throw new Error(`Status check failed (${res.status})`);
      return await res.json();
    } catch (err) {
      return {
        provider: 'google',
        isConfigured: false,
        isConnected: false,
        error: err.message
      };
    }
  }

  async getConfig() {
    try {
      const res = await fetch(`${this.baseUrl}/config`);
      if (!res.ok) throw new Error('Failed to retrieve configuration');
      return await res.json();
    } catch (err) {
      return { google: { clientId: '', hasClientSecret: false } };
    }
  }

  async saveConfig({ clientId, clientSecret, defaultTimezone }) {
    const res = await fetch(`${this.baseUrl}/config`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId, clientSecret, defaultTimezone })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to save configuration');
    }
    return await res.json();
  }

  async getAuthUrl(redirectUri) {
    const uri = redirectUri || `${window.location.origin}/integrations`;
    const res = await fetch(`${this.baseUrl}/auth-url?redirectUri=${encodeURIComponent(uri)}`);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to generate auth URL');
    }
    const data = await res.json();
    return data.authUrl;
  }

  async handleOAuthCallback(code, redirectUri) {
    const uri = redirectUri || `${window.location.origin}/integrations`;
    const res = await fetch(`${this.baseUrl}/oauth/callback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, redirectUri: uri })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to complete OAuth authorization');
    }
    return await res.json();
  }

  async disconnect() {
    const res = await fetch(`${this.baseUrl}/disconnect`, { method: 'POST' });
    if (!res.ok) throw new Error('Failed to disconnect calendar');
    return await res.json();
  }

  async getEvents({ startDate = null, endDate = null, date = null, query = '' } = {}) {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);
    if (query) params.append('q', query);

    const res = await fetch(`${this.baseUrl}/events?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch calendar events');
    return await res.json();
  }

  async createEvent(eventData) {
    const res = await fetch(`${this.baseUrl}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(eventData)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to create calendar event');
    }
    return await res.json();
  }

  async updateEvent(eventId, eventData) {
    const res = await fetch(`${this.baseUrl}/events/${encodeURIComponent(eventId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(eventData)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to update calendar event');
    }
    return await res.json();
  }

  async deleteEvent(eventId) {
    const res = await fetch(`${this.baseUrl}/events/${encodeURIComponent(eventId)}`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete calendar event');
    }
    return await res.json();
  }

  async syncCalendar() {
    const res = await fetch(`${this.baseUrl}/sync`, { method: 'POST' });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Calendar sync failed');
    }
    return await res.json();
  }
}

export const calendarClientService = new CalendarClientService();

