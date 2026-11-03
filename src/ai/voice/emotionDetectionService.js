/**
 * TaskBar OS — JARVIS Intelligent Emotion Detection & Emotion-to-Speech Engine
 *
 * Implements 16 specialized delivery styles:
 * 1. neutral              - Balanced, clear, objective delivery
 * 2. friendly             - Warm, welcoming, conversational
 * 3. happy                - Bright, joyful, positive momentum
 * 4. excited              - High-energy, celebratory, enthusiastic
 * 5. curious              - Inquisitive, engaged, thoughtful
 * 6. calm                 - Relaxed, soothing, deliberate
 * 7. empathetic           - Deeply understanding, compassionate, gentle
 * 8. reassuring           - Grounded, steady, confidence-inspiring
 * 9. confident            - Decisive, authoritative, crisp
 * 10. serious             - Measured, focused, no-nonsense
 * 11. professional        - Articulate, structured executive presentation
 * 12. concerned           - Attentive, vigilant, careful
 * 13. sad_subdued         - Quiet, soft, supportive
 * 14. dramatic_storytelling - Expressive pacing, suspenseful pauses
 * 15. urgent_composed     - Rapid, crisp, high-tempo composure
 * 16. playful             - Witty, lighthearted, clever banter
 */

export const DELIVERY_STYLES = {
  NEUTRAL: 'neutral',
  FRIENDLY: 'friendly',
  HAPPY: 'happy',
  EXCITED: 'excited',
  CURIOUS: 'curious',
  CALM: 'calm',
  EMPATHETIC: 'empathetic',
  REASSURING: 'reassuring',
  CONFIDENT: 'confident',
  SERIOUS: 'serious',
  PROFESSIONAL: 'professional',
  CONCERNED: 'concerned',
  SAD_SUBDUED: 'sad_subdued',
  DRAMATIC_STORYTELLING: 'dramatic_storytelling',
  URGENT_COMPOSED: 'urgent_composed',
  PLAYFUL: 'playful'
};

export const EMOTION_DELIVERY_STYLES = DELIVERY_STYLES;

