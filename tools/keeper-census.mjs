// The Opiekun Grodu and the Zakład z Czartem on the live base, in sums: whether every siege was
// closed once the Opiekun took their place, whether every guild with members has its egg, how many
// help it, how hungry they are, and how the bet goes (DECISIONS.md, „Opiekun Grodu” and „Zakład z
// Czartem”). Only reading, with the deploy's Cloudflare token. The repository and its logs are
// public, so it prints no name, no id and nothing of one guild or character: counts of one or two
// as "<3". Run by .github/workflows/evening-census.yml (what=keeper); `--self-test` runs it on
// made-up rows without a base.
//
//   node tools/keeper-census.mjs [--since 2027-01-01T14:30:00+01:00]

const selfTest = process.argv.includes('--self-test');
const option = (name, fallback) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback);
const since = Date.parse(option('since', '2027-01-01T14:30:00+01:00'));

let sql;
if (selfTest) {
  const made = {
    oblężenia: [{ open: 0, closed: 14, void: 2 }],
    kronika: [{ n: 24 }],
    gildie: [{ guilds: 31, kept: 31, kinds: 14 }],
    etapy: [{ stage: 'egg', n: 30, hungry: 0, raged: 0 }, { stage: 'baby', n: 1, hungry: 1, raged: 0 }],
    pomoc: [{ helpers: 120, helps: 240, guilds: 25, members: 300 }],
    głosy: [{ voters: 60, guilds: 20 }],
    zakłady: [{ state: 'open', n: 18, signers: 55 }],
    kod: [{ n: 140 }],
    wpisy: [{ n: 3 }],
    kultywacja: [{ n: 1, people: 40 }, { n: 2, people: 7 }, { n: 3, people: 2 }],
    faq: [{ origin: 'arena' }],
  };
  sql = async (place) => made[place] ?? [];
} else {
  const token = String(process.env.CLOUDFLARE_API_TOKEN ?? '').trim();
  const account = String(process.env.CLOUDFLARE_ACCOUNT_ID ?? '').trim();
  if (!token || !account) {
    console.log('no Cloudflare token or account');
    process.exit(1);
  }
  const cf = async (path, init = {}) => {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    return { status: response.status, answer: await response.json().catch(() => null) };
  };
  const found = await cf('/d1/database?name=wzrost');
  const base = (found.answer?.result ?? []).find((one) => one.name === 'wzrost');
  if (!base) {
    console.log(`database not found: ${found.status}`);
    process.exit(1);
  }
  // The rows of a query: an error is told by its place and number alone.
  sql = async (place, text, params = []) => {
    const read = await cf(`/d1/database/${base.uuid}/query`, { method: 'POST', body: JSON.stringify({ sql: text, params }) });
    if (read.status !== 200) {
      console.log(`  błąd ${read.status} przy: ${place}`);
      return [];
    }
    return read.answer?.result?.[0]?.results ?? [];
  };
}

