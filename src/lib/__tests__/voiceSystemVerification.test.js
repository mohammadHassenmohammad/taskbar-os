/**
 * TASKBAR OS — JARVIS KOKORO VOICE & STATE MACHINE VERIFICATION SUITE
 * 
 * Verifies:
 * 1. Kokoro TTS catalogue and voice configurations
 * 2. Natural text sanitization (stripping code, JSON, URLs, action blocks, markdown)
 * 3. Sentence-aware audio chunking
 * 4. All 16 emotional delivery styles detection & classification
 * 5. Dynamic prosody parameter mapping (speed, pitch, volume deltas)
 * 6. Voice State Machine transitions & acoustic feedback prevention
 * 7. Barge-in interruption mechanics
 * 8. Contextual speech corrector fuzzy matching against live store entities
 */

import { KOKORO_VOICES, sanitizeTextForSpeech, splitIntoSpeechChunks } from '../../ai/voice/tts/kokoroProvider.js';
import { EmotionDetectionService, EMOTION_DELIVERY_STYLES } from '../../ai/voice/emotionDetectionService.js';
import { VoiceStateManager, VOICE_STATES } from '../../ai/voice/voiceStateManager.js';
import { ContextualSpeechCorrector } from '../../ai/voice/contextualCorrector.js';

let passed = 0;
let total = 0;

function assert(condition, message) {
  total++;
  if (!condition) {
    console.error(`\x1b[31m[FAIL]\x1b[0m ${message}`);
    throw new Error(`Assertion failed: ${message}`);
  } else {
    passed++;
    console.log(`\x1b[32m[PASS]\x1b[0m ${message}`);
  }
}

