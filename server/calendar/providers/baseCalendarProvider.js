/**
 * TASKBAR OS — BASE CALENDAR PROVIDER CONTRACT
 * Abstract base class for external calendar providers (Google, Microsoft Outlook, CalDAV, etc.)
 */

export class BaseCalendarProvider {
  constructor(id, name) {
    if (this.constructor === BaseCalendarProvider) {
      throw new Error('BaseCalendarProvider is abstract and cannot be instantiated directly.');
    }
    this.id = id;
    this.name = name;
  }

  getId() {
    return this.id;
  }

  getName() {
    return this.name;
  }

  isConfigured() {
    throw new Error('Method isConfigured() must be implemented.');
  }

  getAuthUrl(redirectUri, state) {
    throw new Error('Method getAuthUrl() must be implemented.');
  }

  async exchangeCodeForTokens(code, redirectUri) {
    throw new Error('Method exchangeCodeForTokens() must be implemented.');
  }

  async refreshTokens(refreshToken) {
    throw new Error('Method refreshTokens() must be implemented.');
  }

  async listCalendars(tokens) {
    throw new Error('Method listCalendars() must be implemented.');
  }

  async getEvents(tokens, calendarId, options) {
    throw new Error('Method getEvents() must be implemented.');
  }

  async createEvent(tokens, calendarId, eventData) {
    throw new Error('Method createEvent() must be implemented.');
  }

  async updateEvent(tokens, calendarId, eventId, eventData) {
    throw new Error('Method updateEvent() must be implemented.');
  }

  async deleteEvent(tokens, calendarId, eventId) {
    throw new Error('Method deleteEvent() must be implemented.');
  }
}