export class EmotionDetectionService {
  /**
   * Classifies the appropriate conversational delivery style based on real context
   */
  static detectDeliveryStyle(userText = '', assistantText = '', context = {}) {
    const uText = (userText || '').trim().toLowerCase();
    const aText = (assistantText || '').trim().toLowerCase();

    // 1. Sad / Subdued -> Grief, failure, loss, disappointment
    if (uText.match(/\b(failed|lost my job|rejected|mourning|grief|passed away|heartbroken|gave up|all hope lost)\b/i) ||
        aText.match(/\b(deeply sorry|painful setback|my condolences|condolence|sincere sympathy|heartbreaking)\b/i)) {
      return DELIVERY_STYLES.SAD_SUBDUED;
    }

    // 2. Anxiety & Reassurance vs Overwhelm & Empathy
    if (uText.match(/\b(worried|anxious|panic|panicking|nervous|afraid|scared|fear|can i recover|will i be okay)\b/i) ||
        aText.match(/\b(do not panic|no need to panic|you have prepared|you will be fine|stay steady|reassur)\b/i)) {
      return DELIVERY_STYLES.REASSURING;
    }

    if (uText.match(/\b(burnout|exhausted|tired|stressed|overwhelmed|depressed|unmotivated|feeling down|struggling|bad day|difficult day|lost|wasted day|terrible)\b/i) ||
        aText.match(/\b(i hear you|take a breath|it's okay to step back|be kind to yourself|one step at a time)\b/i)) {
      return DELIVERY_STYLES.EMPATHETIC;
    }

    // 3. Celebrations & Goal Milestones -> Excited or Happy
    if (uText.match(/\b(breakthrough|crushed it|launched|epic|huge win|unbelievable|record breaking)\b/i) ||
        aText.match(/\b(incredible breakthrough|epic victory|monumental|outstanding velocity|crushed it)\b/i)) {
      return DELIVERY_STYLES.EXCITED;
    }

    if (uText.match(/\b(i did it|completed|finished all|hit my goal|new pr|finally done|won|promoted|passed)\b/i) ||
        aText.match(/\b(congratulations|stellar victory|exceptional work|brilliant milestone|superb achievement|streak unlocked)\b/i)) {
      return DELIVERY_STYLES.HAPPY;
    }

    // 4. Urgent / Critical System Conditions -> Urgent but Composed
    if (uText.match(/\b(emergency|urgent|hurry|quick|fast|countdown|seconds left|deadline in|immediately)\b/i) ||
        aText.match(/\b(immediate action|time critical|seconds remaining|dispatching prioritized payload)\b/i)) {
      return DELIVERY_STYLES.URGENT_COMPOSED;
    }

    // 5. Critical System Failures & Security -> Serious
    if (uText.match(/\b(corrupted|critical failure|security breach|data loss|fatal|database failure)\b/i) ||
        aText.match(/\b(critical failure detected|immediate remediation protocol|compromised|fatal exception)\b/i)) {
      return DELIVERY_STYLES.SERIOUS;
    }

    // 6. Warnings, Schedule Overload & Dropped Streaks -> Concerned
    if (uText.match(/\b(missed|behind schedule|dropped|streak dropped|falling behind|overloaded|risk|danger)\b/i) ||
        aText.match(/\b(streak has dropped|address this gap|falling behind|caution|overcapacity|schedule conflict)\b/i)) {
      return DELIVERY_STYLES.CONCERNED;
    }

    // 7. Creative Storytelling & Metaphors -> Dramatic Storytelling
    if (uText.match(/\b(tell me a story|imagine if|narrate|origin of|lore|once upon a time|paint a picture)\b/i) ||
        aText.match(/^(once upon|in the realm|in the deep digital expanse|picture this|imagine a world)/i)) {
      return DELIVERY_STYLES.DRAMATIC_STORYTELLING;
    }

    // 8. Playful Banter & Witty Remarks -> Playful
    if (uText.match(/\b(joke|roast me|make me laugh|humor|sarcastic|tease|funny)\b/i) ||
        aText.match(/\b(as you wish, sir|why do programmers|perish the thought|i must confess|cheeky|at your service)\b/i)) {
      return DELIVERY_STYLES.PLAYFUL;
    }

    // 9. Philosophical & Inquisitive Reflections -> Curious
    if (uText.match(/\b(why do you think|what is the meaning|wonder|ponder|fascinating|could it be|explore how)\b/i) ||
        aText.match(/\b(let us explore|intriguing question|an interesting paradox|worth considering)\b/i)) {
      return DELIVERY_STYLES.CURIOUS;
    }

    // 10. Focus, Meditative & Evening Recovery -> Calm
    if (uText.match(/\b(meditate|breathe|calm down|relaxation|rest day|good night|sleep well|peaceful)\b/i) ||
        aText.match(/\b(rest well|unwind|winding down|gentle stretch|deep breathing|slow down)\b/i)) {
      return DELIVERY_STYLES.CALM;
    }

    // 11. Tactical Directives & Decisive Roadmaps -> Confident
    if (uText.match(/\b(tactical directive|decisive|direct orders|lead the way|certainty|execute)\b/i) ||
        aText.match(/\b(execute the plan decisively|according to established protocol|with complete confidence)\b/i)) {
      return DELIVERY_STYLES.CONFIDENT;
    }

    // 12. Executive Status Reports & Analytics -> Professional
    if (uText.match(/\b(status report|executive brief|weekly review|monthly audit|analytics summary)\b/i) ||
        aText.match(/\b(quarterly telemetry|executive summary|operational metrics|demonstrates optimal throughput)\b/i)) {
      return DELIVERY_STYLES.PROFESSIONAL;
    }

    // 13. Greetings & Friendly Check-ins -> Friendly
    if (uText.match(/^(hi|hello|hey|greetings|good morning|good afternoon|howdy|how are you|what's up)(\s+jarvis)?[\s!?.]*$/i) ||
        aText.match(/^(good morning operative|welcome back|great to see you|hello operative)/i)) {
      return DELIVERY_STYLES.FRIENDLY;
    }

    // Default: Neutral & objective
    return DELIVERY_STYLES.NEUTRAL;
  }

  /**
   * Maps an emotion delivery style to Kokoro audio parameters
   */
  static getSpeechParameters(deliveryStyle = DELIVERY_STYLES.NEUTRAL, baseOptions = {}) {
    const rawSpeed = baseOptions.speechSpeed ?? baseOptions.speed;
    const baseSpeed = typeof rawSpeed === 'number' && !isNaN(rawSpeed) ? rawSpeed : 1.2;

    const rawVolume = baseOptions.speechVolume ?? baseOptions.volume;
    const baseVolume = typeof rawVolume === 'number' && !isNaN(rawVolume) ? rawVolume : 1.0;

    const rawPitch = baseOptions.speechPitch ?? baseOptions.pitch;
    const basePitch = typeof rawPitch === 'number' && !isNaN(rawPitch) ? rawPitch : 1.0;
    const intensity = Math.max(0.5, Math.min(1.5, Number(baseOptions.emotionIntensity) || 1.0));

    // If auto-emotion is explicitly turned off by user, preserve static baseline parameters
    if (baseOptions.autoEmotionEnabled === false) {
      return {
        deliveryStyle: DELIVERY_STYLES.NEUTRAL,
        speed: baseSpeed,
        pitch: basePitch,
        volume: baseVolume,
        pauseText: '',
        description: 'Standard neutral delivery'
      };
    }

    // Calculate modulation deltas scaled by user emotion intensity
    const applyDelta = (base, delta) => {
      const modulated = base + (delta * intensity);
      return Math.round(Math.max(0.6, Math.min(1.8, modulated)) * 100) / 100;
    };

    switch (deliveryStyle) {
      case DELIVERY_STYLES.CALM:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, -0.12),
          pitch: 0.95,
          volume: baseVolume * 0.9,
          pauseText: '...',
          description: 'Slower, gentle cadence with soothing phrasing'
        };

      case DELIVERY_STYLES.EMPATHETIC:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, -0.14),
          pitch: 0.96,
          volume: baseVolume * 0.92,
          pauseText: '...',
          description: 'Compassionate, deliberate, and emotionally supportive'
        };

      case DELIVERY_STYLES.REASSURING:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, -0.08),
          pitch: 0.98,
          volume: baseVolume,
          pauseText: ', ',
          description: 'Grounded, warm, and comforting'
        };

