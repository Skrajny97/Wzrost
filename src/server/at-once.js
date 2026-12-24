// Several questions to the database in one go, each under its own name: a
// question of its own waits some milliseconds for the way there and back, and
// a screen that asked six one after another waited six times (24.12.2026, the
// author: „serio się gra zacina”). A name with null is not asked, and answers
// with no rows.
export async function atOnce(db, questions) {
  const asked = Object.entries(questions).filter(([, statement]) => statement);
  const answers = asked.length > 0 ? await db.batch(asked.map(([, statement]) => statement)) : [];
  return { ...Object.fromEntries(Object.keys(questions).map((name) => [name, []])), ...Object.fromEntries(asked.map(([name], at) => [name, answers[at].results])) };
}
