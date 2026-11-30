import { ActionRowBuilder, ButtonBuilder, ButtonStyle } from "discord.js";
import reminderStore from "./reminderStore.js";

const { getDueReminders, isReminderStillScheduled, markReminderFired } = reminderStore;
let scheduler = null;

export function startReminderScheduler(client) {
  if (scheduler) return;

  async function sendDueReminders() {
    try {
      for (const reminder of getDueReminders()) {
        try {
          const user = await client.users.fetch(reminder.userId);
          if (!isReminderStillScheduled(reminder)) continue;

          await user.send({
            content: `⏰ Reminder: ${reminder.message}`,
            components: [
              new ActionRowBuilder().addComponents(
                new ButtonBuilder()
                  .setCustomId(`snooze:${reminder.id}:${reminder.nextRun}`)
                  .setLabel("Snooze 5 min")
                  .setStyle(ButtonStyle.Secondary)
              ),
            ],
          });

          markReminderFired(reminder);
        } catch (error) {
          console.error("Failed to process reminder:", error);
        }
      }
    } catch (error) {
      console.error("Failed to load due reminders:", error);
    } finally {
      scheduler = setTimeout(sendDueReminders, 10000);
    }
  }

  scheduler = setTimeout(sendDueReminders, 10000);
  console.log("Reminder scheduler started.");
}
