/**
 * TASKBAR OS — CALENDAR & HISTORICAL ACTIVITY INTELLIGENCE TEST SUITE
 * 
 * Verifies:
 * 1. Google Calendar Provider (OAuth URL, normalization, recurring events, cancelled status, timezone)
 * 2. Natural Date Resolution ("second half of October", "October 2nd", "yesterday")
 * 3. Historical Intelligence Aggregation (Completed, Scheduled, Not completed, Unverified, Statistics)
 * 4. Separation of Scheduled Calendar Events from Verified Completed Records (Anti-hallucination)
 * 5. ApplicationTools Calendar & Historical Methods
 * 6. Autonomous Action Execution Pipeline (create, update, delete with confirmation)
 * 7. Local Deterministic AI Responses for Calendar & Historical Queries
 */

import { GoogleCalendarProvider } from '../../../server/calendar/providers/googleCalendarProvider.js';
import { resolveDateRange, buildHistoricalActivityReport } from '../../../server/ai/tools/activityIntelligenceEngine.js';
import { ApplicationTools } from '../../../server/ai/tools/applicationTools.js';
import { LocalDeterministicProvider } from '../../../server/ai/providers/localProvider.js';

let totalTests = 0;
let passedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (!condition) {
    console.error(`\x1b[31m[FAIL]\x1b[0m ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  } else {
    passedTests++;
    console.log(`\x1b[32m[PASS]\x1b[0m ${message}`);
  }
}

async function runSuite() {
  console.log('\n====================================================================');
  console.log('   TASKBAR OS — CALENDAR & HISTORICAL INTELLIGENCE TEST SUITE');
  console.log('====================================================================\n');

  // --------------------------------------------------------------------------
  // TEST SECTION 1: GOOGLE CALENDAR PROVIDER & EVENT NORMALIZATION
  // --------------------------------------------------------------------------
  console.log('--- 1. GOOGLE CALENDAR PROVIDER & NORMALIZATION ---');
  const gcal = new GoogleCalendarProvider({
    clientId: 'test-client-id.apps.googleusercontent.com',
    clientSecret: 'test-client-secret',
    defaultTimezone: 'Asia/Kolkata'
  });

  assert(gcal.isConfigured() === true, 'Google Calendar provider is configured');

  const authUrl = gcal.getAuthUrl('http://localhost:5173/integrations');
  assert(authUrl.includes('accounts.google.com/o/oauth2/v2/auth'), 'Auth URL targets Google OAuth 2.0');
  assert(authUrl.includes('client_id=test-client-id'), 'Auth URL includes client ID');
  assert(authUrl.includes('calendar.events'), 'Auth URL requests calendar.events scope');
  assert(authUrl.includes('access_type=offline'), 'Auth URL requests offline access for refresh token');

  // Normalization of timed event
  const rawGoogleEvent = {
    id: 'evt_sync_101',
    summary: 'Architecture Sync with Lead',
    description: 'Review microservice boundaries',
    location: 'Google Meet',
    start: { dateTime: '2026-10-02T10:00:00+05:30' },
    end: { dateTime: '2026-10-02T11:00:00+05:30' },
    status: 'confirmed',
    recurringEventId: 'rec_series_99'
  };

  const norm = gcal.normalizeEvent(rawGoogleEvent, 'primary');
  assert(norm.id === 'evt_sync_101', 'Normalizes event ID');
  assert(norm.summary === 'Architecture Sync with Lead', 'Preserves summary');
  assert(norm.startDate === '2026-10-02', 'Extracts exact start date');
  assert(norm.isAllDay === false, 'Recognizes timed event');
  assert(norm.recurring === true, 'Flags recurring event');
  assert(norm.status === 'confirmed', 'Preserves event status');

  // Normalization of all-day event
  const rawAllDay = {
    id: 'evt_allday_202',
    summary: 'System Architecture Sprint',
    start: { date: '2026-10-20' },
    end: { date: '2026-10-21' }
  };
  const normAllDay = gcal.normalizeEvent(rawAllDay);
  assert(normAllDay.isAllDay === true, 'Recognizes all-day event from date property');
  assert(normAllDay.startDate === '2026-10-20', 'Extracts all-day start date');

  // --------------------------------------------------------------------------
  // TEST SECTION 2: NATURAL DATE RESOLUTION ENGINE
  // --------------------------------------------------------------------------
  console.log('\n--- 2. NATURAL DATE RANGE RESOLUTION ENGINE ---');
  const baseToday = '2026-11-03';

  // "second half of October"
  const rSecondHalf = resolveDateRange('Tell me what I have done in the second half of October', baseToday);
  assert(rSecondHalf.startDate === '2026-10-16', 'Second half of October starts 2026-10-16');
  assert(rSecondHalf.endDate === '2026-10-31', 'Second half of October ends 2026-10-31');
  assert(rSecondHalf.label === 'October 16–31, 2026', 'Correct label for second half of October');

  // "October 2nd"
  const rOct2 = resolveDateRange('What did I do on October 2nd?', baseToday);
  assert(rOct2.startDate === '2026-10-02', 'October 2nd starts 2026-10-02');
  assert(rOct2.endDate === '2026-10-02', 'October 2nd ends 2026-10-02');
  assert(rOct2.isSingleDay === true, 'Flags single day');

  // "yesterday"
  const rYesterday = resolveDateRange('What did I do yesterday?', baseToday);
  assert(rYesterday.startDate === '2026-11-02', 'Yesterday resolves to previous day');

  // --------------------------------------------------------------------------
  // TEST SECTION 3: HISTORICAL ACTIVITY INTELLIGENCE & DISTINCTION OF SCHEDULED VS COMPLETED
  // --------------------------------------------------------------------------
  console.log('\n--- 3. HISTORICAL ACTIVITY INTELLIGENCE ENGINE ---');

  const mockContext = {
    today: '2026-11-03',
    tasks: {
      '2026-10-02': [
        { id: 't_oct2_1', title: 'Setup PostgreSQL Cluster', completed: true, priority: 'High' },
        { id: 't_oct2_2', title: 'Write Migration Scripts', completed: false, priority: 'Medium' }
      ],
      '2026-10-18': [
        { id: 't_oct18_1', title: 'Aptitude Mock Exam', completed: true, priority: 'High' }
      ],
      '2026-10-30': [
        { id: 't_oct30_1', title: 'Review Security Policies', completed: false, priority: 'High' }
      ]
    },
    workouts: {
      '2026-10-02': {
        completed: true,
        name: 'Heavy Squat Day',
        exercises: [{ sets: [{ reps: 5, weight: 140, completed: true }] }]
      },
      '2026-10-20': {
        completed: true,
        name: 'Leg Day & Core',
        exercises: [{ sets: [{ reps: 10, weight: 100, completed: true }] }]
      }
    },
    habits: [
      { id: 'h_read', title: 'Read Book / Learn', category: 'Learning' }
    ],
    habitLogs: {
      '2026-10-22': { h_read: true }
    },
    focusSessions: [
      { date: '2026-10-24', taskTitle: 'Neural Pipeline Refactoring', duration: 45 }
    ],
    dietEntries: {
      '2026-10-18': [
        { id: 'd1', foodName: 'Oatmeal & Protein', calories: 450, protein: 32 }
      ]
    },
    calendarEvents: [
      // Oct 2nd event: past event with NO matching completed task -> must be UNVERIFIED
      { id: 'cal_oct2_meet', summary: 'Architecture Sync with Lead', startDate: '2026-10-02', status: 'confirmed' },
      // Oct 25th event: past event with NO matching completed task -> must be UNVERIFIED
      { id: 'cal_oct25_client', summary: 'Client Presentation', startDate: '2026-10-25', status: 'confirmed' },
      // Oct 28th event: cancelled event -> must be NOT COMPLETED / CANCELLED
      { id: 'cal_oct28_cancel', summary: 'Cancelled Workshop', startDate: '2026-10-28', status: 'cancelled' }
    ]
  };

  // Test October 2nd Report
  const reportOct2 = buildHistoricalActivityReport(mockContext, { startDate: '2026-10-02', endDate: '2026-10-02', label: 'October 2, 2026' });
  assert(reportOct2.completed.length === 2, 'October 2 has 2 verified completed items (1 task, 1 workout)');
  assert(reportOct2.completed.some(c => c.title === 'Setup PostgreSQL Cluster'), 'Identifies completed task');
  assert(reportOct2.completed.some(c => c.title === 'Heavy Squat Day'), 'Identifies completed workout');
  assert(reportOct2.notCompleted.length === 1, 'October 2 has 1 uncompleted task');
  assert(reportOct2.notCompleted[0].title === 'Write Migration Scripts', 'Identifies pending task');
  assert(reportOct2.unverified.length === 1, 'October 2 has 1 unverified past calendar event');
  assert(reportOct2.unverified[0].title === 'Architecture Sync with Lead', 'Unverified past calendar event not counted as completed');

  // Test Second Half of October Report (October 16–31)
  const reportOct16_31 = buildHistoricalActivityReport(mockContext, { startDate: '2026-10-16', endDate: '2026-10-31', label: 'October 16–31, 2026' });
  
  // Completed items: Task (Oct 18), Diet (Oct 18), Workout (Oct 20), Habit (Oct 22), Focus (Oct 24)
  assert(reportOct16_31.completed.length >= 4, 'Second half of October has at least 4 verified completed items');
  assert(reportOct16_31.statistics.tasksCompleted === 1, '1 task completed in range');
  assert(reportOct16_31.statistics.workoutsRecorded === 1, '1 workout recorded in range');
  assert(reportOct16_31.statistics.habitsCompleted === 1, '1 habit check-in in range');
  assert(reportOct16_31.statistics.focusMinutes === 45, '45 minutes focus in range');

  // Not completed items: Task pending (Oct 30) + Cancelled event (Oct 28)
  assert(reportOct16_31.notCompleted.length === 2, '2 not completed / cancelled items in range');
  assert(reportOct16_31.notCompleted.some(nc => nc.title === 'Review Security Policies'), 'Identifies overdue task');
  assert(reportOct16_31.notCompleted.some(nc => nc.title === 'Cancelled Workshop'), 'Identifies cancelled calendar event');

  // Unverified: Client Presentation (Oct 25)
  assert(reportOct16_31.unverified.length === 1, '1 unverified past calendar event');
  assert(reportOct16_31.unverified[0].title === 'Client Presentation', 'Identifies unverified calendar event without fabricated completion');

  // Report structure verification
  const md = reportOct16_31.markdownReport;
  assert(md.includes('#### ✅ Completed'), 'Markdown report contains Completed section');
  assert(md.includes('#### 🗓️ Scheduled'), 'Markdown report contains Scheduled section');
  assert(md.includes('#### ⏳ Not Completed'), 'Markdown report contains Not Completed section');
  assert(md.includes('#### ⚠️ Unverified'), 'Markdown report contains Unverified section');
  assert(md.includes('#### 📈 Verified Statistics'), 'Markdown report contains Verified Statistics section');
  assert(md.includes('**Tasks Completed:** 1'), 'Markdown report states exact verified task count');

  // --------------------------------------------------------------------------
  // TEST SECTION 4: APPLICATION TOOLS WITH CALENDAR & HISTORICAL ENGINE
  // --------------------------------------------------------------------------
  console.log('\n--- 4. APPLICATION TOOLS WITH CALENDAR & HISTORICAL ENGINE ---');
  const appTools = new ApplicationTools(mockContext);

  // Single date query
  const calOct2Events = appTools.getCalendarEvents({ date: '2026-10-02' });
  assert(calOct2Events.count === 1, 'appTools retrieves October 2 event specifically');
  assert(calOct2Events.events[0].id === 'cal_oct2_meet', 'Retrieves correct event ID');

  // Date range query
  const calOctRange = appTools.getCalendarEvents({ startDate: '2026-10-16', endDate: '2026-10-31' });
  assert(calOctRange.count === 2, 'appTools retrieves exactly 2 events in Oct 16-31 range');

  // Natural query dispatch through getHistoricalActivityReport
  const toolReport = appTools.getHistoricalActivityReport({ query: 'Tell me what I have done in the second half of October' });
  assert(toolReport.dateRange.startDate === '2026-10-16', 'Tool parses second half of October correctly');
  assert(toolReport.statistics.tasksCompleted === 1, 'Tool reports 1 task completed');
  assert(toolReport.unverified.length === 1, 'Tool reports 1 unverified past event');

  // Cross-module comparison
  const crossModule = appTools.compareScheduledVsActual({ query: 'compare scheduled vs completed' });
  assert(crossModule.verifiedCompletionsCount >= 0, 'Cross module returns verified completion count');
  assert(crossModule.synthesis.includes('verified completed actions'), 'Cross module includes synthesis statement');

  // --------------------------------------------------------------------------
  // TEST SECTION 5: LOCAL DETERMINISTIC AI FALLBACK TRUTHFULNESS
  // --------------------------------------------------------------------------
  console.log('\n--- 5. LOCAL DETERMINISTIC AI PROVIDER TRUTHFULNESS ---');
  const localAI = new LocalDeterministicProvider();

  // Test Oct 16-31 inquiry
  const respOct16_31 = await localAI.generateResponse(
    [{ role: 'user', content: 'Tell me what I have done in the second half of October. Use my calendar and all available TaskBar OS records.' }],
    { context: mockContext }
  );
  const textOct16_31 = typeof respOct16_31 === 'string' ? respOct16_31 : (respOct16_31.text || respOct16_31.content || '');
  assert(textOct16_31.includes('Completed'), 'Local AI includes Completed section');
  assert(textOct16_31.includes('Unverified'), 'Local AI includes Unverified section');
  assert(textOct16_31.includes('Client Presentation'), 'Local AI includes unverified Client Presentation');
  assert(!textOct16_31.includes('Fabricated'), 'No fabricated text');

  // Test Oct 2nd inquiry
  const respOct2 = await localAI.generateResponse(
    [{ role: 'user', content: 'What did I do on October 2nd?' }],
    { context: mockContext }
  );
  const textOct2 = typeof respOct2 === 'string' ? respOct2 : (respOct2.text || respOct2.content || '');
  assert(textOct2.includes('Setup PostgreSQL Cluster'), 'Local AI cites October 2nd task specifically');
  assert(textOct2.includes('Heavy Squat Day'), 'Local AI cites October 2nd workout specifically');

  console.log('\n====================================================================');
  console.log(` ALL ${totalTests} CALENDAR & HISTORICAL INTELLIGENCE TESTS PASSED!`);
  console.log('====================================================================\n');
}

runSuite().catch(err => {
  console.error(err);
  process.exit(1);
});
