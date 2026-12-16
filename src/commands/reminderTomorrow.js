import { SlashCommandBuilder } from "discord.js";
import reminderStore from "../helpers/reminderStore.js";
import { DEFAULT_TIME_ZONE } from "../helpers/reminderTime.js";

function dateKey(time) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(time));
}

export function getTomorrowReminders(userId, now = Date.now()) {
  const today = new Date(dateKey(now) + "T00:00:00Z");
  today.setUTCDate(today.getUTCDate() + 1);
  const tomorrow = today.toISOString().slice(0, 10);

  return reminderStore.getUpcomingReminders(userId)
    .filter(reminder => dateKey(reminder.nextRun) === tomorrow)
    .sort((a, b) => a.nextRun - b.nextRun);
}

const command = {
  data: new SlashCommandBuilder()
    .setName("remindertomorrow")
    .setDescription("View your reminders scheduled for tomorrow"),

  async execute(interaction) {
    const reminders = getTomorrowReminders(interaction.user.id);

    const lines = reminders.map(reminder =>
      `- ${reminder.message} (ID: ${reminder.shortId}) ` +
      `<t:${Math.floor(reminder.nextRun / 1000)}:t>`
    );

    const pages = [];
    let page = "**Tomorrow's Reminders (Pacific time)**";

    for (const line of lines) {
      if (page.length + line.length + 1 > 2000) {
        pages.push(page);
        page = "";
      }
      page += "\n" + line;
    }

    pages.push(page);

    await interaction.reply({
      content: reminders.length
        ? pages[0]
        : "You have no reminders scheduled for tomorrow.",
      ephemeral: true,
      allowedMentions: { parse: [] },
    });

    for (const content of pages.slice(1)) {
      await interaction.followUp({
        content,
        ephemeral: true,
        allowedMentions: { parse: [] },
      });
    }
  },
};

export default command;