      case DELIVERY_STYLES.EXCITED:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, 0.15),
          pitch: 1.08,
          volume: baseVolume,
          pauseText: '! ',
          description: 'Lively, energetic tempo celebrating victory'
        };

      case DELIVERY_STYLES.HAPPY:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, 0.08),
          pitch: 1.04,
          volume: baseVolume,
          pauseText: '. ',
          description: 'Upbeat, bright, and enthusiastic'
        };

      case DELIVERY_STYLES.FRIENDLY:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, 0.04),
          pitch: 1.01,
          volume: baseVolume,
          pauseText: '. ',
          description: 'Warm and conversational'
        };

      case DELIVERY_STYLES.PLAYFUL:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, 0.10),
          pitch: 1.06,
          volume: baseVolume,
          pauseText: '-- ',
          description: 'Buoyant, witty rhythm'
        };

      case DELIVERY_STYLES.CONFIDENT:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, 0.05),
          pitch: 1.02,
          volume: baseVolume,
          pauseText: '. ',
          description: 'Decisive, articulate command delivery'
        };

      case DELIVERY_STYLES.SERIOUS:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, -0.08),
          pitch: 0.95,
          volume: baseVolume,
          pauseText: '. ',
          description: 'Measured, serious, and steady'
        };

      case DELIVERY_STYLES.CONCERNED:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, -0.07),
          pitch: 0.97,
          volume: baseVolume,
          pauseText: '... ',
          description: 'Attentive, cautious advisory tone'
        };

      case DELIVERY_STYLES.URGENT_COMPOSED:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, 0.14),
          pitch: 1.03,
          volume: baseVolume,
          pauseText: '! ',
          description: 'Brisk, disciplined operational tempo'
        };

      case DELIVERY_STYLES.DRAMATIC_STORYTELLING:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, -0.05),
          pitch: 0.98,
          volume: baseVolume,
          pauseText: ' -- ',
          description: 'Expressive pacing with suspenseful pauses'
        };

      case DELIVERY_STYLES.CURIOUS:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, 0.02),
          pitch: 1.03,
          volume: baseVolume,
          pauseText: '? ',
          description: 'Inquisitive and engaged'
        };

      case DELIVERY_STYLES.SAD_SUBDUED:
        return {
          deliveryStyle,
          speed: applyDelta(baseSpeed, -0.15),
          pitch: 0.92,
          volume: baseVolume * 0.85,
          pauseText: '... ',
          description: 'Subdued, quiet, and tender'
        };

      case DELIVERY_STYLES.PROFESSIONAL:
        return {
          deliveryStyle,
          speed: baseSpeed,
          pitch: 1.0,
          volume: baseVolume,
          pauseText: '. ',
          description: 'Structured executive clarity'
        };

      case DELIVERY_STYLES.NEUTRAL:
      default:
        return {
          deliveryStyle: DELIVERY_STYLES.NEUTRAL,
          speed: baseSpeed,
          pitch: 1.0,
          volume: baseVolume,
          pauseText: '. ',
          description: 'Clear, balanced, standard delivery'
        };
    }
  }
}
