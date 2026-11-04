/**
 * TaskBar OS — JARVIS Intelligent Emotion & Speaking Style Engine
 * Powered by AI4Bharat Indic Parler-TTS
 *
 * Implements context-aware classification across the 25 cinematic styles:
 * 1. Neutral, 2. Cinematic, 3. Sarcastic, 4. Dry Humour, 5. Funny,
 * 6. Playful, 7. Happy, 8. Excited, 9. Motivational, 10. Inspirational,
 * 11. Emotional, 12. Empathetic, 13. Reassuring, 14. Sad, 15. Serious,
 * 16. Professional, 17. Confident, 18. Curious, 19. Surprised, 20. Dramatic,
 * 21. Calm, 22. Storytelling, 23. Conversational, 24. Authoritative, 25. Thoughtful
 */

import { INDIC_PARLER_EMOTIONS, getParlerEmotionPrompt } from './tts/parlerEmotionPrompts.js';

export const INDIC_PARLER_STYLES = Object.keys(INDIC_PARLER_EMOTIONS).reduce((acc, key) => {
  acc[key.toUpperCase()] = key;
  return acc;
}, {});

// Backward compatibility alias
export const DELIVERY_STYLES = INDIC_PARLER_STYLES;
export const EMOTION_DELIVERY_STYLES = INDIC_PARLER_STYLES;

