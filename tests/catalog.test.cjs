const test = require("node:test"),
  assert = require("node:assert/strict");
process.env.MEMORY_DB = "1";
const { db } = require("../apps/api/dist/db");
const {
  catalog,
  seedPrograms,
  taskSchema,
} = require("../apps/api/dist/catalog");
test("fresh migrations, repeatable seed and rubric constraints", async () => {
  await db.init();
  try {
    await seedPrograms();
    await seedPrograms();
    const programs = await catalog();
    assert.equal(programs.length, 30);
    for (const p of programs) {
      assert.equal(p.tasks.length, ["WD", "PY", "DS"].includes(p.code) ? 3 : 5);
      assert.equal(p.price, p.slug === "python-programming" ? 0 : 10000);
      for (const t of p.tasks) taskSchema.parse(t);
    }
  } finally {
    await db.close();
  }
});
