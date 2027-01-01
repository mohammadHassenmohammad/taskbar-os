import { INITIAL_FOOD_DATABASE } from './foodDatabase.js';
import { calculateEntryNutrients } from './nutritionEngine.js';

// Number words mapping
const NUMBER_WORDS = {
  'one hundred fifty': 150,
  'two hundred fifty': 250,
  'three hundred fifty': 350,
  'four hundred fifty': 450,
  'one hundred': 100,
  'two hundred': 200,
  'three hundred': 300,
  'four hundred': 400,
  'five hundred': 500,
  'half a dozen': 6,
  'dozen': 12,
  'hundred': 100,
  'thousand': 1000,
  'ninety': 90,
  'eighty': 80,
  'seventy': 70,
  'sixty': 60,
  'fifty': 50,
  'forty': 40,
  'thirty': 30,
  'twenty': 20,
  'nineteen': 19,
  'eighteen': 18,
  'seventeen': 17,
  'sixteen': 16,
  'fifteen': 15,
  'fourteen': 14,
  'thirteen': 13,
  'twelve': 12,
  'eleven': 11,
  'ten': 10,
  'nine': 9,
  'eight': 8,
  'seven': 7,
  'six': 6,
  'five': 5,
  'four': 4,
  'three': 3,
  'two': 2,
  'couple': 2,
  'pair': 2,
  'one': 1,
  'single': 1,
  'a': 1,
  'an': 1,
  'half': 0.5,
  'zero': 0
};

// Common unit tokens and canonical unit IDs
const UNIT_MAP = {
  'g': 'g', 'gram': 'g', 'grams': 'g', 'gm': 'g', 'gms': 'g', 'grm': 'g', 'grms': 'g',
  'kg': 'kg', 'kilo': 'kg', 'kilogram': 'kg', 'kilograms': 'kg', 'kgs': 'kg',
  'ml': 'ml', 'milliliter': 'ml', 'milliliters': 'ml',
  'l': 'glass', 'liter': 'glass', 'liters': 'glass', 'litre': 'glass', 'litres': 'glass',
  'cup': 'cup', 'cups': 'cup',
  'glass': 'glass', 'glasses': 'glass',
  'bowl': 'bowl', 'bowls': 'bowl', 'katori': 'bowl', 'katoris': 'bowl',
  'piece': 'piece', 'pieces': 'piece', 'pc': 'piece', 'pcs': 'piece',
  'plate': 'serving', 'plates': 'serving', 'serving': 'serving', 'servings': 'serving',
  'tbsp': 'tablespoon', 'tablespoon': 'tablespoon', 'tablespoons': 'tablespoon',
  'tsp': 'teaspoon', 'teaspoon': 'teaspoon', 'teaspoons': 'teaspoon',
  'egg': 'egg', 'eggs': 'egg',
  'scoop': 'serving', 'scoops': 'serving'
};

