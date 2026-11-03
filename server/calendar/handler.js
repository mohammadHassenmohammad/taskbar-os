import { calendarService } from './calendarService.js';

/**
 * HTTP API Request Handler for `/api/calendar/*`
 */
export async function handleCalendarRequest(req, res, pathname, body = {}) {
  // CORS & Security headers
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const searchParams = parsedUrl.searchParams;

  try {
    // 1. GET /api/calendar/status
    if (pathname === '/api/calendar/status' && req.method === 'GET') {
      const status = calendarService.getStatus();
      res.statusCode = 200;
      res.end(JSON.stringify(status));
      return;
    }

    // 2. GET /api/calendar/config
    if (pathname === '/api/calendar/config' && req.method === 'GET') {
      const config = calendarService.config;
      // Do not return client secret in plaintext
      res.statusCode = 200;
      res.end(JSON.stringify({
        google: {
          clientId: config.google?.clientId || '',
          hasClientSecret: Boolean(config.google?.clientSecret),
          defaultTimezone: config.google?.defaultTimezone || 'Asia/Kolkata'
        }
      }));
      return;
    }

    // 3. POST /api/calendar/config
    if (pathname === '/api/calendar/config' && req.method === 'POST') {
      const newConfig = {
        google: {
          clientId: body.clientId,
          clientSecret: body.clientSecret,
          defaultTimezone: body.defaultTimezone || 'Asia/Kolkata'
        }
      };
      const updated = calendarService.saveConfig(newConfig);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, isConfigured: calendarService.googleProvider.isConfigured() }));
      return;
    }

    // 4. GET /api/calendar/auth-url
    if (pathname === '/api/calendar/auth-url' && req.method === 'GET') {
      const redirectUri = searchParams.get('redirectUri') || `http://${req.headers.host || 'localhost:5173'}/integrations`;
      const authUrl = calendarService.getAuthUrl(redirectUri);
      res.statusCode = 200;
      res.end(JSON.stringify({ authUrl }));
      return;
    }

    // 5. POST /api/calendar/oauth/callback
    if (pathname === '/api/calendar/oauth/callback' && req.method === 'POST') {
      const { code, redirectUri } = body;
      if (!code) {
        res.statusCode = 400;
        res.end(JSON.stringify({ error: 'Authorization code is required' }));
        return;
      }
      const result = await calendarService.handleOAuthCallback(code, redirectUri);
      res.statusCode = 200;
      res.end(JSON.stringify(result));
      return;
    }

    // 6. POST /api/calendar/disconnect
    if (pathname === '/api/calendar/disconnect' && req.method === 'POST') {
      const result = await calendarService.disconnect();
      res.statusCode = 200;
      res.end(JSON.stringify(result));
      return;
    }

    // 7. GET /api/calendar/list
    if (pathname === '/api/calendar/list' && req.method === 'GET') {
      const calendars = await calendarService.listCalendars();
      res.statusCode = 200;
      res.end(JSON.stringify({ calendars }));
      return;
    }

    // 8. GET /api/calendar/events
    if (pathname === '/api/calendar/events' && req.method === 'GET') {
      const startDate = searchParams.get('startDate') || searchParams.get('timeMin') || null;
      const endDate = searchParams.get('endDate') || searchParams.get('timeMax') || null;
      const query = searchParams.get('q') || searchParams.get('query') || '';
      const date = searchParams.get('date');

      let result;
      if (date) {
        result = await calendarService.getEventsForDate(date);
      } else {
        result = await calendarService.getEvents({ startDate, endDate, query });
      }

      res.statusCode = 200;
      res.end(JSON.stringify(result));
      return;
    }

    // 9. POST /api/calendar/events
    if (pathname === '/api/calendar/events' && req.method === 'POST') {
      const created = await calendarService.createEvent(body);
      res.statusCode = 201;
      res.end(JSON.stringify({ success: true, event: created }));
      return;
    }

    // 10. PUT or PATCH /api/calendar/events/:id
    if (pathname.startsWith('/api/calendar/events/') && (req.method === 'PUT' || req.method === 'PATCH')) {
      const eventId = pathname.replace('/api/calendar/events/', '');
      const updated = await calendarService.updateEvent(eventId, body);
      res.statusCode = 200;
      res.end(JSON.stringify({ success: true, event: updated }));
      return;
    }

    // 11. DELETE /api/calendar/events/:id
    if (pathname.startsWith('/api/calendar/events/') && req.method === 'DELETE') {
      const eventId = pathname.replace('/api/calendar/events/', '');
      const result = await calendarService.deleteEvent(eventId);
      res.statusCode = 200;
      res.end(JSON.stringify(result));
      return;
    }

    // 12. POST /api/calendar/sync
    if (pathname === '/api/calendar/sync' && req.method === 'POST') {
      const result = await calendarService.syncCalendar(body);
      res.statusCode = 200;
      res.end(JSON.stringify(result));
      return;
    }

    // Fallthrough 404
    res.statusCode = 404;
    res.end(JSON.stringify({ error: `Calendar route not found: ${req.method} ${pathname}` }));
  } catch (err) {
    console.error(`[CalendarHandler Error] ${pathname}:`, err.message);
    res.statusCode = err.status || 500;
    res.end(JSON.stringify({ error: err.message }));
  }
}

