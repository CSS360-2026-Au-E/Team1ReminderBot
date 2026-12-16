import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import store from "../src/helpers/reminderStore.js";
import tomorrowCommand, {
  getTomorrowReminders
} from "../src/commands/reminderTomorrow.js";
import duplicateCommand from "../src/commands/reminderDuplicate.js";

describe("Tomorrow reminders", () => {
  it("returns only tomorrow's reminders in sorted order", () => {
    const user = randomUUID();
    const now = Date.parse("2026-12-16T20:00:00Z");

    store.addReminder(user, "Later", "2026-12-17T22:00:00Z");
    store.addReminder(user, "Earlier", "2026-12-17T18:00:00Z");
    store.addReminder(user, "Today", "2026-12-16T23:00:00Z");
    store.addReminder(user, "Another day", "2026-12-18T20:00:00Z");

    const results = getTomorrowReminders(user, now);
    assert.deepEqual(
      results.map(r => r.message),
      ["Earlier", "Later"]
    );
  });

  it("does not show another user's reminders", () => {
    const user = randomUUID();
    store.addReminder(user, "Private", "2026-12-17T20:00:00Z");

    assert.equal(
      getTomorrowReminders(
        randomUUID(),
        Date.parse("2026-12-16T20:00:00Z")
      ).length,
      0
    );
  });

  it("shows an empty message when no reminders exist", async () => {
    let reply;
    await tomorrowCommand.execute({
      user: { id: randomUUID() },
      reply: async value => { reply = value; }
    });

    assert.match(reply.content, /no reminders/i);
    assert.equal(reply.ephemeral, true);
  });
});

describe("Duplicate reminder", () => {
  async function duplicate(user, id, date) {
    let reply;
    await duplicateCommand.execute({
      user: { id: user },
      options: {
        getString: name => name === "id" ? id : date
      },
      reply: async value => { reply = value; }
    });
    return reply;
  }

  it("copies a reminder and preserves the original", async () => {
    const user = randomUUID();
    const original = store.addReminder(
      user, "Study", Date.now() + 3600000,
      "daily", "Library"
    );

    const date = new Date(Date.now() + 7 * 86400000)
      .toISOString().slice(0, 10) + " 12:00";

    const reply = await duplicate(user, original.shortId, date);
    const reminders = store.getUpcomingReminders(user);
    const copy = reminders.find(r => r.id !== original.id);

    assert.equal(reminders.length, 2);
    assert.equal(copy.message, original.message);
    assert.equal(copy.repeat, original.repeat);
    assert.equal(copy.place, original.place);
    assert.notEqual(copy.shortId, original.shortId);
    assert.notEqual(copy.nextRun, original.nextRun);
    assert.equal(
      reminders.find(r => r.id === original.id).nextRun,
      original.nextRun
    );
    assert.match(reply.content, /successfully/i);
  });

  it("rejects reminders belonging to another user", async () => {
    const original = store.addReminder(
      randomUUID(), "Private", Date.now() + 3600000
    );
    const user = randomUUID();

    const reply = await duplicate(
      user, original.shortId, "2027-01-01 12:00"
    );

    assert.match(reply.content, /not found/i);
    assert.equal(store.getUpcomingReminders(user).length, 0);
  });

  it("rejects a date in the past", async () => {
    const user = randomUUID();
    const original = store.addReminder(
      user, "Study", Date.now() + 3600000
    );

    const reply = await duplicate(
      user, original.shortId, "2020-01-01 12:00"
    );

    assert.match(reply.content, /already passed/i);
    assert.equal(store.getUpcomingReminders(user).length, 1);
  });
});
