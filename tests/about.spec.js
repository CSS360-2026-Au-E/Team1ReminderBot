import { strict as assert } from "node:assert";
import aboutCommand from "../src/commands/about";
import packageInfo from "../package.json";

describe("About command", function () {
  async function getReply() {
    let response;
    await aboutCommand.execute({
      reply: async (value) => { response = value; }
    });
    return response;
  }

  it("displays the bot name and purpose", async function () {
    const response = await getReply();
    assert.ok(response.content.includes("Team 1 Reminder Bot"));
    assert.ok(response.content.includes("reminders"));
  });

  it("displays the current package version", async function () {
    const response = await getReply();
    assert.ok(response.content.includes(`Version: ${packageInfo.version}`));
  });

  it("includes the GitHub repository link", async function () {
    const response = await getReply();
    assert.ok(response.content.includes(
      "https://github.com/CSS360-2026-Au-E/Team1ReminderBot"
    ));
  });

  it("displays information privately", async function () {
    const response = await getReply();
    assert.equal(response.ephemeral, true);
  });
});