export class EmotionDetectionService {
  /**
   * Classifies the conversation context into one of the 25 Indic Parler styles.
   * Safety Rule: NEVER assign sarcasm or dry humour to grief, failure, exhaustion, or distress.
   */
  static detectDeliveryStyle(userText = '', assistantText = '', context = {}) {
    const uText = (userText || '').trim().toLowerCase();
    const aText = (assistantText || '').trim().toLowerCase();

    // 1. Sad / Subdued -> Grief, loss, failure, heartbreak
    if (
      uText.match(/\b(failed|lost my job|rejected|mourning|grief|passed away|heartbroken|gave up|all hope lost|loss|death)\b/i) ||
      aText.match(/\b(deeply sorry|painful setback|my condolences|condolence|sincere sympathy|heartbreaking)\b/i)
    ) {
      return INDIC_PARLER_STYLES.SAD;
    }

    // 2. Overwhelm, exhaustion, depression -> Empathetic (NO SARCASM)
    if (
      uText.match(/\b(burnout|exhausted|tired|stressed|overwhelmed|depressed|unmotivated|feeling down|struggling|bad day|difficult day|lost|wasted day|terrible|cant do this|can't do this)\b/i) ||
      aText.match(/\b(i hear you|take a breath|it's okay to step back|be kind to yourself|one step at a time|rest and recover)\b/i)
    ) {
      return INDIC_PARLER_STYLES.EMPATHETIC;
    }

    // 3. Anxiety & panic -> Reassuring (NO SARCASM)
    if (
      uText.match(/\b(worried|anxious|panic|panicking|nervous|afraid|scared|fear|can i recover|will i be okay)\b/i) ||
      aText.match(/\b(do not panic|no need to panic|you have prepared|you will be fine|stay steady|reassure|breathe)\b/i)
    ) {
      return INDIC_PARLER_STYLES.REASSURING;
    }

    // 4. Critical system conditions, security, data loss -> Serious
    if (
      uText.match(/\b(security breach|fatal|data loss|critical error|system failure|corrupted|crash)\b/i) ||
      aText.match(/\b(critical failure detected|immediate remediation|compromised|fatal exception)\b/i)
    ) {
      return INDIC_PARLER_STYLES.SERIOUS;
    }

    // 5. Urgent commands, deadlines, quick responses -> Authoritative
    if (
      uText.match(/\b(emergency|urgent|deadline in|immediately|countdown|right now|execute immediately)\b/i) ||
      aText.match(/\b(immediate action required|executing priority protocol|proceeding without delay)\b/i)
    ) {
      return INDIC_PARLER_STYLES.AUTHORITATIVE;
    }

    // 6. Direct request for motivation / encouragement -> Motivational or Inspirational
    if (
      uText.match(/\b(motivate me|inspire me|pump me up|give me a speech|i need energy|push me)\b/i) ||
      aText.match(/\b(rise above|conquer|unleash|greatness awaits|you were built for this|relentless)\b/i)
    ) {
      return uText.includes('inspire') ? INDIC_PARLER_STYLES.INSPIRATIONAL : INDIC_PARLER_STYLES.MOTIVATIONAL;
    }

    // 7. Breakthroughs, huge wins, celebration -> Excited
    if (
      uText.match(/\b(breakthrough|crushed it|launched|epic victory|huge win|unbelievable|record breaking|holy shit)\b/i) ||
      aText.match(/\b(incredible breakthrough|epic victory|monumental|outstanding velocity|crushed it)\b/i)
    ) {
      return INDIC_PARLER_STYLES.EXCITED;
    }

    // 8. Completed tasks, streaks, achievements -> Happy / Sarcastic playful
    if (
      uText.match(/\b(i did it|completed everything|finished all|hit my goal|new pr|finally done|won|promoted)\b/i) ||
      aText.match(/\b(congratulations|stellar victory|exceptional work|brilliant milestone|productivity has decided)\b/i)
    ) {
      if (aText.includes('productivity has') || aText.includes('decided to make an appearance') || aText.includes('miracle')) {
        return INDIC_PARLER_STYLES.SARCASTIC;
      }
      return INDIC_PARLER_STYLES.HAPPY;
    }

    // 9. Forgetfulness, skipped workouts, procrastination -> Sarcastic / Dry Humour (safe banter)
    if (
      uText.match(/\b(i forgot|forgot my tasks|procrastinated|didn't do anything|did nothing|slept all day|lazy today|postponed)\b/i) ||
      aText.match(/\b(historical archive|productivity has decided|remarkable|surprise surprise|fascinating choice|shocking turn)\b/i)
    ) {
      return Math.random() > 0.5 ? INDIC_PARLER_STYLES.SARCASTIC : INDIC_PARLER_STYLES.DRY_HUMOUR;
    }

    // 10. Jokes, roasts, playful teasing -> Funny or Playful
    if (
      uText.match(/\b(joke|roast me|make me laugh|humor|sarcasm|tease me|funny)\b/i) ||
      aText.match(/\b(why do programmers|perish the thought|cheeky|at your peril|ironically)\b/i)
    ) {
      return uText.includes('roast') || uText.includes('joke') ? INDIC_PARLER_STYLES.FUNNY : INDIC_PARLER_STYLES.PLAYFUL;
    }

    // 11. Storytelling, history, lore, narrate -> Storytelling or Dramatic
    if (
      uText.match(/\b(tell me a story|imagine if|narrate|origin of|lore|once upon a time|paint a picture|legend)\b/i) ||
      aText.match(/^(once upon|in the realm|in the deep digital expanse|picture this|imagine a world)/i)
    ) {
      return INDIC_PARLER_STYLES.STORYTELLING;
    }

    // 12. Philosophical, deep thinking, introspection -> Thoughtful or Curious
    if (
      uText.match(/\b(why do you think|what is the meaning|ponder|fascinating|could it be|explore how|what if)\b/i) ||
      aText.match(/\b(let us explore|intriguing question|an interesting paradox|worth considering|upon reflection)\b/i)
    ) {
      return INDIC_PARLER_STYLES.THOUGHTFUL;
    }

    // 13. Surprising facts, unexpected results -> Surprised
    if (
      uText.match(/\b(no way|really\?|are you serious|unbelievable|is that true|mind blown)\b/i) ||
      aText.match(/\b(astonishingly|unexpectedly|contrary to expectation|believe it or not)\b/i)
    ) {
      return INDIC_PARLER_STYLES.SURPRISED;
    }

    // 14. Calm, meditation, evening wind-down, breathing -> Calm
    if (
      uText.match(/\b(meditate|breathe|calm down|relaxation|rest day|good night|sleep well|peaceful|unwind)\b/i) ||
      aText.match(/\b(rest well|unwind|winding down|gentle stretch|deep breathing|slow down|peace)\b/i)
    ) {
      return INDIC_PARLER_STYLES.CALM;
    }

    // 15. Technical, analytical, data reports -> Professional or Confident
    if (
      uText.match(/\b(metrics|analyze|architecture|report|financials|audit|benchmark|statistics)\b/i) ||
      aText.match(/\b(analysis indicates|according to the metrics|system parameters|benchmarking shows)\b/i)
    ) {
      return INDIC_PARLER_STYLES.PROFESSIONAL;
    }

    // 16. Casual everyday question -> Conversational
    if (uText.match(/\b(how are you|what's up|hey jarvis|hello|good morning|what do you think)\b/i)) {
      return INDIC_PARLER_STYLES.CONVERSATIONAL;
    }

    // 17. Default flagship JARVIS voice -> Cinematic
    return INDIC_PARLER_STYLES.CINEMATIC;
  }

  /**
   * Builds the comprehensive delivery bundle for Indic Parler-TTS
   */
  static getEmotionDelivery(userText = '', assistantText = '', context = {}, language = 'en', userSettings = {}) {
    const selectedStyle = userSettings.autoEmotionEnabled !== false
      ? this.detectDeliveryStyle(userText, assistantText, context)
      : (userSettings.emotion || 'cinematic');

    const intensity = userSettings.sarcasmIntensity || userSettings.emotionIntensity || 0.75;
    const prompt = getParlerEmotionPrompt(selectedStyle, language, intensity);

    return {
      emotion: selectedStyle,
      speakingStyle: selectedStyle,
      intensity,
      voiceDescription: prompt,
      language: language || 'en'
    };
  }

  /**
   * Compatibility adapter with existing voiceStateManager
   */
  static getEmotionParameters(deliveryStyle = 'cinematic', userSettings = {}) {
    const styleKey = (deliveryStyle || 'cinematic').toLowerCase();
    const emotionConfig = INDIC_PARLER_EMOTIONS[styleKey] || INDIC_PARLER_EMOTIONS.cinematic;

    return {
      deliveryStyle: styleKey,
      speed: userSettings.speed || 1.0,
      pitch: 1.0,
      volume: userSettings.volume || 1.0,
      description: emotionConfig.description
    };
  }
}

export default EmotionDetectionService;
