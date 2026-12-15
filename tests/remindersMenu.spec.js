import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import store from "../src/helpers/reminderStore.js";
import reminders from "../src/commands/reminders.js";
import event from "../src/events/interactionCreate.js";

describe("/reminders menu", () => {
  it("searches privately, returns to the same page and confirms clearing", async () => {
    const user = { id: randomUUID() };
    const other = randomUUID();
    const due = Date.now() + 60000;
    for (const id of [user.id, other]) {
      const task = store.addReminder(id, id === other ? "Private notes" : "Old notes", due);
      store.markReminderDone(id, task.id);
    }
    for (let i = 0; i < 5; i++) store.addReminder(user.id, "Task " + i, due + i);

    let view;
    const client = { commands: new Map([["reminders", reminders]]) };
    const update = payload => { view = payload; };
    const click = label => {
      const button = view.components.flatMap(row => row.toJSON().components)
        .find(item => item.label === label);
      assert.ok(button && !button.disabled, label);
      return event.execute({
        user, customId: button.custom_id, isButton: () => true,
        update, showModal: modal => update(modal.toJSON())
      }, client);
    };

    await reminders.execute({ user, reply: update });
    assert.match(view.content, /Pending: 5 · Completed: 1/);
    await click("Next");
    await click("Show completed reminders");
    assert.match(view.content, /Old notes/);
    assert.doesNotMatch(view.content, /Private notes|Task/);
    await click("Back to reminders");
    assert.match(view.content, /Task 4/);
    await click("Search");
    await event.execute({
      user, customId: view.custom_id, isButton: () => false, isModalSubmit: () => true,
      fields: { getTextInputValue: () => "NOTES" }, update
    }, client);
    assert.match(view.content, /Old notes/);
    assert.doesNotMatch(view.content, /Private notes/);
    await click("Back to reminders");
    assert.match(view.content, /Task 4/);
    await click("Clear completed");
    await click("Cancel");
    assert.equal(store.getReminderStats(user.id).completed, 1);
    await click("Clear completed");
    await click("Delete completed");
    assert.match(view.content, /Pending: 5 · Completed: 0/);
    const controls = view.components.flatMap(row => row.toJSON().components);
    assert.ok(controls.find(item => item.label === "Show completed reminders").disabled);
    assert.equal(store.getReminderStats(other).completed, 1);
  });
});
