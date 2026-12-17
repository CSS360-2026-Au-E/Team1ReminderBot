import { strict as assert } from "node:assert";
import helpCommand from "../src/commands/help";
import pingCommand from "../src/commands/ping";
import remindersCommand from "../src/commands/reminders";
import studyPollCommand from "../src/commands/studyPoll";

describe("Help command", function () {
  async function getReply() {
    let response;
    const commands = new Map([
  ["help", helpCommand],
  ["ping", pingCommand],
  ["reminders", remindersCommand],
  ["studypoll", studyPollCommand],
]);

    await helpCommand.execute({
      client: { commands },
      reply: async (value) => { response = value; }
    });

    return response;
  }

  it("lists available commands and descriptions", async function () {
    const response = await getReply();
    assert.ok(response.content.includes("/help"));
    assert.ok(response.content.includes("/ping"));
    assert.ok(response.content.includes("/reminders"));
    assert.ok(response.content.includes(pingCommand.data.description));
    assert.ok(response.content.includes("/studypoll"));
  });

  it("provides reminder usage instructions", async function () {
    const response = await getReply();
    assert.ok(response.content.includes("Getting started"));
    assert.ok(response.content.includes("calendar"));
    assert.ok(response.content.includes("After a delay"));
    assert.ok(response.content.includes("Use /studypoll"));
  });

  it("displays help privately", async function () {
    const response = await getReply();
    assert.equal(response.ephemeral, true);
  });
});