export function runVoiceVerificationSuite() {
  console.log('\n====================================================================');
  console.log('TASKBAR OS — JARVIS KOKORO VOICE & STATE SYSTEM VERIFICATION');
  console.log('====================================================================\n');

  // -------------------------------------------------------------
  // 1. KOKORO VOICES CATALOGUE
  // -------------------------------------------------------------
  console.log('--- 1. KOKORO TTS VOICES CATALOGUE ---');
  assert(Array.isArray(KOKORO_VOICES) && KOKORO_VOICES.length >= 10, 'Kokoro exposes at least 10 high-fidelity voice profiles');
  
  const voiceIds = KOKORO_VOICES.map(v => v.id);
  assert(voiceIds.includes('bm_george'), 'Includes British Male George (default executive voice)');
  assert(voiceIds.includes('af_heart'), 'Includes American Female Heart (highest rated expressive)');
  assert(voiceIds.includes('af_bella'), 'Includes American Female Bella');
  assert(voiceIds.includes('am_adam'), 'Includes American Male Adam');
  assert(voiceIds.includes('bf_emma'), 'Includes British Female Emma');
  
  const defaultVoice = KOKORO_VOICES.find(v => v.id === 'bm_george');
  assert(defaultVoice && defaultVoice.gender.toLowerCase() === 'male', 'Default voice bm_george is correctly configured');

  // -------------------------------------------------------------
  // 2. NATURAL TEXT SANITIZATION
  // -------------------------------------------------------------
  console.log('\n--- 2. TEXT SANITIZATION FOR NATURAL CONVERSATION ---');
  const dirtyAssistantText = `
### Mission Briefing
Here is your current status:
\`\`\`javascript
const task = { name: "LeetCode", priority: "High" };
\`\`\`
Check the documentation at https://taskbar.os/docs for more details.
Make sure you drink water! ⚠️ **Great job** completing 5 tasks today.

Proposed Action
Create Task: "Practice Dynamic Programming"
`;

  const cleaned = sanitizeTextForSpeech(dirtyAssistantText);
  assert(!cleaned.includes('```'), 'Strips markdown code fences');
  assert(!cleaned.includes('const task'), 'Strips raw code blocks');
  assert(!cleaned.includes('https://'), 'Strips URLs');
  assert(!cleaned.includes('Proposed Action'), 'Strips action proposal headers');
  assert(!cleaned.includes('Create Task:'), 'Strips tool command proposals');
  assert(!cleaned.includes('###'), 'Strips markdown header hashes');
  assert(!cleaned.includes('**'), 'Strips bold asterisks');
  assert(!cleaned.includes('⚠️'), 'Strips emoji symbols');
  assert(cleaned.includes('Mission Briefing'), 'Preserves human conversational text');
  assert(cleaned.includes('Great job completing 5 tasks today'), 'Preserves friendly conversational encouragement');

  // -------------------------------------------------------------
  // 3. SENTENCE-AWARE CHUNKING
  // -------------------------------------------------------------
  console.log('\n--- 3. SENTENCE BOUNDARY CHUNKING ---');
  const longText = 'Good morning Operative! All systems are online. Your focus score reached eighty-five percent yesterday. We have three missions scheduled for this afternoon. Would you like to review the daily priorities or begin with a focus session?';
  const chunks = splitIntoSpeechChunks(longText, 100);
  assert(chunks.length >= 2, `Splits long response into streaming audio chunks (count: ${chunks.length})`);
  assert(chunks.every(c => c.length > 0 && c.length <= 150), 'All chunks respect natural sentence lengths');
  assert(chunks[0].endsWith('!') || chunks[0].endsWith('.'), 'Chunks break cleanly on punctuation boundaries');

  // -------------------------------------------------------------
  // 4. ALL 16 EMOTIONAL DELIVERY STYLES DETECTION
  // -------------------------------------------------------------
  console.log('\n--- 4. 16 EMOTIONAL DELIVERY STYLES DETECTION ---');
  const allStyles = Object.values(EMOTION_DELIVERY_STYLES);
  assert(allStyles.length === 16, 'Full spectrum of 16 delivery styles defined');

  // Test individual emotion detection
  const testCases = [
    { prompt: 'Hello JARVIS', response: 'Good morning Operative, ready to tackle the day!', expected: 'friendly' },
    { prompt: 'I completed all 10 goals!', response: 'Congratulations! That is a stellar victory!', expected: 'happy' },
    { prompt: 'We just launched the platform!', response: 'Incredible breakthrough! Outstanding velocity!', expected: 'excited' },
    { prompt: 'How does neural caching work?', response: 'Let us explore how memory hierarchies operate.', expected: 'curious' },
    { prompt: 'Good night JARVIS', response: 'Rest well. Winding down your mission logs for tonight.', expected: 'calm' },
    { prompt: 'I am so exhausted and stressed', response: 'I hear you. Take a breath, you have worked hard today.', expected: 'empathetic' },
    { prompt: 'I am worried about my exams', response: 'Do not panic. You have prepared well and we will review systematically.', expected: 'reassuring' },
    { prompt: 'Give me the tactical directive', response: 'Execute the plan decisively according to established protocol.', expected: 'confident' },
    { prompt: 'Database transaction corrupted', response: 'Critical failure detected. Immediate remediation protocol required.', expected: 'serious' },
    { prompt: 'Provide executive brief', response: 'Quarterly telemetry demonstrates optimal throughput across all domains.', expected: 'professional' },
    { prompt: 'I missed three days of study', response: 'Your routine streak has dropped. We should address this gap promptly.', expected: 'concerned' },
    { prompt: 'I failed my interview', response: 'I am deeply sorry to hear that. It is a painful setback, but not the end.', expected: 'sad_subdued' },
    { prompt: 'Tell me the origin of TaskBar', response: 'In the deep digital expanse, a vision was forged through lines of code...', expected: 'dramatic_storytelling' },
    { prompt: 'Deadline in 10 minutes!', response: 'Immediate action needed. Dispatching prioritized payload now.', expected: 'urgent_composed' },
    { prompt: 'Tell me a funny joke', response: 'Why do programmers prefer dark mode? Because light attracts bugs!', expected: 'playful' },
    { prompt: 'List the active tasks', response: 'You have 3 active tasks scheduled for today.', expected: 'neutral' }
  ];

  testCases.forEach(tc => {
    const detected = EmotionDetectionService.detectDeliveryStyle(tc.prompt, tc.response);
    assert(detected === tc.expected, `Detected [${tc.expected}] for: "${tc.prompt}"`);
  });

  // -------------------------------------------------------------
  // 5. PROSODY PARAMETER MAPPING
  // -------------------------------------------------------------
  console.log('\n--- 5. PROSODY PARAMETER MAPPING ---');
  const baseConfig = { speechSpeed: 1.0, speechPitch: 1.0, speechVolume: 1.0, autoEmotionEnabled: true };

  const excitedParams = EmotionDetectionService.getSpeechParameters(EMOTION_DELIVERY_STYLES.EXCITED, baseConfig);
  assert(excitedParams.speed > 1.0, 'Excited delivery elevates speech speed');
  assert(excitedParams.pitch > 1.0, 'Excited delivery elevates pitch');

  const calmParams = EmotionDetectionService.getSpeechParameters(EMOTION_DELIVERY_STYLES.CALM, baseConfig);
  assert(calmParams.speed < 1.0, 'Calm delivery softens speech speed');
  assert(calmParams.pitch <= 1.0, 'Calm delivery lowers pitch');

  const disabledConfig = { speechSpeed: 1.0, speechPitch: 1.0, speechVolume: 1.0, autoEmotionEnabled: false };
  const staticParams = EmotionDetectionService.getSpeechParameters(EMOTION_DELIVERY_STYLES.EXCITED, disabledConfig);
  assert(staticParams.speed === 1.0, 'Respects autoEmotionEnabled=false override');

  // -------------------------------------------------------------
  // 6. VOICE STATE MACHINE TRANSITIONS & GUARDS
  // -------------------------------------------------------------
  console.log('\n--- 6. VOICE STATE MACHINE TRANSITIONS ---');
  const sm = new VoiceStateManager();
  assert(sm.state === VOICE_STATES.IDLE, 'State machine starts in IDLE');

  // Transition to LISTENING
  sm.transition(VOICE_STATES.LISTENING);
  assert(sm.state === VOICE_STATES.LISTENING, 'Transitions cleanly to LISTENING');

  // Transition to TRANSCRIBING with payload
  sm.transition(VOICE_STATES.TRANSCRIBING, { interimTranscript: 'Plan tomorrow' });
  assert(sm.state === VOICE_STATES.TRANSCRIBING, 'Transitions to TRANSCRIBING');
  assert(sm.interimTranscript === 'Plan tomorrow', 'Carries live interim transcript');

  // Transition to PROCESSING
  sm.transition(VOICE_STATES.PROCESSING, { currentTranscript: 'Plan tomorrow' });
  assert(sm.state === VOICE_STATES.PROCESSING, 'Transitions to PROCESSING');

  // Transition to GENERATING_AUDIO
  sm.transition(VOICE_STATES.GENERATING_AUDIO);
  assert(sm.state === VOICE_STATES.GENERATING_AUDIO, 'Transitions to GENERATING_AUDIO');

  // Transition to SPEAKING
  sm.transition(VOICE_STATES.SPEAKING);
  assert(sm.state === VOICE_STATES.SPEAKING, 'Transitions to SPEAKING');

  // Acoustic Feedback Guard: Mic must NOT be listening while speaking
  const snapshot = sm.getSnapshot();
  assert(snapshot.isSpeaking === true, 'Snapshot correctly identifies speaking mode');
  assert(snapshot.isListening === false, 'Acoustic guard prevents listening during speech');

  // -------------------------------------------------------------
  // 7. BARGE-IN INTERRUPTION & TALKBACK LOOP
  // -------------------------------------------------------------
  console.log('\n--- 7. BARGE-IN INTERRUPTION & TALKBACK ---');
  sm.talkbackEnabled = true;

  // Simulate user interrupting JARVIS while speaking
  sm.handleBargeIn();
  assert(sm.state === VOICE_STATES.LISTENING || sm.state === VOICE_STATES.RESTARTING_LISTENING || sm.state === VOICE_STATES.IDLE, 'Barge-in immediately stops speech playback');

  // Test teardown
  sm.teardown();
  assert(sm.state === VOICE_STATES.IDLE, 'Teardown safely resets state machine to IDLE');
  assert(sm.currentTranscript === '', 'Teardown clears transcript buffers');

  // -------------------------------------------------------------
  // 8. CONTEXTUAL SPEECH CORRECTOR FUZZY MATCHING
  // -------------------------------------------------------------
  console.log('\n--- 8. CONTEXTUAL SPEECH CORRECTOR ---');
  const mockStore = {
    tasks: [
      { id: 't1', title: 'LeetCode Practice' },
      { id: 't2', title: 'Aptitude Prep' },
      { id: 't3', title: 'Cisco Networking Course' }
    ],
    projects: [
      { id: 'p1', title: 'TaskBar OS Engine' }
    ],
    routines: [
      { id: 'r1', title: 'Morning Gym Workout' }
    ]
  };

  const raw1 = 'delete task lead code practice';
  const c1 = ContextualSpeechCorrector.correctTranscript(raw1, mockStore);
  assert(c1.corrected.toLowerCase().includes('leetcode'), `Corrects phonetically distorted task title "${raw1}" -> "${c1.corrected}"`);

  const raw2 = 'complete task aptitud prep';
  const c2 = ContextualSpeechCorrector.correctTranscript(raw2, mockStore);
  assert(c2.corrected.toLowerCase().includes('aptitude prep'), `Corrects misspelled task title "${raw2}" -> "${c2.corrected}"`);

  console.log('\n====================================================================');
  console.log(`[SUCCESS] All ${passed} / ${total} Kokoro Voice & State Machine Tests Passed!`);
  console.log('====================================================================\n');
}

// Execute directly if run via node
if (process.argv[1]?.endsWith('voiceSystemVerification.test.js')) {
  runVoiceVerificationSuite();
}
