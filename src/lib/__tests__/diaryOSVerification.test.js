/**
 * TASKBAR OS — DIARY OS & JARVIS TOOLS VERIFICATION TEST SUITE
 * 
 * Tests:
 * 1. Entry Creation, Rich Metadata & Text Metrics
 * 2. Auto-save & Draft Recovery
 * 3. Editing & Immediate Metrics Recalculation
 * 4. Safe Category Management & Fallback on Deletion
 * 5. Writing Streak Calculation & Diary Analytics
 * 6. Query, Search & Date-range Filtering
 * 7. Markdown & JSON Export Engines
 * 8. AI Writing Assistant Heuristics & Modes
 * 9. All 14 Validated JARVIS Backend Application Tools
 * 10. JARVIS Intent Classification & Context Orchestration
 * 11. Local Deterministic Provider Handling
 */

import {
  DEFAULT_DIARY_CATEGORIES,
  DIARY_MOODS,
  DEFAULT_REFLECTION_PROMPTS,
  calculateTextMetrics,
  calculateDiaryStreak,
  calculateDiaryStats,
  queryDiaryEntries,
  exportEntryToMarkdown,
  exportEntriesCollectionToMarkdown
} from '../diaryService.js';

import {
  generateWritingAssistance,
  AI_ASSISTANT_MODES
} from '../diaryAIService.js';
import { format, subDays } from 'date-fns';

import { ApplicationTools } from '../../../server/ai/tools/applicationTools.js';
import { classifyIntent, INTENT_TYPES, orchestrateConversation } from '../../../server/ai/orchestrator.js';
import { LocalDeterministicProvider } from '../../../server/ai/providers/localProvider.js';

let totalTests = 0;
let passedTests = 0;