// Direct aliases for high-frequency Indian & international foods
export const COMMON_FOOD_ALIASES = [
  { keywords: ['idli', 'idlis', 'idly'], targetId: 'food_s1', defaultUnit: 'piece', defaultQty: 2 },
  { keywords: ['plain dosa', 'sada dosa', 'dosa', 'dosai'], targetId: 'food_s2', defaultUnit: 'piece', defaultQty: 1 },
  { keywords: ['masala dosa'], targetId: 'food_s3', defaultUnit: 'piece', defaultQty: 1 },
  { keywords: ['sambar', 'sambhar', 'sambaar'], targetId: 'food_s1d', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['coconut chutney', 'chutney'], targetId: 'food_s1b', defaultUnit: 'serving', defaultQty: 1 },
  { keywords: ['tomato chutney'], targetId: 'food_s1c', defaultUnit: 'serving', defaultQty: 1 },
  { keywords: ['rasam'], targetId: 'food_s1e', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['vada', 'medu vada'], targetId: 'food_s4', defaultUnit: 'piece', defaultQty: 1 },
  { keywords: ['poha'], targetId: 'food_s5', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['upma'], targetId: 'food_s6', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['roti with ghee', 'chapati with ghee', 'ghee roti'], targetId: 'food_4b', defaultUnit: 'piece', defaultQty: 2 },
  { keywords: ['chapati', 'chapatis', 'roti', 'rotis', 'phulka', 'phulkas'], targetId: 'food_4', defaultUnit: 'piece', defaultQty: 2 },
  { keywords: ['aloo paratha', 'paratha'], targetId: 'food_4c', defaultUnit: 'piece', defaultQty: 1 },
  { keywords: ['paneer paratha'], targetId: 'food_4d', defaultUnit: 'piece', defaultQty: 1 },
  { keywords: ['dal tadka', 'yellow dal', 'toor dal', 'moong dal', 'dal', 'daal', 'dhal'], targetId: 'food_18', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['dal makhani'], targetId: 'food_19', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['raw rice', 'uncooked rice'], targetId: 'food_1', defaultUnit: 'g', defaultQty: 100 },
  { keywords: ['cooked rice', 'white rice', 'steamed rice', 'basmati rice', 'rice'], targetId: 'food_2', defaultUnit: 'g', defaultQty: 150 },
  { keywords: ['brown rice'], targetId: 'food_3', defaultUnit: 'g', defaultQty: 150 },
  { keywords: ['khichdi'], targetId: 'food_6', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['paneer butter masala'], targetId: 'food_20', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['palak paneer'], targetId: 'food_21', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['raw paneer', 'fresh paneer', 'paneer', 'cottage cheese'], targetId: 'food_12', defaultUnit: 'g', defaultQty: 100 },
  { keywords: ['curd', 'dahi', 'yogurt'], targetId: 'food_25', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['whole milk', 'cow milk', 'milk'], targetId: 'food_dairy_milk1', defaultUnit: 'glass', defaultQty: 1 },
  { keywords: ['toned milk'], targetId: 'food_dairy_milk2', defaultUnit: 'glass', defaultQty: 1 },
  { keywords: ['banana', 'bananas'], targetId: 'food_f1', defaultUnit: 'piece', defaultQty: 1 },
  { keywords: ['apple', 'apples'], targetId: 'food_f2', defaultUnit: 'piece', defaultQty: 1 },
  { keywords: ['egg white', 'egg whites'], targetId: 'food_10', defaultUnit: 'egg', defaultQty: 2 },
  { keywords: ['boiled egg', 'boiled eggs', 'egg', 'eggs'], targetId: 'food_9', defaultUnit: 'egg', defaultQty: 2 },
  { keywords: ['egg bhurji'], targetId: 'food_9b', defaultUnit: 'serving', defaultQty: 1 },
  { keywords: ['chicken biryani', 'chicken dum biryani', 'murgh biryani'], targetId: 'food_4h', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['mutton biryani', 'gosht biryani'], targetId: 'food_4h', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['veg biryani', 'vegetable biryani', 'dum biryani', 'biryani'], targetId: 'food_4g', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['chicken curry'], targetId: 'food_meat_curry1', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['fish curry'], targetId: 'food_meat_curry2', defaultUnit: 'bowl', defaultQty: 1 },
  { keywords: ['raw chicken', 'chicken breast raw'], targetId: 'food_7', defaultUnit: 'g', defaultQty: 150 },
  { keywords: ['cooked chicken', 'grilled chicken', 'chicken breast', 'chicken'], targetId: 'food_8', defaultUnit: 'g', defaultQty: 150 },
  { keywords: ['whey', 'protein scoop', 'whey protein'], targetId: 'food_14', defaultUnit: 'serving', defaultQty: 1 },
  { keywords: ['oats', 'rolled oats'], targetId: 'food_s7', defaultUnit: 'g', defaultQty: 50 },
  { keywords: ['soya chunks'], targetId: 'food_11', defaultUnit: 'g', defaultQty: 50 }
];

/**
 * Infers default meal type based on local time of day.
 */
export function getDefaultMealTypeByHour(date = new Date()) {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return 'Breakfast';
  if (hour >= 11 && hour < 16) return 'Lunch';
  if (hour >= 16 && hour < 19) return 'Evening Snack';
  if (hour >= 19 && hour <= 23) return 'Dinner';
  return 'Morning Snack';
}

/**
 * Extracts meal category from natural text.
 */
