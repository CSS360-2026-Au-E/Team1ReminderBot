import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import store from "../src/helpers/reminderStore.js";
import remindersCommand from "../src/commands/reminders.js";

describe("Version 2.1 reminder improvements", function () {
  async function getReply(userId) {
    let response;
    await remindersCommand.execute({
      user: { id: userId },
      reply: async value => { response = value; }
    });
    return response;
  }

  it("generates short and unique reminder IDs", function () {
    const user = randomUUID();
    const reminders = Array.from({ length: 100 }, () =>
      store.addReminder(user, "Task", Date.now() + 60000)
    );

    for (const reminder of reminders) {
      assert.match(reminder.shortId, /^[a-f0-9]{8}$/);
    }

    assert.equal(
      new Set(reminders.map(r => r.shortId)).size,
      reminders.length
    );
  });

  it("supports editing with a short ID", function () {
    const user = randomUUID();
    const reminder = store.addReminder(
      user, "Original", Date.now() + 60000
    );

    assert.equal(
      store.editReminder(user, reminder.shortId, "Updated"),
      true
    );

    const saved = store.getUpcomingReminders(user)[0];
    assert.equal(saved.message, "Updated");
    assert.equal(saved.nextRun, reminder.nextRun);
    assert.equal(saved.id, reminder.id);
    assert.equal(saved.shortId, reminder.shortId);
  });

  it("preserves support for original UUIDs", function () {
    const user = randomUUID();
    const reminder = store.addReminder(
      user, "Original", Date.now() + 60000
    );

    assert.equal(
      store.editReminder(user, reminder.id, "Updated"),
      true
    );
  });

  it("prevents other users from modifying reminders", function () {
    const owner = randomUUID();
    const other = randomUUID();
    const reminder = store.addReminder(
      owner, "Private", Date.now() + 60000
    );

    assert.equal(
      store.editReminder(other, reminder.shortId, "Changed"),
      false
    );

    assert.equal(
      store.markReminderDone(other, reminder.shortId),
      false
    );

    assert.equal(
      store.snoozeReminder(other, reminder.shortId),
      false
    );
  });

  it("supports snoozing with short IDs", function () {
    const user = randomUUID();
    const reminder = store.addReminder(
      user, "Snooze", Date.now() + 60000
    );

    assert.equal(
      store.snoozeReminder(user, reminder.shortId),
      true
    );

    assert.ok(
      store.getUpcomingReminders(user)[0].nextRun >
      reminder.nextRun
    );
  });

  it("hides completed reminders but preserves history", async function () {
    const user = randomUUID();

    const completed = store.addReminder(
      user, "Completed task", Date.now() + 60000
    );

    store.addReminder(
      user, "Upcoming task", Date.now() + 120000
    );

    store.markReminderDone(user, completed.shortId);

    const response = await getReply(user);

    assert.ok(response.content.includes("Upcoming task"));
    assert.ok(!response.content.includes("Completed task"));
    assert.ok(!response.content.includes("Past Reminders"));
    assert.equal(store.getPastReminders(user).length, 1);
    assert.equal(response.ephemeral, true);
  });

  it("shows an empty message when no reminders are upcoming", async function () {
    const user = randomUUID();
    const response = await getReply(user);

    assert.ok(
      response.content.includes("No upcoming reminders.")
    );
    assert.equal(response.components[0].toJSON().components[0].label, "Search");
  });

  it("does not display another user's reminders", async function () {
    const user = randomUUID();
    const other = randomUUID();

    store.addReminder(
      other, "Someone else's reminder", Date.now() + 60000
    );

    const response = await getReply(user);

    assert.ok(
      !response.content.includes("Someone else's reminder")
    );
  });
});