const few = (count) => (count > 0 && count < 3 ? '<3' : String(count ?? 0));
const [sieges = {}] = await sql('oblężenia', "SELECT SUM(ended_at IS NULL) AS open, SUM(ended_at >= ?1) AS closed, SUM(ended_at >= ?1 AND result = 'void') AS void FROM guild_sieges", [since]);
const [told = {}] = await sql('kronika', "SELECT COUNT(*) AS n FROM chat_messages WHERE chronicle_key LIKE 'siege:%' AND created_at >= ?", [since]);
const [guilds = {}] = await sql(
  'gildie',
  `SELECT COUNT(*) AS guilds, SUM(EXISTS (SELECT 1 FROM guild_keepers k WHERE k.guild_id = m.guild_id)) AS kept,
          (SELECT COUNT(DISTINCT kind) FROM guild_keepers) AS kinds
   FROM (SELECT DISTINCT guild_id FROM guild_members) m`,
);
const stages = await sql(
  'etapy',
  `SELECT json_extract(state, '$.stage') AS stage, COUNT(*) AS n, SUM(json_extract(state, '$.hungryAt') IS NOT NULL) AS hungry,
          SUM(json_extract(state, '$.rageAt') IS NOT NULL) AS raged FROM guild_keepers GROUP BY 1`,
);
const [help = {}] = await sql(
  'pomoc',
  `SELECT COUNT(*) AS helpers, SUM(helps) AS helps, COUNT(DISTINCT guild_id) AS guilds, (SELECT COUNT(*) FROM guild_members) AS members
   FROM guild_keeper_cares WHERE helped_at >= ?`,
  [since],
);
const [votes = {}] = await sql('głosy', 'SELECT COUNT(DISTINCT character_id) AS voters, COUNT(DISTINCT guild_id) AS guilds FROM guild_bet_votes WHERE voted_at >= ?', [since]);
const bets = await sql('zakłady', 'SELECT b.state, COUNT(*) AS n, SUM((SELECT COUNT(*) FROM guild_bet_signers s WHERE s.bet_id = b.id)) AS signers FROM guild_bets b GROUP BY 1');
const [code = {}] = await sql('kod', "SELECT COUNT(*) AS n FROM gift_codes_used WHERE gift_id = 'guild-keeper-2027-01'");
const [entries = {}] = await sql('wpisy', "SELECT COUNT(*) AS n FROM news WHERE draft LIKE '0.8.123%' AND published_at IS NOT NULL");
// How many meditate on how many at once (the character and its two Awatary), from 0.8.123 on.
const meditating = await sql(
  'kultywacja',
  `SELECT n, COUNT(*) AS people FROM (SELECT character_id, COUNT(*) AS n FROM (
     SELECT character_id FROM activities WHERE kind = 'cultivation' UNION ALL
     SELECT character_id FROM avatar_activities WHERE kind = 'cultivation' UNION ALL
     SELECT character_id FROM avatar2_activities WHERE kind = 'cultivation') GROUP BY character_id) GROUP BY n ORDER BY n`,
);
// The questions of the FAQ this version changes that the author once rewrote by hand in the game:
// those do not follow the data, so the author has to mend them there.
const rewritten = await sql('faq', "SELECT origin FROM faq WHERE origin IN ('work-queue', 'arena') AND question IS NOT NULL AND deleted_at IS NULL");

const STAGES = { egg: 'jajko', baby: 'młode', young: 'podrostek', adult: 'dorosły', elder: 'pradawny' };
const STATES = { open: 'do podpisania', running: 'w toku', won: 'wygrane', lost: 'przegrane', void: 'bez trzech podpisów' };
console.log('=== Oblężenia ===');
console.log(`  trwa jeszcze: ${few(sieges.open)}, zamknięte po wydaniu: ${few(sieges.closed)}, z tego niezaczęte: ${few(sieges.void)}; wpisy w Kronikach: ${few(told.n)}`);
console.log('=== Opiekun Grodu ===');
console.log(`  gildie z członkami: ${few(guilds.guilds)}, z jajkiem albo Opiekunem: ${few(guilds.kept)}, bez: ${few((guilds.guilds ?? 0) - (guilds.kept ?? 0))}; różnych stworów: ${few(guilds.kinds)}`);
for (const one of stages) console.log(`  ${STAGES[one.stage] ?? one.stage}: ${few(one.n)}, głodne: ${few(one.hungry)}, w szale: ${few(one.raged)}`);
console.log(`  pomogło: ${few(help.helpers)} z ${few(help.members)} członków, w ${few(help.guilds)} gildiach; pomocy razem: ${few(help.helps)}`);
console.log('=== Zakład z Czartem ===');
console.log(`  głosowało: ${few(votes.voters)} osób w ${few(votes.guilds)} gildiach`);
for (const one of bets) console.log(`  ${STATES[one.state] ?? one.state}: ${few(one.n)}, podpisów: ${few(one.signers)}`);
console.log(`=== Kod JAJKO ===\n  użyło: ${few(code.n)} kont`);
console.log(`=== „Co nowego?” 0.8.123 ===\n  wpisy: ${entries.n ?? 0} z 3`);
console.log('=== Kultywacja ===');
for (const one of meditating) console.log(`  medytuje naraz ${one.n}: ${few(one.people)}`);
console.log(`=== FAQ ===\n  pytania zmienione w tej wersji, a poprawione ręcznie w grze: ${rewritten.map((one) => one.origin).join(', ') || 'żadne'}`);