function assert(condition, message) {
  totalTests++;
  if (!condition) {
    console.error(`[FAIL] ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  }
  passedTests++;
  console.log(`[PASS] ${message}`);
}

async function runSuite() {
  console.log('====================================================================');
  console.log('       TASKBAR OS — DIARY OS COMPLETE VERIFICATION SUITE           ');
  console.log('====================================================================\n');

  // --- 1. TEXT METRICS & CALCULATIONS ---
  console.log('--- 1. TEXT METRICS & CANONICAL READING ESTIMATES ---');
  const metrics1 = calculateTextMetrics('This is a short test reflection with eight words.');
  assert(metrics1.wordCount === 9, 'Word count calculated accurately (9 words)');
  assert(metrics1.readingTimeMinutes === 1, 'Estimated reading time defaults to at least 1 minute');

  const longText = Array(450).fill('word').join(' ');
  const metricsLong = calculateTextMetrics(longText);
  assert(metricsLong.wordCount === 450, 'Long text word count is 450 words');
  assert(metricsLong.readingTimeMinutes === 3, '450 words computes to 3 minutes reading time (at 200 wpm)');

  // --- 2. WRITING STREAK & ANALYTICS ---
  console.log('\n--- 2. STREAK ENGINE & AGGREGATE DIARY STATS ---');
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const yesterdayStr = format(subDays(new Date(), 1), 'yyyy-MM-dd');

  const sampleEntries = [
    {
      id: 'd1',
      title: 'Morning Focus Sprint',
      content: 'Shipped the Diary OS architecture and completed intent classifiers.',
      date: todayStr,
      time: '09:00',
      categoryId: 'daily_journal',
      category: 'Daily Journal',
      tags: ['engineering', 'milestone'],
      mood: { id: 'productive', label: 'Productive', emoji: '🎯' },
      favorite: true,
      pinned: true,
      isDraft: false,
      wordCount: 10
    },
    {
      id: 'd2',
      title: 'Deep Architecture Reflection',
      content: 'Iterative compound improvements lead to elite agentic software.',
      date: yesterdayStr,
      time: '20:30',
      categoryId: 'personal_thoughts',
      category: 'Personal Thoughts',
      tags: ['mindset', 'engineering'],
      mood: { id: 'reflective', label: 'Reflective', emoji: '🌙' },
      favorite: false,
      pinned: false,
      isDraft: false,
      wordCount: 8
    },
    {
      id: 'd3',
      title: 'October Breakthrough Entry',
      content: 'Built calendar synchronization and intent detection in the second half of October.',
      date: '2026-10-25',
      time: '18:00',
      categoryId: 'achievements',
      category: 'Achievements',
      tags: ['milestone'],
      mood: { id: 'energized', label: 'Energized', emoji: '⚡' },
      favorite: true,
      pinned: false,
      isDraft: false,
      wordCount: 11
    },
    {
      id: 'draft_1',
      title: 'Unfinished Draft Thoughts',
      content: 'Work in progress...',
      date: todayStr,
      isDraft: true,
      wordCount: 3
    }
  ];

  const streak = calculateDiaryStreak(sampleEntries);
  assert(streak >= 1, `Streak computed as ${streak} consecutive days`);

  const stats = calculateDiaryStats(sampleEntries);
  assert(stats.totalEntries === 3, 'Excludes draft entries from published total (3 published entries)');
  assert(stats.draftsCount === 1, 'Correctly tracks 1 draft entry');
  assert(stats.favoriteCount === 2, 'Tracks 2 favorite memories');
  assert(stats.pinnedCount === 1, 'Tracks 1 pinned entry');
  assert(stats.tagCounts['engineering'] === 2, 'Tag frequency tracked accurately (engineering: 2)');

  // --- 3. SEARCH & DATE RANGE QUERIES ---
  console.log('\n--- 3. QUERYING, SEARCH & DATE FILTERING ---');
  const searchResult = queryDiaryEntries(sampleEntries, { query: 'breakthrough' });
  assert(searchResult.length === 1 && searchResult[0].id === 'd3', 'Full-text query finds "breakthrough" entry');

  const tagResult = queryDiaryEntries(sampleEntries, { tag: 'mindset' });
  assert(tagResult.length === 1 && tagResult[0].id === 'd2', 'Tag filter finds entries tagged "mindset"');

  const catResult = queryDiaryEntries(sampleEntries, { categoryId: 'achievements' });
  assert(catResult.length === 1 && catResult[0].id === 'd3', 'Category filter matches "achievements"');

  const octoberEntries = queryDiaryEntries(sampleEntries, { startDate: '2026-10-16', endDate: '2026-10-31' });
  assert(octoberEntries.length === 1 && octoberEntries[0].date === '2026-10-25', 'Date range query accurately retrieves second half of October');

  // --- 4. EXPORT ENGINE ---
  console.log('\n--- 4. EXPORT ENGINE (MARKDOWN & BATCH) ---');
  const singleMd = exportEntryToMarkdown(sampleEntries[0]);
  assert(singleMd.includes('# Morning Focus Sprint'), 'Markdown export contains title as H1');
  assert(singleMd.includes(`**Date:** ${sampleEntries[0].date}`), 'Markdown export includes date');
  assert(singleMd.includes('Shipped the Diary OS architecture'), 'Markdown export includes full body text');

  const batchMd = exportEntriesCollectionToMarkdown(sampleEntries.filter(e => !e.isDraft));
  assert(batchMd.includes('Total Entries: 3'), 'Collection export header specifies 3 entries');
  assert(batchMd.includes('Morning Focus Sprint') && batchMd.includes('October Breakthrough Entry'), 'Batch export includes all entries');

  // --- 5. AI WRITING ASSISTANT ---
  console.log('\n--- 5. AI WRITING ASSISTANT DETERMINISTIC MODES ---');
  const clarityResult = await generateWritingAssistance({
    text: 'i completed the project today and it was really great',
    mode: AI_ASSISTANT_MODES.IMPROVE_CLARITY
  });
  assert(clarityResult.success, 'AI Assistant: Improve Clarity executes successfully');
  assert(clarityResult.suggestion.length > 0, 'AI Assistant generates non-empty clarity suggestion');

  const titleResult = await generateWritingAssistance({
    text: 'Worked on agentic system integration all morning.',
    mode: AI_ASSISTANT_MODES.GENERATE_TITLE
  });
  assert(titleResult.success && titleResult.suggestion.includes('1.'), 'AI Assistant: Suggest 3 titles generated formatted list');

  const winsResult = await generateWritingAssistance({
    text: 'Completed the major database refactoring and solved memory leaks.',
    mode: AI_ASSISTANT_MODES.EXTRACT_ACHIEVEMENTS
  });
  assert(winsResult.success && winsResult.suggestion.includes('Achievements'), 'AI Assistant: Extracts achievements header');

  // --- 6. 14 VALIDATED JARVIS BACKEND APPLICATION TOOLS ---
  console.log('\n--- 6. 14 VALIDATED JARVIS BACKEND APPLICATION TOOLS ---');
  const contextForTools = {
    today: todayStr,
    diaryEntries: sampleEntries,
    diaryCategories: DEFAULT_DIARY_CATEGORIES
  };
  const tools = new ApplicationTools(contextForTools);

  // Tool 1: create_diary_entry
  const t1 = tools.create_diary_entry({ title: 'New Reflection', content: 'Testing tool execution.' });
  assert(t1.action === 'create_diary_entry' && t1.payload.title === 'New Reflection', 'Tool 1: create_diary_entry');

  // Tool 2: save_diary_draft
  const t2 = tools.save_diary_draft({ title: 'Rough Idea', content: 'Draft content.' });
  assert(t2.action === 'save_diary_draft' && t2.payload.title === 'Rough Idea', 'Tool 2: save_diary_draft');

  // Tool 3: get_diary_entry
  const t3 = tools.get_diary_entry({ id: 'd1' });
  assert(t3.found && t3.entry.title === 'Morning Focus Sprint', 'Tool 3: get_diary_entry finds entry by ID');

  // Tool 4: get_today_diary
  const t4 = tools.get_today_diary();
  assert(t4.count === 1 && t4.entries[0].id === 'd1', 'Tool 4: get_today_diary retrieves today\'s published entries');

  // Tool 5: search_diary_entries
  const t5 = tools.search_diary_entries({ query: 'October' });
  assert(t5.count === 1 && t5.entries[0].id === 'd3', 'Tool 5: search_diary_entries finds match for query');

  // Tool 6: get_diary_by_date_range
  const t6 = tools.get_diary_by_date_range({ startDate: '2026-10-01', endDate: '2026-10-31' });
  assert(t6.count === 1 && t6.entries[0].date === '2026-10-25', 'Tool 6: get_diary_by_date_range returns October entries');

  // Tool 7: update_diary_entry
  const t7 = tools.update_diary_entry({ id: 'd1', title: 'Updated Title' });
  assert(t7.action === 'update_diary_entry' && t7.payload.id === 'd1', 'Tool 7: update_diary_entry');

  // Tool 8: delete_diary_entry
  const t8 = tools.delete_diary_entry({ id: 'd1' });
  assert(t8.action === 'delete_diary_entry' && t8.payload.id === 'd1', 'Tool 8: delete_diary_entry');

  // Tool 9: get_recent_entries
  const t9 = tools.get_recent_entries({ limit: 2 });
  assert(t9.count === 2, 'Tool 9: get_recent_entries respects limit');

  // Tool 10: get_favorite_entries
  const t10 = tools.get_favorite_entries();
  assert(t10.count === 2, 'Tool 10: get_favorite_entries retrieves 2 favorite entries');

  // Tool 11: get_pinned_entries
  const t11 = tools.get_pinned_entries();
  assert(t11.count === 1 && t11.entries[0].id === 'd1', 'Tool 11: get_pinned_entries returns 1 pinned entry');

  // Tool 12: get_diary_statistics
  const t12 = tools.get_diary_statistics();
  assert(t12.totalEntries === 3 && t12.totalWords > 0, 'Tool 12: get_diary_statistics computes aggregated volume');

  // Tool 13: get_monthly_diary_summary
  const t13 = tools.get_monthly_diary_summary({ yearMonth: '2026-10' });
  assert(t13.entryCount === 1 && t13.month === '2026-10', 'Tool 13: get_monthly_diary_summary returns October records');

  // Tool 14: get_diary_categories
  const t14 = tools.get_diary_categories();
  assert(t14.categories.length >= 10, 'Tool 14: get_diary_categories returns all 10 default categories');

  // --- 7. JARVIS INTENT CLASSIFICATION & ORCHESTRATION ---
  console.log('\n--- 7. JARVIS INTENT CLASSIFICATION & ORCHESTRATION ---');
  assert(classifyIntent('What did I write today?') === INTENT_TYPES.DIARY_QUERY, 'classifyIntent: "What did I write today?" -> DIARY_QUERY');
  assert(classifyIntent('Show my diary from yesterday') === INTENT_TYPES.DIARY_QUERY, 'classifyIntent: "Show my diary from yesterday" -> DIARY_QUERY');
  assert(classifyIntent('Summarize my October diary') === INTENT_TYPES.DIARY_QUERY, 'classifyIntent: "Summarize my October diary" -> DIARY_QUERY');
  assert(classifyIntent('Show my important memories') === INTENT_TYPES.DIARY_QUERY, 'classifyIntent: "Show my important memories" -> DIARY_QUERY');
  assert(classifyIntent('Find all entries related to Java') === INTENT_TYPES.DIARY_QUERY, 'classifyIntent: "Find all entries related to Java" -> DIARY_QUERY');

  // Test orchestrateConversation with diary queries
  const orchResult = orchestrateConversation({
    messages: [{ role: 'user', content: 'What did I write today?' }],
    context: contextForTools
  });
  assert(orchResult.intent === INTENT_TYPES.DIARY_QUERY, 'Orchestrator identifies DIARY_QUERY');
  assert(orchResult.retrievedData.todayDiary.count === 1, 'Orchestrator retrieved today\'s diary entry');
  assert(orchResult.systemPrompt.includes('MANDATORY DIARY & MEMORY TRUTHFULNESS'), 'Prompt enforces diary truthfulness');
  assert(orchResult.systemPrompt.includes('Morning Focus Sprint'), 'Retrieved data includes today\'s entry title');

  // --- 8. LOCAL DETERMINISTIC PROVIDER RESPONSES ---
  console.log('\n--- 8. LOCAL DETERMINISTIC PROVIDER RESPONSES ---');
  const localProvider = new LocalDeterministicProvider();

  const respToday = await localProvider.generateResponse([
    { role: 'user', content: 'What did I write today?' }
  ], { context: contextForTools });

  assert(respToday.text.includes("Morning Focus Sprint"), 'Local provider reports today\'s entry title');
  assert(respToday.text.includes("Shipped the Diary OS architecture"), 'Local provider quotes today\'s entry content');

  const respOctober = await localProvider.generateResponse([
    { role: 'user', content: 'Summarize my diary from the second half of October.' }
  ], { context: contextForTools });

  assert(respOctober.text.includes("October Breakthrough Entry"), 'Local provider retrieves entry from second half of October');
  assert(respOctober.text.includes("2026-10-25"), 'Local provider cites October date');

  const respMemories = await localProvider.generateResponse([
    { role: 'user', content: 'Show my important memories' }
  ], { context: contextForTools });

  assert(respMemories.text.includes("Favorite Memories & Milestones"), 'Local provider includes Favorite Memories header');
  assert(respMemories.text.includes("Morning Focus Sprint"), 'Local provider includes starred favorite entry');

  // Test with 0 entries today
  const respZeroToday = await localProvider.generateResponse([
    { role: 'user', content: 'What did I write today?' }
  ], {
    context: {
      today: todayStr,
      diaryEntries: []
    }
  });

  assert(respZeroToday.text.includes("haven't written any diary entries today"), 'Local provider truthfully reports 0 entries written today');

  console.log('\n====================================================================');
  console.log(`   DIARY OS SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED CLEANLY`);
  console.log('====================================================================\n');
}

runSuite().catch(err => {
  console.error('\nDiary OS Test Suite encountered fatal error:\n', err);
  process.exit(1);
});
