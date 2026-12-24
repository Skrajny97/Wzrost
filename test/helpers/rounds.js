// How many times in a row the server asks the database: a question takes some
// 15 ms in the game (24.12.2026, „serio się gra zacina”), so what does not
// wait for one another is asked together or side by side. A database that
// answers all it was asked at once together, so each such round waited for
// the one before it: `DB` for the server's code, `count()` the rounds so far.

export function rounds(db) {
  let count = 0;
  let waiting = [];
  const ask = (question) =>
    new Promise((resolve, reject) => {
      if (waiting.length === 0) setTimeout(answer, 0);
      waiting.push({ question, resolve, reject });
    });
  async function answer() {
    const asked = waiting;
    waiting = [];
    count += 1;
    const answers = await Promise.allSettled(asked.map((one) => one.question()));
    answers.forEach((one, index) => (one.status === 'fulfilled' ? asked[index].resolve(one.value) : asked[index].reject(one.reason)));
  }
  const statement = (raw) => ({
    raw,
    bind: (...values) => statement(raw.bind(...values)),
    first: () => ask(() => raw.first()),
    all: () => ask(() => raw.all()),
    run: () => ask(() => raw.run()),
  });
  return { DB: { prepare: (sql) => statement(db.prepare(sql)), batch: (list) => ask(() => db.batch(list.map((one) => one.raw))) }, count: () => count };
}
