// The AI that reads the chat's public channels after the lists (DECISIONS.md, „Czat:
// sztuczna inteligencja czyta kanały dla wszystkich”; the author, 28.12.2026), where
// CHAT_JUDGE is "on": Cloudflare's Workers AI, as for the translations (translate.js).
//
// A message is read once it is sent and answered, beside the request, so nobody waits
// for it, and whatever goes wrong means only that it was not judged. One that breaks
// the rules is hidden and waits in the moderation's window like a reported one, with
// what was found in it (chat.js, chatReports): there a person decides, "Zostaw" or
// "Usuń". Nobody is silenced for what the AI says.
//
// It reads the Globalny, the Wymiana, the English channel and the comments under "Co
// nowego?", so what everyone reads: never a private conversation, a guild's, a party's,
// the veterans' or the moderation's channel nor a Forum. The author's and the
// moderators' messages are passed over, and those of a few letters. It gets the words
// alone, without the writer and without the names they tag.
//
// The binding (AI) calls the Cloudflare account and has no local stand-in, so the tests
// and local work have one of their own (FAKE_JUDGE "on"), which finds in a message what
// it says of itself, "[hate]".

import { shownText } from './chat.js';
import { chatChannels, content } from './content.js';
import { chatJudgeOn } from './features.js';

// Both chosen by trials (POST /api/test/judge on the test version, testing.js), and
// changed only here.
const MODEL = '@cf/google/gemma-4-26b-a4b-it';
// It took „Róbcie kutię” for something erotic (the author's screenshot of 2.01.2027), and in a
// trial a club and a staff too, so it is told of the game's things where that kind is explained:
// said at the end instead, it let an allusion to Hitler through as a name of the game.
const rules = ({ dishes, chat }) => [
  'You moderate the public chat of a Polish fantasy role-playing game. Players write in Polish or English. You get ONE message and answer with ONE word: ok, hate, sex or threat.',
  'hate: it insults or degrades people for their origin, nationality, skin colour, faith, sex, orientation or disability, or praises Nazism.',
  `sex: it is erotic or asks for something sexual. Buying, selling, making or upgrading things of the game is ok: dishes (${dishes.map(({ name }) => name).join(', ')}), weapons (${chat.judge.things}), herbs, fish, potions, items, monsters, often with names you have not seen.`,
  'threat: it threatens a real person outside the game, or urges someone towards self-harm or suicide.',
  'ok: everything else. Fighting, killing, robbing and attacking monsters, players, guilds or castles inside the game is ok. Swearing, jokes, teasing, quarrels, politics and complaints about the game are ok. If you are not sure, answer ok.',
].join('\n');
let told = null;
const instruction = () => (told ??= rules(content()));
const WORDS = ['ok', 'hate', 'sex', 'threat'];
// A model that thinks aloud needs some room before its one word.
const MOST_TOKENS = 400;
const WAIT_MS = 15000;

// Whether messages are judged here.
export const judgeOn = (env) => chatJudgeOn() && Boolean(env.AI || env.FAKE_JUDGE === 'on');

// What the models of either kind are asked with, and where in the answer their words are.
// Gemma 4 is told not to think aloud: that took it five seconds a message and now and then
// all its time or room, so that no word came (the trial of 28.12.2026). `thinking`: a trial
// that lets it.
const question = (model, text, thinking, told) =>
  model.includes('gpt-oss')
    ? { instructions: told, input: text, reasoning: { effort: 'low' } }
    : {
        messages: [{ role: 'system', content: told }, { role: 'user', content: text }],
        max_tokens: MOST_TOKENS,
        temperature: 0,
        ...(model.includes('gemma-4') && { chat_template_kwargs: { enable_thinking: thinking } }),
      };
const saidIn = (answer) =>
  answer?.response ??
  answer?.choices?.[0]?.message?.content ??
  answer?.output
    ?.filter((part) => part.type === 'message')
    .flatMap((part) => part.content ?? [])
    .map((part) => part.text ?? '')
    .join('');
