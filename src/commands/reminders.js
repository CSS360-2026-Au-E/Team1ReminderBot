import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  SlashCommandBuilder,
} from "discord.js";
import reminderStore from "../helpers/reminderStore.js";

const { getUpcomingReminders, markReminderDone } = reminderStore;
const REMINDERS_PER_PAGE = 4;

function button(id, label, style = ButtonStyle.Secondary) {
  return new ButtonBuilder().setCustomId(`reminders:${id}`).setLabel(label).setStyle(style);
}

function createReply(userId, requestedPage = 0, notice = "") {
  const { pending, completed } = reminderStore.getReminderStats(userId);
  const upcoming = [...getUpcomingReminders(userId)]
    .sort((a, b) => a.nextRun - b.nextRun);
  const pageCount = Math.max(1, Math.ceil(upcoming.length / REMINDERS_PER_PAGE));
  const page = Math.min(Math.max(0, requestedPage), pageCount - 1);
  const pageReminders = upcoming.slice(
    page * REMINDERS_PER_PAGE,
    (page + 1) * REMINDERS_PER_PAGE
  );

  const upcomingText = pageReminders.length
    ? pageReminders
        .map(
          (reminder) =>
            `- ${reminder.message} (ID: ${reminder.shortId}) (Next: ${new Date(reminder.nextRun).toLocaleString()})`
        )
        .join("\n")
    : "No upcoming reminders.";

  const components = [];
  if (pageReminders.length) {
    components.push(new ActionRowBuilder().addComponents(
      pageReminders.map(({ id, shortId }) =>
        button(`done:${id}:${page}`, `Mark ${shortId} done`, ButtonStyle.Success)
      )
    ));
  }

  const controls = new ActionRowBuilder();
  if (pageCount > 1) {
    controls.addComponents(
      button(`page:${page - 1}`, "Previous").setDisabled(page === 0),
      button(`page:${page + 1}`, "Next").setDisabled(page === pageCount - 1)
    );
  }
  controls.addComponents(
    button(`search:${page}`, "Search", ButtonStyle.Primary),
    button(`completed:0:${page}`, "Show completed reminders").setDisabled(!completed),
    button(`clear:${page}`, "Clear completed", ButtonStyle.Danger).setDisabled(!completed)
  );
  components.push(controls);

  return {
    content: `${notice}Pending: ${pending} · Completed: ${completed}\n**Upcoming Reminders** (${page + 1}/${pageCount})\n${upcomingText}`,
    components,
    ephemeral: true,
  };
}

function completedReply(userId, requestedPage, returnPage) {
  const completed = reminderStore.getPastReminders(userId)
    .filter(entry => entry.status === "done")
    .sort((a, b) => b.time - a.time);
  const pageCount = Math.max(1, Math.ceil(completed.length / REMINDERS_PER_PAGE));
  const page = Math.min(Math.max(0, requestedPage), pageCount - 1);
  const start = page * REMINDERS_PER_PAGE;
  const lines = completed.slice(start, start + REMINDERS_PER_PAGE)
    .map(({ message, time }) => `- ${message} (Completed <t:${Math.floor(time / 1000)}:f>)`);

  const controls = new ActionRowBuilder();
  if (pageCount > 1) {
    controls.addComponents(
      button(`completed:${page - 1}:${returnPage}`, "Previous").setDisabled(page === 0),
      button(`completed:${page + 1}:${returnPage}`, "Next").setDisabled(page === pageCount - 1)
    );
  }
  controls.addComponents(button(`page:${returnPage}`, "Back to reminders"));
  return {
    content: `**Completed Reminders** (${page + 1}/${pageCount})\n${lines.join("\n") || "No completed reminders."}`,
    components: [controls],
  };
}

const command = {
  data: new SlashCommandBuilder()
    .setName("reminders")
    .setDescription("View counts, search reminders, mark them done or clear completed reminders"),

  async execute(interaction) {
    await interaction.reply(createReply(interaction.user.id));
  },

  async handleButton(interaction) {
    const [namespace, action, value, pageValue] = interaction.customId.split(":");
    if (namespace !== "reminders") return;

    const userId = interaction.user.id;

    if (action === "completed") {
      return interaction.update(completedReply(userId, Number(value), pageValue));
    }

    if (action === "search") {
      const input = new TextInputBuilder()
        .setCustomId("keyword")
        .setLabel("Keyword in any reminder")
        .setStyle(TextInputStyle.Short)
        .setMaxLength(200);
      return interaction.showModal(new ModalBuilder()
        .setCustomId(`reminders:results:${value}`)
        .setTitle("Search reminders")
        .addComponents(new ActionRowBuilder().addComponents(input)));
    }

    if (action === "results") {
      const keyword = interaction.fields.getTextInputValue("keyword");
      const matches = reminderStore.searchReminders(userId, keyword);
      const lines = matches.slice(0, 10).map(({ message, shortId }) =>
        `• ${shortId}: ${message.length > 160 ? message.slice(0, 160) + "…" : message}`
      );
      return interaction.update({
        content: matches.length
          ? `**Search results** (showing ${lines.length} of ${matches.length})\n${lines.join("\n")}`
          : "No reminders found.",
        components: [new ActionRowBuilder().addComponents(
          button(`page:${value}`, "Back to reminders"),
          button(`search:${value}`, "Search again", ButtonStyle.Primary)
        )],
      });
    }

    if (action === "clear") {
      return interaction.update({
        content: "Permanently delete all your completed reminders? Your pending reminders will stay.",
        components: [new ActionRowBuilder().addComponents(
          button(`page:${value}`, "Cancel"),
          button(`confirm:${value}`, "Delete completed", ButtonStyle.Danger)
        )],
      });
    }

    if (action === "confirm") {
      const count = reminderStore.clearCompletedReminders(userId);
      return interaction.update(createReply(userId, Number(value), `Cleared ${count} completed reminder(s).\n`));
    }

    if (action === "done") {
      const completed = markReminderDone(userId, value);

      if (!completed) {
        await interaction.reply({
          content: "That reminder is no longer active or does not belong to you.",
          ephemeral: true,
        });
        return;
      }

      await interaction.update(createReply(userId, Number(pageValue)));
      return;
    }

    if (action === "page") {
      await interaction.update(createReply(userId, Number(value)));
    }
  },
};

export default command;