export function extractMealCategory(text = '') {
  const lower = text.toLowerCase();
  if (lower.match(/\b(breakfast|nashta|tiffin)\b/i)) return 'Breakfast';
  if (lower.match(/\b(morning snack)\b/i)) return 'Morning Snack';
  if (lower.match(/\b(lunch|noon meal|dopahar)\b/i)) return 'Lunch';
  if (lower.match(/\b(evening snack|evening tea|chai time|snack|snacks)\b/i)) return 'Evening Snack';
  if (lower.match(/\b(dinner|raat ka khana|supper)\b/i)) return 'Dinner';
  if (lower.match(/\b(post workout|post-workout|post gym)\b/i)) return 'Post Workout';
  return null;
}

/**
 * Splits text into individual food clause tokens.
 */
function splitMealClauses(text = '') {
  // Clean prefix phrases
  let clean = text
    .replace(/^(i have it|i have had|i had|i have eaten|i ate|i consumed|i drank|please log|can you log|log it|log this|log meal|log food|log|add|record|track|for (breakfast|lunch|dinner|snack))\s+/i, '')
    .replace(/\s+(log it|log this|track it|track this|record it|save it|please log it|for me|today|for (breakfast|lunch|dinner|snack|morning snack|evening snack)|to (breakfast|lunch|dinner|snack))$/i, '')
    .trim();

  // Split by "and", "with", "along with", "+", ",", "&"
  const rawSegments = clean.split(/\band\b|\bwith\b|\balong with\b|\bplus\b|,|&|\+/i);
  return rawSegments
    .map(s => s.replace(/\b(log it|log this|track it|save it)\b/gi, '').trim())
    .filter(s => s.length > 0);
}

/**
 * Parses quantity and unit from an item clause.
 */
function extractQuantityAndUnit(clause = '', foodItem = null) {
  let text = clause.toLowerCase().trim();
  let quantity = null;
  let unit = null;

  // Clean trailing commands from clause
  text = text.replace(/\b(log it|log this|track it|save it|record it)\b/gi, '').trim();

  // 1. Check for number words at start or within clause
  for (const [word, val] of Object.entries(NUMBER_WORDS)) {
    const wordRegex = new RegExp(`\\b${word}\\b`, 'i');
    if (wordRegex.test(text)) {
      quantity = val;
      text = text.replace(wordRegex, ' ').trim();
      break;
    }
  }

  // 2. Check for numeric digits (e.g. 150, 2, 2.5, 200g)
  const numMatch = text.match(/(\d+(?:\.\d+)?)/);
  if (numMatch && quantity === null) {
    quantity = parseFloat(numMatch[1]);
    text = text.replace(numMatch[1], ' ').trim();
  }

  // 3. Check for unit
  for (const [token, canonicalUnit] of Object.entries(UNIT_MAP)) {
    const unitRegex = new RegExp(`\\b${token}\\b`, 'i');
    if (unitRegex.test(text)) {
      unit = canonicalUnit;
      text = text.replace(unitRegex, ' ').trim();
      break;
    }
  }

  // Clean residual filler words from name
  text = text
    .replace(/\b(of|some|a little|glass of|cup of|plate of|bowl of|piece of|cooked|raw|fresh|steamed|boiled|log it|log this|track it)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    cleanedName: text,
    quantity,
    unit
  };
}

/**
 * Finds the best matching food in database or custom foods.
 */
export function matchFoodItem(searchQuery = '', allFoods = INITIAL_FOOD_DATABASE) {
  const query = searchQuery.toLowerCase().trim();
  if (!query) return null;

  // 1. Direct Alias Match
  for (const alias of COMMON_FOOD_ALIASES) {
    if (alias.keywords.some(k => query.includes(k) || k === query)) {
      const match = allFoods.find(f => f.id === alias.targetId);
      if (match) {
        return {
          food: match,
          defaultUnit: alias.defaultUnit,
          defaultQty: alias.defaultQty,
          confidence: 'exact_alias'
        };
      }
    }
  }

  // 2. Exact Name Match
  const exact = allFoods.find(f => f.name.toLowerCase() === query);
  if (exact) {
    return {
      food: exact,
      defaultUnit: exact.servingUnit || 'g',
      defaultQty: exact.servingSize || 100,
      confidence: 'exact_name'
    };
  }

  // 3. Substring / Token Word Match
  const tokens = query.split(/\s+/).filter(t => t.length > 2);
  let bestFood = null;
  let maxScore = 0;

  for (const food of allFoods) {
    const fName = food.name.toLowerCase();
    let score = 0;

    if (fName.includes(query)) score += 10;
    tokens.forEach(tok => {
      if (fName.includes(tok)) score += 3;
    });

    if (score > maxScore) {
      maxScore = score;
      bestFood = food;
    }
  }

  if (bestFood && maxScore >= 3) {
    return {
      food: bestFood,
      defaultUnit: bestFood.servingUnit || 'g',
      defaultQty: bestFood.servingSize || 100,
      confidence: 'fuzzy'
    };
  }

  return null;
}

