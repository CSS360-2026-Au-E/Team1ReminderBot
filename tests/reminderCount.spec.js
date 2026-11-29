import { strict as assert } from "node:assert";
import remindersCommand from "../src/commands/reminders";
import reminderStore from "../src/helpers/reminderStore";

describe("Upcoming reminder count", function () {
  async function getReply(userId) {
    let response;
    await remindersCommand.execute({
      user: { id: userId },
      reply: async (value) => { response = value; }
    });
    return response.content;
  }

  it("displays zero when there are no reminders", async function () {
    const content = await getReply("count-empty-user");
    assert.ok(content.includes("Total upcoming reminders: 0"));
  });

  it("counts all upcoming reminders across pages", async function () {
    const userId = "count-test-user";
    for (let i = 0; i < 5; i++) {
      reminderStore.addReminder(userId, `Task ${i}`, Date.now() + 60000);
    }
    const content = await getReply(userId);
    assert.ok(content.includes("Total upcoming reminders: 5"));
  });

  it("does not count another user's reminders", async function () {
    reminderStore.addReminder("other-user", "Other task", Date.now() + 60000);
    const content = await getReply("count-private-user");
    assert.ok(content.includes("Total upcoming reminders: 0"));
  });

  it("updates the count after completing a reminder", async function () {
    const userId = "count-done-user";
    const reminder = reminderStore.addReminder(userId, "Task", Date.now() + 60000);
    reminderStore.markReminderDone(userId, reminder.id);
    const content = await getReply(userId);
    assert.ok(content.includes("Total upcoming reminders: 0"));
  });
});