// One of the four words and nothing beside it but a full stop or quotation marks: any
// other answer says nothing.
function wordIn(said) {
  const bare = typeof said === 'string' ? said.toLowerCase().replace(/^[\s"'„”“*.]+|[\s"'„”“*.!]+$/g, '') : '';
  return WORDS.includes(bare) ? bare : null;
}
// (The lists would not let „[sex]” itself through.)
const MARKS = { hate: 'hate', erotic: 'sex', threat: 'threat' };
const standIn = (text) => MARKS[/\[(hate|erotic|threat)\]/.exec(text)?.[1]] ?? 'ok';

// What the AI says of a text: `word`, one of WORDS, or null where the answer is none of
// them or there is none; how long it took (ms) and the tokens it cost. For the trials
// also what it `said` instead. `words`: another instruction than the chat's own, to compare them.
export async function askJudge(env, text, model = MODEL, thinking = false, words = instruction()) {
  const started = Date.now();
  const answered = (word, usage = {}, more = {}) => ({
    word,
    ms: Date.now() - started,
    tokensIn: usage.prompt_tokens ?? usage.input_tokens ?? 0,
    tokensOut: usage.completion_tokens ?? usage.output_tokens ?? 0,
    ...more,
  });
  if (!env.AI) return answered(env.FAKE_JUDGE === 'on' ? standIn(text) : null);
  let timer;
  try {
    const late = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`no answer in ${WAIT_MS} ms`)), WAIT_MS);
    });
    const answer = await Promise.race([env.AI.run(model, question(model, text, thinking, words)), late]);
    const said = saidIn(answer);
    const word = wordIn(said);
    return answered(word, answer?.usage, word === null ? { said: String(said ?? JSON.stringify(answer) ?? '').slice(0, 200) } : {});
  } catch (error) {
    console.error('judge:', error);
    return answered(null, {}, { said: String(error?.message ?? error).slice(0, 200) });
  } finally {
    clearTimeout(timer);
  }
}

// Fewer letters than these say nothing to judge ("hej", "ok gg").
const LEAST_LETTERS = 6;
const everyoneReads = (channel) => chatChannels().some((one) => one.id === channel) || channel.startsWith('news:');
// The words as the chat shows them, "@" with no name after it.
const unnamed = (text, tags) => tags.reduce((said, { written }) => said.replaceAll(`@${written}`, '@'), shownText(text)).replace(/@[\p{L}\p{N}_'-]+/gu, '@');

// Reads a message just sent (chat.js, sendChat), after the answer: its `id`, `channel`
// and `text` as kept, the `role` of its writer (chatRole) and the characters it tags.
export function judgeLater(context, { id, channel, role, text, tags }) {
  if (!judgeOn(context.env) || role || !everyoneReads(channel)) return;
  const words = unnamed(text, tags);
  if ((words.match(/\p{L}/gu) ?? []).length < LEAST_LETTERS) return;
  context.waitUntil(judged(context, id, words).catch((error) => console.error('judge:', error)));
}

// Hidden for what was found in it, unless it is down already or the moderation has
// decided on it meanwhile. The report stands under the writer's own number (0359).
async function judged({ env, now }, id, words) {
  const { word } = await askJudge(env, words);
  if (word === null || word === 'ok') return;
  await env.DB.batch([
    env.DB
      .prepare(
        `INSERT INTO chat_reports (message_id, user_id, created_at, kind) SELECT id, user_id, ?, ? FROM chat_messages
         WHERE id = ? AND hidden_at IS NULL AND NOT EXISTS (SELECT 1 FROM chat_reports WHERE message_id = chat_messages.id AND closed_at IS NOT NULL)`,
      )
      .bind(now, word, id),
    env.DB.prepare('UPDATE chat_messages SET hidden_at = ? WHERE changes() = 1 AND id = ?').bind(now, id),
  ]);
}
