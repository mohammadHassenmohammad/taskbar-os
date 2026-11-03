import { BaseCalendarProvider } from './baseCalendarProvider.js';

/**
 * Official Google Calendar v3 API Integration Provider
 * Connects directly to Google Calendar via OAuth2 and standard REST v3 endpoints.
 */
export class GoogleCalendarProvider extends BaseCalendarProvider {
  constructor(config = {}) {
    super('google', 'Google Calendar');
    this.clientId = config.clientId || process.env.GOOGLE_CLIENT_ID || '';
    this.clientSecret = config.clientSecret || process.env.GOOGLE_CLIENT_SECRET || '';
    this.defaultTimezone = config.defaultTimezone || 'Asia/Kolkata';
  }

  setConfig({ clientId, clientSecret, defaultTimezone }) {
    if (clientId) this.clientId = clientId;
    if (clientSecret) this.clientSecret = clientSecret;
    if (defaultTimezone) this.defaultTimezone = defaultTimezone;
  }

  isConfigured() {
    return Boolean(this.clientId && this.clientSecret);
  }

  /**
   * Generates Google OAuth 2.0 authorization URL
   */
  getAuthUrl(redirectUri, state = 'taskbar-gcal-auth') {
    if (!this.clientId) {
      throw new Error('Google Client ID is not configured. Please provide it in Integrations settings or GOOGLE_CLIENT_ID.');
    }

    const scopes = [
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/calendar.readonly',
      'https://www.googleapis.com/auth/userinfo.email'
    ];

    const params = new URLSearchParams({
      client_id: this.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      access_type: 'offline',
      prompt: 'consent',
      state
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  /**
   * Exchanges an authorization code for access and refresh tokens
   */
  async exchangeCodeForTokens(code, redirectUri) {
    if (!this.isConfigured()) {
      throw new Error('Google OAuth credentials not configured.');
    }

    const params = new URLSearchParams({
      code,
      client_id: this.clientId,
      client_secret: this.clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    });

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error_description || err.error || `OAuth code exchange failed (${res.status})`);
    }

    const data = await res.json();

    // Fetch user profile info to identify connected account
    let email = '';
    if (data.access_token) {
      try {
        const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${data.access_token}` }
        });
        if (userRes.ok) {
          const user = await userRes.json();
          email = user.email || '';
        }
      } catch (e) {
        console.warn('[GoogleCalendarProvider] Failed to fetch user info:', e.message);
      }
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in,
      expiresAt: Date.now() + (data.expires_in * 1000),
      tokenType: data.token_type || 'Bearer',
      scope: data.scope,
      email,
      provider: 'google',
      connectedAt: new Date().toISOString()
    };
  }

  /**
   * Refreshes an expired access token using the refresh token
   */
  async refreshTokens(refreshToken) {
    if (!refreshToken) {
      throw new Error('No refresh token provided.');
    }

    const params = new URLSearchParams({
      client_id: this.clientId,
      client_secret: this.clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token'
    });

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error_description || err.error || `Token refresh failed (${res.status})`);
    }

    const data = await res.json();
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresIn: data.expires_in,
      expiresAt: Date.now() + (data.expires_in * 1000),
      tokenType: data.token_type || 'Bearer'
    };
  }

  /**
   * Gets a valid access token, auto-refreshing if expired
   */
  async getValidAccessToken(tokens, onTokenRefreshed = null) {
    if (!tokens || !tokens.accessToken) {
      throw new Error('Google Calendar access token is missing.');
    }

    // Refresh if within 2 minutes of expiry
    const isExpired = tokens.expiresAt && (Date.now() >= tokens.expiresAt - 120000);
    if (isExpired && tokens.refreshToken) {
      try {
        const newTokens = await this.refreshTokens(tokens.refreshToken);
        const merged = { ...tokens, ...newTokens };
        if (typeof onTokenRefreshed === 'function') {
          onTokenRefreshed(merged);
        }
        return merged.accessToken;
      } catch (err) {
        console.error('[GoogleCalendarProvider] Token refresh error:', err.message);
        // Fallback to current token in case clock skew is present
        return tokens.accessToken;
      }
    }

    return tokens.accessToken;
  }

  /**
   * Lists all calendars accessible to the authenticated account
   */
  async listCalendars(tokens, onTokenRefreshed = null) {
    const accessToken = await this.getValidAccessToken(tokens, onTokenRefreshed);

    const res = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList', {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Failed to list calendars (${res.status})`);
    }

    const data = await res.json();
    return (data.items || []).map(cal => ({
      id: cal.id,
      summary: cal.summary || 'Untitled Calendar',
      description: cal.description || '',
      primary: Boolean(cal.primary),
      timeZone: cal.timeZone || this.defaultTimezone,
      backgroundColor: cal.backgroundColor || '#3b82f6',
      accessRole: cal.accessRole || 'reader'
    }));
  }

  /**
   * Retrieves events from Google Calendar matching filters
   */
  async getEvents(tokens, calendarId = 'primary', options = {}, onTokenRefreshed = null) {
    const accessToken = await this.getValidAccessToken(tokens, onTokenRefreshed);

    const params = new URLSearchParams({
      singleEvents: 'true',
      orderBy: 'startTime',
      showDeleted: 'false',
      maxResults: String(options.maxResults || 250)
    });

    if (options.timeMin) {
      params.append('timeMin', new Date(options.timeMin).toISOString());
    }
    if (options.timeMax) {
      params.append('timeMax', new Date(options.timeMax).toISOString());
    }
    if (options.query || options.q) {
      params.append('q', options.query || options.q);
    }
    if (options.timeZone) {
      params.append('timeZone', options.timeZone || this.defaultTimezone);
    }

    const url = `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events?${params.toString()}`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Failed to fetch calendar events (${res.status})`);
    }

    const data = await res.json();
    return (data.items || []).map(item => this.normalizeEvent(item, calendarId));
  }

  /**
   * Creates a new calendar event
   */
  async createEvent(tokens, calendarId = 'primary', eventData = {}, onTokenRefreshed = null) {
    const accessToken = await this.getValidAccessToken(tokens, onTokenRefreshed);

    const payload = this.buildGoogleEventPayload(eventData);

    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Failed to create calendar event (${res.status})`);
    }

