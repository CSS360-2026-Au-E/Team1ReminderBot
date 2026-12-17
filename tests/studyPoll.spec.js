import { expect } from "chai";
import studyPoll from "../src/commands/studyPoll";
import interactionCreate from "../src/events/interactionCreate";

async function createTestPoll() {
  let reply;

  const guildId = "study-poll-command-guild";
  const channelId = "study-poll-command-channel";
  const creatorId = "study-poll-command-creator";

  await studyPoll.execute({
    inGuild: () => true,
    guildId,
    channelId,
    user: { id: creatorId },
    options: {
      getString: (name) =>
        ({
          question: "When should we study?",
          slot1: "Tuesday 6 PM PT",
          slot2: "Wednesday 5 PM PT",
          slot3: null,
          slot4: null,
          slot5: null,
        })[name] ?? null,
    },
    reply: async (payload) => {
      reply = payload;
    },
  });

  const voteButtons = reply.components[0].toJSON().components;
  const closeButton = reply.components[1].toJSON().components[0];

  return {
    reply,
    voteButtonIds: voteButtons.map((button) => button.custom_id),
    closeButtonId: closeButton.custom_id,
    guildId,
    channelId,
    creatorId,
  };
}

function makeButtonInteraction({ customId, guildId, channelId, userId }) {
  const replies = [];
  let update;

  return {
    customId,
    guildId,
    channelId,
    user: { id: userId },
    replies,
    get updatePayload() {
      return update;
    },
    reply: async (payload) => replies.push(payload),
    update: async (payload) => {
      update = payload;
    },
  };
}

describe("Group study polls", function () {
  it("creates a public poll with vote and close buttons", async function () {
    const poll = await createTestPoll();

    expect(poll.reply.content).to.include("When should we study?");
    expect(poll.reply.content).to.include("Tuesday 6 PM PT");
    expect(poll.reply.content).to.include("Wednesday 5 PM PT");
    expect(poll.reply.components).to.have.length(2);
    expect(poll.voteButtonIds[0]).to.include("studypoll:vote:");
    expect(poll.closeButtonId).to.include("studypoll:close:");
  });

  it("lets a member change their vote", async function () {
    const poll = await createTestPoll();

    const firstVote = makeButtonInteraction({
      customId: poll.voteButtonIds[0],
      guildId: poll.guildId,
      channelId: poll.channelId,
      userId: "study-poll-voter",
    });
    await studyPoll.handleButton(firstVote);

    const changedVote = makeButtonInteraction({
      customId: poll.voteButtonIds[1],
      guildId: poll.guildId,
      channelId: poll.channelId,
      userId: "study-poll-voter",
    });
    await studyPoll.handleButton(changedVote);

    expect(changedVote.updatePayload.content).to.include("Tuesday 6 PM PT** — 0 vote(s)");
    expect(changedVote.updatePayload.content).to.include("Wednesday 5 PM PT** — 1 vote(s)");
    expect(changedVote.updatePayload.content).to.include("<@study-poll-voter>");
  });

  it("lets only the creator close the poll and announces a tie", async function () {
    const poll = await createTestPoll();

    for (const [customId, userId] of [
      [poll.voteButtonIds[0], "voter-one"],
      [poll.voteButtonIds[1], "voter-two"],
    ]) {
      await studyPoll.handleButton(
        makeButtonInteraction({
          customId,
          guildId: poll.guildId,
          channelId: poll.channelId,
          userId,
        })
      );
    }

    const unauthorizedClose = makeButtonInteraction({
      customId: poll.closeButtonId,
      guildId: poll.guildId,
      channelId: poll.channelId,
      userId: "another-member",
    });
    await studyPoll.handleButton(unauthorizedClose);
    expect(unauthorizedClose.replies[0].content).to.include("Only the poll creator");

    const creatorClose = makeButtonInteraction({
      customId: poll.closeButtonId,
      guildId: poll.guildId,
      channelId: poll.channelId,
      userId: poll.creatorId,
    });
    await studyPoll.handleButton(creatorClose);

    expect(creatorClose.updatePayload.content).to.include("Poll closed");
    expect(creatorClose.updatePayload.content).to.include("It's a tie");
  });
    it("routes study poll button clicks to the poll command", async function () {
    let handled = false;

    const interaction = {
      customId: "studypoll:vote:fake-poll-id:0",
      isButton: () => true,
      isModalSubmit: () => false,
      isStringSelectMenu: () => false,
      isChatInputCommand: () => false,
    };

    const client = {
      commands: new Map([
        [
          "studypoll",
          {
            handleButton: async () => {
              handled = true;
            },
          },
        ],
      ]),
    };

    await interactionCreate.execute(interaction, client);

    expect(handled).to.equal(true);
  });
});