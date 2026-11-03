/**
 * TASKBAR OS — SYSTEM AUDIT & DATA INTEGRITY VERIFICATION SUITE
 * 
 * Tests:
 * 1. Authoritative Nutrition Engine Truthfulness (Zero-state, Single meal, Edits, Deletion)
 * 2. Multi-day and Template Data Isolation (Recipes & yesterday meals don't leak into today)
 * 3. JARVIS Application Tools Verified Nutrition Parity
 * 4. XP Award & Deletion Reversal Integrity
 * 5. Deterministic AI Truthfulness on Zero-State Nutrition
 */

import { 
  getAuthoritativeNutritionReport, 
  calculateDaySummary,
  calculateEntryNutrients 
} from '../nutritionEngine.js';

import { 
  processXpAward, 
  processXpReversal, 
  reconcileXpLedger 
} from '../xpService.js';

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

async function runAuditSuite() {
  console.log('\n======================================================');
  console.log('   TASKBAR OS — AUDIT & DATA INTEGRITY TEST SUITE');
  console.log('======================================================\n');

  const todayStr = new Date().toISOString().split('T')[0];
  const yesterdayStr = new Date(Date.now() - 86400000).toISOString().split('T')[0];

  // --------------------------------------------------------------------------
  // TEST SECTION 1: EMPTY DIET ZERO-STATE (THE 110g PROTEIN ROOT CAUSE GUARD)
  // --------------------------------------------------------------------------
  console.log('--- 1. EMPTY DIET INTEGRITY (ZERO FOOD LOGGED) ---');
  const emptyState = {
    dietEntries: {},
    dietGoals: { targetCalories: 2200, targetProtein: 130, targetCarbs: 250, targetFat: 65 }
  };

  const emptyReport = getAuthoritativeNutritionReport(emptyState, todayStr);
  assert(emptyReport.entryCount === 0, 'Empty state has exactly 0 entries');
  assert(emptyReport.totalProtein === 0, 'Empty state has exactly 0g protein');
  assert(emptyReport.totalCalories === 0, 'Empty state has exactly 0 calories');
  assert(emptyReport.isLoggedToday === false, 'isLoggedToday is strictly false');
  assert(emptyReport.dataAvailabilityStatus === 'NO_FOOD_LOGGED_TODAY', 'Status is NO_FOOD_LOGGED_TODAY');
  assert(emptyReport.targetProtein === 130, 'Preserves target protein for comparison');

  // --------------------------------------------------------------------------
  // TEST SECTION 2: LOGGING, EDITING & DELETING FOOD ENTRIES
  // --------------------------------------------------------------------------
  console.log('\n--- 2. LOGGING, EDITING & DELETING MEALS ---');
  // 100g Chicken breast: 165 kcal, 31g protein, 0g carbs, 3.6g fat
  const chickenBreast = {
    id: 'food_1',
    name: 'Chicken Breast',
    calories: 165,
    protein: 31,
    carbs: 0,
    fat: 3.6,
    servingSize: 100,
    servingUnit: 'g'
  };

  // User logs 200g of chicken breast
  const computed200g = calculateEntryNutrients(chickenBreast, 200, 'g');
  assert(computed200g.protein === 62, '200g chicken breast is exactly 62g protein');
  assert(computed200g.calories === 330, '200g chicken breast is exactly 330 kcal');

  const stateWith1Meal = {
    dietEntries: {
      [todayStr]: [
        {
          id: 'entry_1',
          foodId: 'food_1',
          foodName: 'Chicken Breast',
          meal: 'lunch',
          quantity: 200,
          unit: 'g',
          calories: computed200g.calories,
          protein: computed200g.protein,
          carbs: computed200g.carbs,
          fat: computed200g.fat
        }
      ]
    },
    dietGoals: { targetCalories: 2200, targetProtein: 130 }
  };

  const reportWith1Meal = getAuthoritativeNutritionReport(stateWith1Meal, todayStr);
  assert(reportWith1Meal.entryCount === 1, 'Entry count is 1');
  assert(reportWith1Meal.totalProtein === 62, 'Total protein is exactly 62g');
  assert(reportWith1Meal.totalCalories === 330, 'Total calories is 330 kcal');
  assert(reportWith1Meal.isLoggedToday === true, 'isLoggedToday is true');
  assert(reportWith1Meal.dataAvailabilityStatus === 'LOGGED_DATA_AVAILABLE', 'Status is LOGGED_DATA_AVAILABLE');

  // Edit quantity to 100g
  const computed100g = calculateEntryNutrients(chickenBreast, 100, 'g');
  const stateEdited = {
    ...stateWith1Meal,
    dietEntries: {
      [todayStr]: [
        {
          ...stateWith1Meal.dietEntries[todayStr][0],
          quantity: 100,
          calories: computed100g.calories,
          protein: computed100g.protein
        }
      ]
    }
  };

  const reportEdited = getAuthoritativeNutritionReport(stateEdited, todayStr);
  assert(reportEdited.totalProtein === 31, 'Edited quantity recalculates protein to 31g');
  assert(reportEdited.totalCalories === 165, 'Edited quantity recalculates calories to 165');

  // Delete meal
  const stateDeleted = {
    ...stateWith1Meal,
    dietEntries: {
      [todayStr]: []
    }
  };
  const reportDeleted = getAuthoritativeNutritionReport(stateDeleted, todayStr);
  assert(reportDeleted.entryCount === 0, 'Entry count after deletion is 0');
  assert(reportDeleted.totalProtein === 0, 'Total protein after deletion returns to 0g');
  assert(reportDeleted.totalCalories === 0, 'Total calories after deletion returns to 0');
  assert(reportDeleted.isLoggedToday === false, 'isLoggedToday after deletion is false');

  // --------------------------------------------------------------------------
  // TEST SECTION 3: MULTI-DAY AND TEMPLATE DATA ISOLATION
  // --------------------------------------------------------------------------
  console.log('\n--- 3. DATA ISOLATION (YESTERDAY & TEMPLATES DO NOT CONTAMINATE TODAY) ---');
  const stateYesterday = {
    dietEntries: {
      [yesterdayStr]: [
        {
          id: 'entry_y1',
          foodName: 'Heavy Steak',
          meal: 'dinner',
          quantity: 300,
          calories: 800,
          protein: 80,
          carbs: 0,
          fat: 50
        }
      ],
      [todayStr]: []
    },
    customFoods: [
      { id: 'cf_1', name: 'Protein Powder', protein: 25, calories: 120 }
    ],
    mealTemplates: [
      { id: 'mt_1', name: 'Post-workout Shake', totalProtein: 50 }
    ]
  };

  const reportTodayIsolated = getAuthoritativeNutritionReport(stateYesterday, todayStr);
  assert(reportTodayIsolated.entryCount === 0, 'Today has 0 entries despite yesterday dinner and templates');
  assert(reportTodayIsolated.totalProtein === 0, 'Today protein is 0g (no leakage from yesterday 80g)');
  assert(reportTodayIsolated.totalCalories === 0, 'Today calories is 0 (no leakage)');

  // --------------------------------------------------------------------------
  // TEST SECTION 4: JARVIS APPLICATION TOOLS GET_VERIFIED_NUTRITION
  // --------------------------------------------------------------------------
  console.log('\n--- 4. JARVIS APPLICATION TOOLS GET_VERIFIED_NUTRITION ---');
  const jarvisToolsEmpty = new ApplicationTools({
    dietEntries: {},
    dietGoals: { targetCalories: 2000, targetProtein: 120 }
  });

  const toolResultEmpty = jarvisToolsEmpty.getVerifiedNutrition({ date: todayStr });
  assert(toolResultEmpty.entryCount === 0, 'Tool returns entryCount: 0');
  assert(toolResultEmpty.totalProtein === 0, 'Tool returns totalProtein: 0');
  assert(toolResultEmpty.isLoggedToday === false, 'Tool returns isLoggedToday: false');
  assert(toolResultEmpty.message.includes('0 meals/foods logged'), 'Tool message clearly communicates zero logged items');

  const jarvisToolsLogged = new ApplicationTools({
    dietEntries: {
      [todayStr]: [
        { id: 'e1', foodName: 'Eggs & Toast', meal: 'breakfast', calories: 400, protein: 24, carbs: 35, fat: 16 }
      ]
    },
    dietGoals: { targetCalories: 2000, targetProtein: 120 }
  });

  const toolResultLogged = jarvisToolsLogged.getVerifiedNutrition({ date: todayStr });
  assert(toolResultLogged.entryCount === 1, 'Tool returns entryCount: 1');
  assert(toolResultLogged.totalProtein === 24, 'Tool returns totalProtein: 24');
  assert(toolResultLogged.isLoggedToday === true, 'Tool returns isLoggedToday: true');
  assert(toolResultLogged.meals.length === 1 && toolResultLogged.meals[0].meal === 'breakfast', 'Tool correctly records breakfast');

  // --------------------------------------------------------------------------
  // TEST SECTION 5: XP AWARDS & DELETION REVERSAL INTEGRITY
  // --------------------------------------------------------------------------
  console.log('\n--- 5. XP REWARD & DELETION REVERSAL INTEGRITY ---');
  let currentXp = 0;
  let ledger = [];

  // Award XP for completing task
  const taskId = 'task_leetcode_1';
  const awardResult = processXpAward(ledger, {
    amount: 50,
    category: 'Missions',
    description: 'Completed task: Leet code',
    sourceId: taskId
  });

  assert(awardResult.allowed === true, 'Task completion awards XP');
  ledger.push(awardResult.transaction);
  currentXp += awardResult.transaction.amount;
  assert(currentXp === 50, 'Total XP is now 50');

  // Re-awarding same task should fail (anti-farming idempotency)
  const duplicateAward = processXpAward(ledger, {
    amount: 50,
    category: 'Missions',
    description: 'Completed task: Leet code',
    sourceId: taskId
  });
  assert(duplicateAward.allowed === false, 'Duplicate completion does not award XP');
  assert(currentXp === 50, 'XP unchanged on duplicate');

  // Reversing XP on task deletion
  const reversalResult = processXpReversal(ledger, taskId, 'Task Deleted');
  assert(reversalResult.allowed === true, 'Reversal on deletion succeeded');
  ledger.push(reversalResult.transaction);
  currentXp += reversalResult.transaction.amount;
  assert(currentXp === 0, 'Total XP cleanly decremented back to 0');

  // Ledger reconciliation check
  const reconciled = reconcileXpLedger(currentXp, ledger);
  assert(reconciled.reconciledXp === 0, 'Reconciled ledger confirms net XP is 0');

  // --------------------------------------------------------------------------
  // TEST SECTION 6: LOCAL DETERMINISTIC AI FALLBACK TRUTHFULNESS
  // --------------------------------------------------------------------------
  console.log('\n--- 6. LOCAL AI FALLBACK ON ZERO PROTEIN ---');
  const localAI = new LocalDeterministicProvider();
  const contextZeroDiet = {
    verifiedNutritionToday: {
      isLoggedToday: false,
      entryCount: 0,
      totalProtein: 0,
      totalCalories: 0,
      targetProtein: 140
    }
  };

  const fallbackRespObj = await localAI.generateResponse(
    [{ role: 'user', content: 'How much protein did I take today?' }],
    { context: contextZeroDiet }
  );
  const fallbackProteinResponse = typeof fallbackRespObj === 'string' ? fallbackRespObj : (fallbackRespObj.text || fallbackRespObj.content || '');
  assert(fallbackProteinResponse.includes('0g') || fallbackProteinResponse.includes('0 grams') || fallbackProteinResponse.includes('haven\'t logged'), 'Local fallback truthfully states 0g / not logged');
  assert(!fallbackProteinResponse.includes('110g') && !fallbackProteinResponse.includes('110 grams'), 'Local fallback NEVER hallucinates 110g');

  console.log('\n======================================================');
  console.log(` ALL ${totalTests} SYSTEM INTEGRITY TESTS PASSED SUCCESSFULLY!`);
  console.log('======================================================\n');
}

runAuditSuite().catch(err => {
  console.error(err);
  process.exit(1);
});