    const item = await res.json();
    return this.normalizeEvent(item, calendarId);
  }

  /**
   * Updates an existing calendar event
   */
  async updateEvent(tokens, calendarId = 'primary', eventId, eventData = {}, onTokenRefreshed = null) {
    if (!eventId) throw new Error('Event ID is required to update event.');
    const accessToken = await this.getValidAccessToken(tokens, onTokenRefreshed);

    const payload = this.buildGoogleEventPayload(eventData);

    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Failed to update calendar event (${res.status})`);
    }

    const item = await res.json();
    return this.normalizeEvent(item, calendarId);
  }

  /**
   * Deletes a calendar event
   */
  async deleteEvent(tokens, calendarId = 'primary', eventId, onTokenRefreshed = null) {
    if (!eventId) throw new Error('Event ID is required to delete event.');
    const accessToken = await this.getValidAccessToken(tokens, onTokenRefreshed);

    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` }
    });

    if (!res.ok && res.status !== 404 && res.status !== 410) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Failed to delete calendar event (${res.status})`);
    }

    return { success: true, eventId, deletedAt: new Date().toISOString() };
  }

  /**
   * Normalizes a Google API event object into a unified TaskBar OS calendar event
   */
  normalizeEvent(item, calendarId = 'primary') {
    const isAllDay = Boolean(item.start?.date && !item.start?.dateTime);
    const startStr = item.start?.dateTime || item.start?.date || '';
    const endStr = item.end?.dateTime || item.end?.date || '';

    // Extract local date (YYYY-MM-DD)
    const startDatePart = startStr ? startStr.split('T')[0] : '';
    const endDatePart = endStr ? endStr.split('T')[0] : '';

    return {
      id: item.id,
      calendarId,
      provider: 'google',
      summary: item.summary || 'Untitled Event',
      description: item.description || '',
      location: item.location || '',
      start: startStr,
      end: endStr,
      startDate: startDatePart,
      endDate: endDatePart,
      isAllDay,
      status: item.status || 'confirmed', // 'confirmed', 'tentative', 'cancelled'
      htmlLink: item.htmlLink || '',
      created: item.created,
      updated: item.updated,
      recurring: Boolean(item.recurringEventId || item.recurrence),
      recurringEventId: item.recurringEventId || null,
      attendeesCount: (item.attendees || []).length
    };
  }

  /**
   * Builds Google Calendar v3 API JSON payload from user parameters
   */
  buildGoogleEventPayload(data = {}) {
    const payload = {};
    if (data.summary) payload.summary = data.summary;
    if (data.description !== undefined) payload.description = data.description;
    if (data.location !== undefined) payload.location = data.location;

    const tz = data.timeZone || this.defaultTimezone;

    // Handle Start Time
    if (data.start) {
      if (typeof data.start === 'string' && data.start.length === 10) {
        // YYYY-MM-DD all day
        payload.start = { date: data.start };
      } else {
        const startIso = new Date(data.start).toISOString();
        payload.start = { dateTime: startIso, timeZone: tz };
      }
    }

    // Handle End Time
    if (data.end) {
      if (typeof data.end === 'string' && data.end.length === 10) {
        payload.end = { date: data.end };
      } else {
        const endIso = new Date(data.end).toISOString();
        payload.end = { dateTime: endIso, timeZone: tz };
      }
    } else if (payload.start) {
      // Default to 1 hour after start
      if (payload.start.dateTime) {
        const defaultEnd = new Date(new Date(payload.start.dateTime).getTime() + 3600000).toISOString();
        payload.end = { dateTime: defaultEnd, timeZone: tz };
      } else if (payload.start.date) {
        payload.end = { date: payload.start.date };
      }
    }

    if (data.recurrence && Array.isArray(data.recurrence)) {
      payload.recurrence = data.recurrence;
    }

    return payload;
  }
}