/**
 * Main Natural Language Parser: Converts user natural language meal description
 * into a structured meal payload with accurate nutritional calculations.
 * 
 * @param {string} text - User prompt (e.g. "I ate two idlis with sambar")
 * @param {Array} customFoods - Optional user custom foods list
 * @param {Date} [currentTime] - Current local date/time for default meal inference
 * @returns {Object} Structured meal breakdown with items, nutrients, and clarifications
 */
export function parseNaturalFoodDescription(text = '', customFoods = [], currentTime = new Date()) {
  const allFoods = [...(customFoods || []), ...INITIAL_FOOD_DATABASE];
  const mealType = extractMealCategory(text) || getDefaultMealTypeByHour(currentTime);
  const clauses = splitMealClauses(text);

  const parsedItems = [];
  const clarifications = [];

  for (const clause of clauses) {
    const { cleanedName, quantity, unit } = extractQuantityAndUnit(clause);
    const searchTarget = cleanedName.length > 0 ? cleanedName : clause;
    const match = matchFoodItem(searchTarget, allFoods);

    if (match) {
      const food = match.food;
      // Resolve quantity and unit (use parsed if given, else sensible database defaults)
      const finalUnit = unit || match.defaultUnit || food.servingUnit || 'g';
      let finalQty = quantity;

      if (finalQty === null || finalQty === undefined) {
        finalQty = match.defaultQty || food.servingSize || 1;
        clarifications.push({
          foodName: food.name,
          issue: 'assumed_quantity',
          message: `Estimated ${finalQty} ${finalUnit} of ${food.name}. You can adjust the portion if needed.`
        });
      }

      // Check if ambiguous (e.g. "dosa" vs "masala dosa")
      if (searchTarget.toLowerCase() === 'dosa' && food.id === 'food_s2') {
        clarifications.push({
          foodName: food.name,
          issue: 'ambiguity',
          message: 'Parsed as Plain Dosa. If you had Masala Dosa, select it to update the nutrition.'
        });
      }

      const nutrients = calculateEntryNutrients(food, finalQty, finalUnit);

      parsedItems.push({
        foodId: food.id,
        foodName: food.name,
        category: food.category || 'Other',
        quantity: finalQty,
        unit: finalUnit,
        rawOrCooked: food.rawOrCooked || 'cooked',
        nutrients,
        food
      });
    } else {
      // Unrecognized food item
      clarifications.push({
        rawText: clause,
        issue: 'unrecognized_food',
        message: `Could not identify nutrition for "${clause}". You can search or add it manually.`
      });
    }
  }

  // Calculate aggregated totals
  const totals = {
    calories: 0,
    protein: 0,
    carbs: 0,
    fat: 0,
    fiber: 0,
    sugar: 0,
    sodium: 0,
    itemCount: parsedItems.length
  };

  parsedItems.forEach(item => {
    totals.calories += item.nutrients.calories || 0;
    totals.protein += item.nutrients.protein || 0;
    totals.carbs += item.nutrients.carbs || 0;
    totals.fat += item.nutrients.fat || 0;
    totals.fiber += item.nutrients.fiber || 0;
    totals.sugar += item.nutrients.sugar || 0;
    totals.sodium += item.nutrients.sodium || 0;
  });

  totals.calories = Math.round(totals.calories);
  totals.protein = Math.round(totals.protein * 10) / 10;
  totals.carbs = Math.round(totals.carbs * 10) / 10;
  totals.fat = Math.round(totals.fat * 10) / 10;
  totals.fiber = Math.round(totals.fiber * 10) / 10;
  totals.sugar = Math.round(totals.sugar * 10) / 10;
  totals.sodium = Math.round(totals.sodium);

  return {
    rawInput: text,
    mealType,
    items: parsedItems,
    totals,
    clarifications,
    isValid: parsedItems.length > 0
  };
}

