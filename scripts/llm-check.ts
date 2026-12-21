/**
 * Checks the configured AI provider with one real request of each kind. Prints no keys.
 *   npm run llm:check
 */
import { llmFromConfig } from '../server/src/ai/llm.ts';
import { config } from '../server/src/config.ts';

const llm = llmFromConfig();
if (!llm) { console.error('No AI provider configured. Set GEMINI_API_KEY in .env.'); process.exit(2); }
console.log(`Provider: ${config.llmProvider ?? (config.geminiKey ? 'gemini' : 'anthropic')}  model: ${llm.model}`);
const message = 'kuch spicy chahiye under 120, peanut allergy hai';
console.log(`\nreadMessage("${message}"):`);
console.log(JSON.stringify(await llm.readMessage(message), null, 2));
console.log('\nwordReply:');
console.log(await llm.wordReply({ message, draft: 'Here are 2 spicy options under ₹120 with no peanuts.', picks: [] }));
