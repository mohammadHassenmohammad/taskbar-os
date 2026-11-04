/**
 * TASKBAR OS — DIET OS COMPLETE SYSTEM & JARVIS TOOLS VERIFICATION TEST SUITE
 * 
 * Verifies:
 * 1. Quantity-Based Math & Canonical Units (g, kg, ml, cup, glass, bowl, egg, tbsp, tsp)
 * 2. Cooked vs Raw Rice scaling & hydration distinction
 * 3. Natural Language Meal Parser & NLP Extraction ("two idlis with sambar", "200g cooked rice", etc.)
 * 4. Recipe Calculator & Intake Isolation (recipes/custom foods do NOT contribute until logged)
 * 5. Immediate Recalculation upon entry edit and deletion
 * 6. Authoritative Nutrition Report Truthfulness (Zero-hallucination, strict 0g for unlogged days)
 * 7. All 20 Validated JARVIS Application Tools in ApplicationTools
 */

import { 
  calculateEntryNutrients, 
  calculateDaySummary, 
  calculateRecipeNutrients,
  getAuthoritativeNutritionReport,
  UNIT_WEIGHT_GRAMS
} from '../nutritionEngine.js';
import { parseNaturalFoodDescription, matchFoodItem, extractMealCategory } from '../dietNLPService.js';
import { INITIAL_FOOD_DATABASE } from '../foodDatabase.js';
import { ApplicationTools } from '../../../server/ai/tools/applicationTools.js';
import { classifyIntent, INTENT_TYPES, orchestrateConversation } from '../../../server/ai/orchestrator.js';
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
  console.log('       TASKBAR OS — DIET OS & NUTRITION ENGINE TEST SUITE');
  console.log('====================================================================\n');

  // --------------------------------------------------------------------------
  // TEST SECTION 1: QUANTITY-BASED NUTRITION MATH & CANONICAL UNITS
  // --------------------------------------------------------------------------
  console.log('--- 1. QUANTITY-BASED MATH & CANONICAL CONVERSIONS ---');
  const paneer = INITIAL_FOOD_DATABASE.find(f => f.name.includes('Paneer / Cottage Cheese')) || {
    name: 'Paneer', servingSize: 100, servingUnit: 'g', calories: 265, protein: 18.3, carbs: 3.2, fat: 20.8, fiber: 0, sodium: 18
  };

  const nut100g = calculateEntryNutrients(paneer, 100, 'g');
  assert(nut100g.calories === 265, '100g paneer has exactly 265 kcal');
  assert(nut100g.protein === 18.3, '100g paneer has 18.3g protein');
  assert(nut100g.carbs === 3.2, '100g paneer has 3.2g carbs');
  assert(nut100g.fat === 20.8, '100g paneer has 20.8g fat');

  const nut200g = calculateEntryNutrients(paneer, 200, 'g');
  assert(nut200g.calories === 530, '200g paneer exactly doubles calories to 530 kcal');
  assert(nut200g.protein === 36.6, '200g paneer doubles protein to 36.6g');
  assert(nut200g.carbs === 6.4, '200g paneer doubles carbs to 6.4g');
  assert(nut200g.fat === 41.6, '200g paneer doubles fat to 41.6g');

  const nut1kg = calculateEntryNutrients(paneer, 1, 'kg');
  assert(nut1kg.calories === 2650, '1 kg paneer correctly scales by 10x to 2650 kcal');
  assert(nut1kg.protein === 183, '1 kg paneer correctly scales protein to 183g');

  assert(UNIT_WEIGHT_GRAMS.kg === 1000, '1 kg = 1000g');
  assert(UNIT_WEIGHT_GRAMS.glass === 250, '1 glass = 250g/ml');
  assert(UNIT_WEIGHT_GRAMS.cup === 240, '1 cup = 240g/ml');
  assert(UNIT_WEIGHT_GRAMS.bowl === 250, '1 bowl = 250g/ml');
  assert(UNIT_WEIGHT_GRAMS.tablespoon === 15, '1 tbsp = 15g');
  assert(UNIT_WEIGHT_GRAMS.teaspoon === 5, '1 tsp = 5g');
  assert(UNIT_WEIGHT_GRAMS.egg === 50, '1 medium whole egg = 50g');

  // --------------------------------------------------------------------------
  // TEST SECTION 2: COOKED VS RAW PREPARATION DISTINCTIONS
  // --------------------------------------------------------------------------
  console.log('\n--- 2. COOKED VS RAW RICE & HYDRATION SCALING ---');
  const rawRice = INITIAL_FOOD_DATABASE.find(f => f.name.includes('Rice (Raw / Uncooked)'));
  const cookedRice = INITIAL_FOOD_DATABASE.find(f => f.name.includes('Rice (Cooked / Steamed Basmati)'));

  assert(rawRice && rawRice.rawOrCooked === 'raw', 'Raw rice food item exists with raw state');
  assert(cookedRice && cookedRice.rawOrCooked === 'cooked', 'Cooked basmati rice exists with cooked state');

  const rawNut = calculateEntryNutrients(rawRice, 100, 'g');
  const cookedNut = calculateEntryNutrients(cookedRice, 100, 'g');

  assert(rawNut.calories === 365, '100g raw rice = 365 kcal (dry grain density)');
  assert(cookedNut.calories === 130, '100g cooked steamed rice = 130 kcal (hydrated)');
  assert(rawNut.protein === 7.1, '100g raw rice protein = 7.1g');
  assert(cookedNut.protein === 2.7, '100g cooked rice protein = 2.7g');

  const matchCooked = matchFoodItem('cooked rice', INITIAL_FOOD_DATABASE);
  const matchRaw = matchFoodItem('raw rice', INITIAL_FOOD_DATABASE);
  assert(matchCooked.food.rawOrCooked === 'cooked', 'NLP resolves "cooked rice" to cooked database entry');
  assert(matchRaw.food.rawOrCooked === 'raw', 'NLP resolves "raw rice" to raw database entry');

  // --------------------------------------------------------------------------
  // TEST SECTION 3: NATURAL LANGUAGE MEAL PARSER (NLP ENGINE)
  // --------------------------------------------------------------------------
  console.log('\n--- 3. NATURAL LANGUAGE FOOD LOGGING ENGINE ---');

  // User example 1: "I ate two idlis with sambar"
  const ex1 = parseNaturalFoodDescription('I ate two idlis with sambar', INITIAL_FOOD_DATABASE);
  assert(ex1.isValid === true, 'Parsed "two idlis with sambar" successfully');
  assert(ex1.items.length === 2, 'Extracted exactly 2 items (idlis and sambar)');
  const idliItem = ex1.items.find(i => i.foodName.includes('Idli'));
  const sambarItem = ex1.items.find(i => i.foodName.toLowerCase().includes('sambar') || i.foodName.toLowerCase().includes('sambhar'));
  assert(idliItem && idliItem.quantity === 2 && idliItem.unit === 'piece', 'Extracted 2 pieces of Idli');
  assert(idliItem.nutrients.calories === 130, '2 Idlis = 130 kcal');
  assert(idliItem.nutrients.protein === 4.2, '2 Idlis = 4.2g protein');
  assert(sambarItem && sambarItem.quantity === 1, 'Extracted 1 serving/bowl of Sambar');
  assert(ex1.totals.calories === (idliItem.nutrients.calories + sambarItem.nutrients.calories), 'Totals accurately sum item calories');

  // User example 2: "Log 200 grams of cooked rice"
  const ex2 = parseNaturalFoodDescription('Log 200 grams of cooked rice', INITIAL_FOOD_DATABASE);
  assert(ex2.isValid === true, 'Parsed "Log 200 grams of cooked rice" successfully');
  assert(ex2.items[0].quantity === 200 && ex2.items[0].unit === 'g', 'Quantity = 200, unit = g');
  assert(ex2.items[0].nutrients.calories === 260, '200g cooked rice = 260 kcal');
  assert(ex2.items[0].nutrients.protein === 5.4, '200g cooked rice = 5.4g protein');

  // User example 3: "I had one banana and a glass of milk"
  const ex3 = parseNaturalFoodDescription('I had one banana and a glass of milk', INITIAL_FOOD_DATABASE);
  assert(ex3.isValid === true, 'Parsed "one banana and a glass of milk" successfully');
  assert(ex3.items.length === 2, 'Extracted 2 items (banana and milk)');
  const bananaItem = ex3.items.find(i => i.foodName.toLowerCase().includes('banana'));
  const milkItem = ex3.items.find(i => i.foodName.toLowerCase().includes('milk'));
  assert(bananaItem && bananaItem.quantity === 1, 'Extracted 1 banana');
  assert(milkItem && milkItem.unit === 'glass', 'Extracted glass of milk');
  assert(milkItem.nutrients.protein >= 7, 'Milk protein >= 7g per glass');

  // User example 4: "Add two chapatis and dal to lunch"
  const ex4 = parseNaturalFoodDescription('Add two chapatis and dal to lunch', INITIAL_FOOD_DATABASE);
  assert(ex4.isValid === true, 'Parsed "two chapatis and dal to lunch" successfully');
  assert(ex4.mealType === 'Lunch', 'Accurately classified meal category as Lunch');
  assert(ex4.items.length === 2, 'Extracted 2 items (chapati and dal)');
  const chapatiItem = ex4.items.find(i => i.foodName.toLowerCase().includes('roti') || i.foodName.toLowerCase().includes('chapati'));
  assert(chapatiItem && chapatiItem.quantity === 2, 'Extracted 2 chapatis');

  // User example 5: "I ate 150 grams of paneer"
  const ex5 = parseNaturalFoodDescription('I ate 150 grams of paneer', INITIAL_FOOD_DATABASE);
  assert(ex5.isValid === true, 'Parsed "150 grams of paneer" successfully');
  assert(ex5.items[0].quantity === 150 && ex5.items[0].unit === 'g', 'Extracted 150g paneer');
  assert(ex5.items[0].nutrients.calories === Math.round(265 * 1.5), '150g paneer calories calculated correctly');

  assert(extractMealCategory('breakfast: idli') === 'Breakfast', 'extractMealCategory: Breakfast');
  assert(extractMealCategory('lunch: chicken curry') === 'Lunch', 'extractMealCategory: Lunch');
  assert(extractMealCategory('dinner: chapati and dal') === 'Dinner', 'extractMealCategory: Dinner');
  assert(extractMealCategory('evening snack: almonds') === 'Evening Snack', 'extractMealCategory: Evening Snack');

  // --------------------------------------------------------------------------
  // TEST SECTION 4: RECIPE CALCULATOR & INTAKE ISOLATION
  // --------------------------------------------------------------------------
  console.log('\n--- 4. RECIPE CALCULATOR & CONSUMPTION ISOLATION ---');
  const oats = INITIAL_FOOD_DATABASE.find(f => f.name.includes('Oats (Rolled Dry)'));
  const milk = INITIAL_FOOD_DATABASE.find(f => f.name.includes('Cow Milk (Whole'));
  const banana = INITIAL_FOOD_DATABASE.find(f => f.name.includes('Banana'));

  const ingredients = [
    { food: oats, quantity: 100, unit: 'g' },      // 389 kcal, 16.9g protein
    { food: milk, quantity: 1, unit: 'glass' },     // 152 kcal, 8.0g protein
    { food: banana, quantity: 1, unit: 'piece' }    // 105 kcal, 1.3g protein
  ];

  const { total, perServing } = calculateRecipeNutrients(ingredients, 2);
  assert(total.calories === (389 + 152 + 105), 'Recipe total calories correctly calculated');
  assert(perServing.calories === Math.round(total.calories / 2), 'Per-serving calories equals half of total');
  assert(perServing.protein === Math.round(((16.9 + 8.0 + 1.3) / 2) * 10) / 10, 'Per-serving protein calculated precisely');

  const isolatedState = {
    dietEntries: {},
    recipes: [
      { id: 'rec_1', name: 'Protein Oatmeal', servings: 2, totals: total, perServing }
    ]
  };

  const isolatedReport = getAuthoritativeNutritionReport(isolatedState, '2026-11-03');
  assert(isolatedReport.entryCount === 0, 'Saved recipes do NOT increment entryCount');
  assert(isolatedReport.totalCalories === 0, 'Saved recipes do NOT add to daily consumed calories');
  assert(isolatedReport.totalProtein === 0, 'Saved recipes do NOT add to daily consumed protein');
  assert(isolatedReport.dataAvailabilityStatus === 'NO_FOOD_LOGGED_TODAY', 'Truthful status returned when unlogged');

  // --------------------------------------------------------------------------
  // TEST SECTION 5: IMMEDIATE RECALCULATION & TRUTHFULNESS
  // --------------------------------------------------------------------------
  console.log('\n--- 5. IMMEDIATE RECALCULATION & ZERO-HALLUCINATION TRUTHFULNESS ---');
  const testDate = '2026-11-03';
  const dynamicState = {
    dietEntries: {
      [testDate]: [
        {
          id: 'ent_1',
          foodName: 'Steamed Idli',
          quantity: 2,
          unit: 'piece',
          calculatedNutrients: { calories: 130, protein: 4.2, carbs: 27, fat: 0.4 }
        }
      ]
    },
    dietGoals: { calories: 2200, protein: 130 }
  };

  let rep = getAuthoritativeNutritionReport(dynamicState, testDate);
  assert(rep.totalCalories === 130, 'Report displays 130 kcal for 2 idlis');
  assert(rep.totalProtein === 4.2, 'Report displays 4.2g protein for 2 idlis');

  // Update quantity (edit entry)
  dynamicState.dietEntries[testDate][0].quantity = 4;
  dynamicState.dietEntries[testDate][0].calculatedNutrients = { calories: 260, protein: 8.4, carbs: 54, fat: 0.8 };
  rep = getAuthoritativeNutritionReport(dynamicState, testDate);
  assert(rep.totalCalories === 260, 'Updated quantity immediately recalcs to 260 kcal');
  assert(rep.totalProtein === 8.4, 'Updated quantity immediately recalcs to 8.4g protein');

  // Delete entry
  dynamicState.dietEntries[testDate] = [];
  rep = getAuthoritativeNutritionReport(dynamicState, testDate);
  assert(rep.totalCalories === 0, 'Deleted entry immediately drops total calories to 0');
  assert(rep.totalProtein === 0, 'Deleted entry immediately drops protein to 0g');
  assert(rep.dataAvailabilityStatus === 'NO_FOOD_LOGGED_TODAY', 'Status reverts to NO_FOOD_LOGGED_TODAY');

  // --------------------------------------------------------------------------
  // TEST SECTION 6: 20 VALIDATED JARVIS APPLICATION TOOLS
  // --------------------------------------------------------------------------
  console.log('\n--- 6. 20 VALIDATED JARVIS BACKEND APPLICATION TOOLS ---');
  const toolsContext = {
    today: testDate,
    dietEntries: {
      [testDate]: [
        {
          id: 'e_1',
          foodName: 'Steamed Idli (Rice & Urad Dal)',
          meal: 'Breakfast',
          quantity: 2,
          unit: 'piece',
          calculatedNutrients: { calories: 130, protein: 4.2, carbs: 27, fat: 0.4, fiber: 1.6 }
        },
        {
          id: 'e_2',
          foodName: 'South Indian Sambar (Lentil & Veg Stew)',
          meal: 'Breakfast',
          quantity: 1,
          unit: 'bowl',
          calculatedNutrients: { calories: 125, protein: 5.5, carbs: 18.5, fat: 3.2, fiber: 4.8 }
        }
      ]
    },
    dietGoals: { calories: 2200, protein: 130, carbs: 250, fat: 65, fiber: 30 },
    recipes: [
      { id: 'r_1', name: 'Protein Oats', servings: 1, totals: { calories: 350, protein: 25 } }
    ],
    nutritionPreferences: {
      dietaryPreference: 'vegetarian',
      aiSuggestionsEnabled: true
    }
  };

  const tools = new ApplicationTools(toolsContext);

  // Tool 1: search_food
  const t1 = tools.search_food({ query: 'idli' });
  assert(t1.count > 0 && t1.foods[0].name.includes('Idli'), 'Tool 1: search_food');

  // Tool 2: get_food_details
  const t2 = tools.get_food_details({ foodId: 'food_s1' });
  assert(t2.found === true && t2.food.calories === 65, 'Tool 2: get_food_details');

  // Tool 3: calculate_food_nutrition
  const t3 = tools.calculate_food_nutrition({ foodId: 'food_s1', quantity: 3, unit: 'piece' });
  assert(t3.success === true && t3.nutrients.calories === 195, 'Tool 3: calculate_food_nutrition');

  // Tool 4: preview_meal
  const t4 = tools.preview_meal({ text: 'two idlis with sambar' });
  assert(t4.success === true && t4.items.length === 2, 'Tool 4: preview_meal');

  // Tool 5: log_food
  const t5 = tools.log_food({ foodName: 'Banana', quantity: 1, unit: 'piece' });
  assert(t5.action === 'log_food' && t5.payload.foodName === 'Banana', 'Tool 5: log_food');

  // Tool 6: log_meal
  const t6 = tools.log_meal({ mealType: 'Breakfast', items: [{ foodName: 'Idli', quantity: 2 }] });
  assert(t6.action === 'log_meal' && t6.payload.mealType === 'Breakfast', 'Tool 6: log_meal');

  // Tool 7: update_food_entry
  const t7 = tools.update_food_entry({ id: 'e_1', quantity: 3 });
  assert(t7.action === 'update_food_entry' && t7.payload.quantity === 3, 'Tool 7: update_food_entry');

  // Tool 8: delete_food_entry
  const t8 = tools.delete_food_entry({ id: 'e_1' });
  assert(t8.action === 'delete_food_entry' && t8.payload.id === 'e_1', 'Tool 8: delete_food_entry');

  // Tool 9: get_today_food_entries
  const t9 = tools.get_today_food_entries();
  assert(t9.count === 2 && t9.totals.calories === 255, 'Tool 9: get_today_food_entries');

  // Tool 10: get_meal_details
  const t10 = tools.get_meal_details({ mealType: 'Breakfast' });
  assert(t10.itemCount === 2 && t10.totals.calories === 255, 'Tool 10: get_meal_details');

  // Tool 11: get_daily_nutrition
  const t11 = tools.get_daily_nutrition({ date: testDate });
  assert(t11.totalCalories === 255 && t11.totalProtein === 9.7, 'Tool 11: get_daily_nutrition');

  // Tool 12: get_weekly_nutrition
  const t12 = tools.get_weekly_nutrition();
  assert(t12.windowDays === 7 && t12.loggedDaysCount === 1, 'Tool 12: get_weekly_nutrition');

  // Tool 13: get_monthly_nutrition
  const t13 = tools.get_monthly_nutrition();
  assert(t13.windowDays === 30, 'Tool 13: get_monthly_nutrition');

  // Tool 14: get_nutrition_history
  const t14 = tools.get_nutrition_history({ days: 3 });
  assert(t14.history.length === 3, 'Tool 14: get_nutrition_history');

  // Tool 15: get_nutrition_summary
  const t15 = tools.get_nutrition_summary();
  assert(t15.entryCount === 2, 'Tool 15: get_nutrition_summary');

  // Tool 16: create_custom_food
  const t16 = tools.create_custom_food({ name: 'Homemade Protein Bar', calories: 250 });
  assert(t16.action === 'create_custom_food', 'Tool 16: create_custom_food');

  // Tool 17: create_recipe
  const t17 = tools.create_recipe({ name: 'Veggie Bowl', servings: 2 });
  assert(t17.action === 'create_recipe', 'Tool 17: create_recipe');

  // Tool 18: get_saved_recipes
  const t18 = tools.get_saved_recipes();
  assert(t18.count === 1 && t18.recipes[0].name === 'Protein Oats', 'Tool 18: get_saved_recipes');

  // Tool 19: get_nutrition_goals
  const t19 = tools.get_nutrition_goals();
  assert(t19.targetCalories === 2200 && t19.targetProtein === 130, 'Tool 19: get_nutrition_goals');

  // Tool 20: update_nutrition_preferences
  const t20 = tools.update_nutrition_preferences({ dietaryPreference: 'vegetarian' });
  assert(t20.action === 'update_nutrition_preferences' && t20.payload.dietaryPreference === 'vegetarian', 'Tool 20: update_nutrition_preferences');

  console.log('\n--- 7. INTENT CLASSIFICATION & DIET QUERY MATCHING ---');
  assert(classifyIntent('list everything that I have eaten today') === INTENT_TYPES.DIET_QUERY, 'classifyIntent: "list everything that I have eaten today" -> DIET_QUERY');
  assert(classifyIntent('what did I eat today') === INTENT_TYPES.DIET_QUERY, 'classifyIntent: "what did I eat today" -> DIET_QUERY');
  assert(classifyIntent('what have I eaten today') === INTENT_TYPES.DIET_QUERY, 'classifyIntent: "what have I eaten today" -> DIET_QUERY');
  assert(classifyIntent('what have I eaten') === INTENT_TYPES.DIET_QUERY, 'classifyIntent: "what have I eaten" -> DIET_QUERY');
  assert(classifyIntent('what I ate') === INTENT_TYPES.DIET_QUERY, 'classifyIntent: "what I ate" -> DIET_QUERY');
  assert(classifyIntent('list my meals') === INTENT_TYPES.DIET_QUERY, 'classifyIntent: "list my meals" -> DIET_QUERY');
  assert(classifyIntent('how many calories did I eat') === INTENT_TYPES.DIET_QUERY, 'classifyIntent: "how many calories did I eat" -> DIET_QUERY');

  console.log('\n--- 8. ORCHESTRATION & LOCAL PROVIDER DETAILED MEAL ENUMERATION ---');
  const contextWithMeals = {
    today: '2026-11-04',
    dietEntries: {
      '2026-11-04': [
        {
          id: 'meal-1',
          foodName: 'Idli with Sambar',
          meal: 'Breakfast',
          quantity: 2,
          unit: 'pieces',
          calculatedNutrients: { calories: 130, protein: 4.2, carbs: 26, fat: 0.8 }
        },
        {
          id: 'meal-2',
          foodName: 'Cooked Basmati Rice',
          meal: 'Lunch',
          quantity: 150,
          unit: 'g',
          calculatedNutrients: { calories: 195, protein: 4.1, carbs: 42, fat: 0.6 }
        },
        {
          id: 'meal-3',
          foodName: 'Paneer Curry',
          meal: 'Lunch',
          quantity: 150,
          unit: 'g',
          calculatedNutrients: { calories: 390, protein: 21.0, carbs: 6.5, fat: 31.0 }
        }
      ]
    },
    dietGoals: {
      targetCalories: 2100,
      targetProtein: 140
    }
  };

  // Test orchestrator conversation prompt with multiple meals
  const orchResult = orchestrateConversation({
    messages: [{ role: 'user', content: 'list everything that I have eaten today' }],
    context: contextWithMeals
  });

  assert(orchResult.intent === INTENT_TYPES.DIET_QUERY, 'Orchestrator identifies DIET_QUERY for "list everything that I have eaten today"');
  assert(orchResult.retrievedData.verifiedNutritionReport.entryCount === 3, 'Orchestrator retrieved all 3 genuine logged meals');
  assert(orchResult.systemPrompt.includes('Idli with Sambar'), 'Prompt includes Idli with Sambar');
  assert(orchResult.systemPrompt.includes('Cooked Basmati Rice'), 'Prompt includes Cooked Basmati Rice');
  assert(orchResult.systemPrompt.includes('Paneer Curry'), 'Prompt includes Paneer Curry');
  assert(orchResult.systemPrompt.includes('MANDATORY ITEMIZATION REQUIREMENT'), 'Prompt mandates itemizing every meal');
  assert(!orchResult.systemPrompt.includes('chicken biryani'), 'Prompt strictly forbids hallucinating unlogged foods like biryani');

  // Test LocalDeterministicProvider with multiple meals
  const localProvider = new LocalDeterministicProvider();
  const contextForLocal = {
    ...contextWithMeals,
    verifiedNutritionToday: {
      localDate: '2026-11-04',
      entryCount: 3,
      totalCalories: 715,
      totalProtein: 29.3,
      totalCarbs: 74.5,
      totalFat: 32.4,
      targetCalories: 2100,
      targetProtein: 140,
      meals: [
        { name: 'Idli with Sambar', quantity: 2, unit: 'pieces', calories: 130, protein: 4.2, meal: 'Breakfast' },
        { name: 'Cooked Basmati Rice', quantity: 150, unit: 'g', calories: 195, protein: 4.1, meal: 'Lunch' },
        { name: 'Paneer Curry', quantity: 150, unit: 'g', calories: 390, protein: 21.0, meal: 'Lunch' }
      ]
    }
  };

  const localResp = await localProvider.generateResponse([
    { role: 'user', content: 'list everything that I have eaten today' }
  ], { context: contextForLocal });

  assert(localResp.text.includes('Idli with Sambar') && localResp.text.includes('2 pieces'), 'Local provider enumerates Idli with Sambar portion');
  assert(localResp.text.includes('Cooked Basmati Rice') && localResp.text.includes('150 g'), 'Local provider enumerates Cooked Basmati Rice');
  assert(localResp.text.includes('Paneer Curry') && localResp.text.includes('150 g'), 'Local provider enumerates Paneer Curry');
  assert(localResp.text.includes('715 kcal'), 'Local provider calculates exact total calories 715');
  assert(localResp.text.includes('29.3g Protein'), 'Local provider calculates exact total protein 29.3g');
  assert(!localResp.text.toLowerCase().includes('biryani'), 'Local provider never hallucinates biryani');

  // Test LocalDeterministicProvider with 0 meals logged
  const localZeroResp = await localProvider.generateResponse([
    { role: 'user', content: 'list everything that I have eaten today' }
  ], {
    context: {
      today: '2026-11-04',
      verifiedNutritionToday: {
        localDate: '2026-11-04',
        entryCount: 0,
        totalCalories: 0,
        totalProtein: 0,
        meals: []
      }
    }
  });

  assert(localZeroResp.text.includes("haven't logged any meals"), 'Local provider truthfully states 0 meals logged');
  assert(localZeroResp.text.includes("0g"), 'Local provider truthfully states 0g protein');

  console.log('\n====================================================================');
  console.log(`   TEST SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED CLEANLY`);
  console.log('====================================================================\n');
}

runSuite().catch(err => {
  console.error('\nTest Suite encountered fatal error:\n', err);
  process.exit(1);
});
