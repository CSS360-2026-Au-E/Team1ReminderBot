import {
  ActionRowBuilder, ButtonBuilder, ButtonStyle, MessageFlags, StringSelectMenuBuilder,
} from "discord.js";
import { DEFAULT_TIME_ZONE } from "./reminderTime.js";

export const calendarId = "reminder-calendar:";
const pacificDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: DEFAULT_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
});
const monthName = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "long", year: "numeric" });
const dayName = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
const iso = (date) => date.toISOString().slice(0, 10);
const monthStart = (month) => new Date(`${month}-01T00:00:00Z`);

export function reminderCalendar(month, now = new Date(), place = "") {
  const suffix = place ? "|" + place : "";
  const today = pacificDate.format(now);
  const currentMonth = today.slice(0, 7);
  const start = monthStart(month ?? currentMonth);
  const year = start.getUTCFullYear();
  const index = start.getUTCMonth();
  const previous = iso(new Date(Date.UTC(year, index - 1, 1))).slice(0, 7);
  const next = iso(new Date(Date.UTC(year, index + 1, 1))).slice(0, 7);
  const lastMonth = iso(new Date(Date.UTC(Number(today.slice(0, 4)) + 5, Number(today.slice(5, 7)) - 1, 1))).slice(0, 7);
  const days = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
  const calendarCells = Array(start.getUTCDay()).fill("  ");
  const choices = [];

  for (let day = 1; day <= days; day++) {
    const date = new Date(Date.UTC(year, index, day));
    const value = iso(date);
    calendarCells.push(String(day).padStart(2));
    if (value >= today) choices.push({ label: dayName.format(date), value });
  }

  const weeks = [];
  for (let day = 0; day < calendarCells.length; day += 7) {
    weeks.push(calendarCells.slice(day, day + 7).join(" "));
  }

  const components = [];
  // Discord limits each menu to 25 choices, so split a full month into two halves.
  for (const [index, dates] of [choices.filter(({ value }) => Number(value.slice(-2)) <= 15),
    choices.filter(({ value }) => Number(value.slice(-2)) > 15)].entries()) {
    if (!dates.length) continue;
    components.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder()
      .setCustomId(`${calendarId}day:${index}${suffix}`)
      .setPlaceholder(index === 0 ? "Choose a date from the 1st–15th" : "Choose a date from the 16th onward")
      .addOptions(dates)));
  }

  components.push(new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`${calendarId}month:${previous}${suffix}`)
      .setLabel("Previous month").setStyle(ButtonStyle.Secondary).setDisabled(previous < currentMonth),
    new ButtonBuilder().setCustomId(`${calendarId}month:${next}${suffix}`)
      .setLabel("Next month").setStyle(ButtonStyle.Secondary).setDisabled(next > lastMonth),
    new ButtonBuilder().setCustomId(`${calendarId}delay${suffix}`)
      .setLabel("After a delay").setStyle(ButtonStyle.Primary),
  ));

  return {
    content: `**${monthName.format(start)}** · Pacific time\nChoose a date to set its time.\n\`\`\`\nSu Mo Tu We Th Fr Sa\n${weeks.join("\n")}\n\`\`\``,
    components,
  };
}

export function openReminderCalendar(interaction) {
  const place = interaction.options?.getString("place")?.trim() || "";
  return interaction.reply({ ...reminderCalendar(undefined, new Date(), place), flags: MessageFlags.Ephemeral });
}
