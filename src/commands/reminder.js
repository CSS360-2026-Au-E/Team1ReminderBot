import {
  LabelBuilder, MessageFlags, ModalBuilder, SlashCommandBuilder,
  StringSelectMenuBuilder, TextInputBuilder, TextInputStyle,
} from "discord.js";
import { calendarId, openReminderCalendar, reminderCalendar } from "../helpers/reminderCalendar.js";
import reminderStore from "../helpers/reminderStore.js";
import { buildReminderTimes, MAX_OFFSETS } from "../helpers/reminderTime.js";

const formId = "reminder:create";
const beforeUnits = [
  { label: "Seconds", value: "s" },
  { label: "Minutes", value: "m" },
  { label: "Hours", value: "h" },
  { label: "Days", value: "d" },
];

// Discord renders <t:...> in each viewer's own time zone.
const discordTime = (ms) =>
  `<t:${Math.floor(ms / 1000)}:f> (<t:${Math.floor(ms / 1000)}:R>)`;

function readTiming(text) {
  const duration = /^(?:in\s+)?([1-9]\d*)\s*(s|m|h|d|seconds?|minutes?|hours?|days?)$/i.exec(text);
  if (!duration) return { date: text };

  const units = { s: "second", m: "minute", h: "hour", d: "day" };
  return { amount: Number(duration[1]), unit: units[duration[2][0].toLowerCase()] };
}

function readBefore(fields) {
  const amounts = (fields.getTextInputValue("before_amounts") ?? "").trim();
  const unit = fields.getStringSelectValues("before_unit")?.[0];

  if (!amounts) {
    if (unit) throw new Error("Enter an early reminder amount, or leave both early reminder fields blank.");
    return "";
  }

  const entries = amounts.split(",").map((entry) => entry.trim());
  if (entries.some((entry) => /^\d+$/.test(entry)) && !unit) {
    throw new Error("Choose a unit for your early reminder amounts.");
  }

  return entries.map((entry) => /^\d+$/.test(entry) ? `${entry}${unit}` : entry).join(",");
}

function readDateAndTime(fields, date) {
  const [hour] = fields.getStringSelectValues("hour");
  const minute = (fields.getTextInputValue("minute") ?? "").trim() || "0";
  if (!/^\d{1,2}$/.test(minute) || Number(minute) > 59) {
    throw new Error("Enter a minute from 0 to 59.");
  }
  return { date: `${date} ${hour}:${minute.padStart(2, "0")}` };
}

function reminderForm(date, place = "") {
  const suffix = place ? "|" + place : "";
  const form = new ModalBuilder()
    .setCustomId((date ? `${formId}:${date}` : formId) + suffix)
    .setTitle(date ? `Set a time for ${date}` : "Set a reminder after a delay")
    .addLabelComponents(new LabelBuilder().setLabel("What should I remind you about?")
      .setTextInputComponent(new TextInputBuilder()
        .setCustomId("message").setStyle(TextInputStyle.Paragraph).setMaxLength(1500)));

  if (date) {
    const hours = Array.from({ length: 24 }, (_, hour) => ({
      label: `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`,
      value: String(hour).padStart(2, "0"),
    }));
    form.addLabelComponents(
      new LabelBuilder().setLabel("Hour (Pacific time)")
        .setStringSelectMenuComponent(new StringSelectMenuBuilder()
          .setCustomId("hour").setPlaceholder("Choose an hour").addOptions(hours)),
      new LabelBuilder().setLabel("Minute (optional)")
        .setDescription("Leave blank for the top of the hour.")
        .setTextInputComponent(new TextInputBuilder()
          .setCustomId("minute").setStyle(TextInputStyle.Short).setMaxLength(2).setRequired(false)),
    );
  } else {
    form.addLabelComponents(new LabelBuilder().setLabel("How long from now?")
      .setTextInputComponent(new TextInputBuilder()
        .setCustomId("when").setStyle(TextInputStyle.Short)
        .setPlaceholder("30 minutes").setMaxLength(60)));
  }

  return form.addLabelComponents(
    new LabelBuilder().setLabel("Early reminder amounts (optional)")
      .setDescription(`Enter up to ${MAX_OFFSETS} numbers separated by commas.`)
      .setTextInputComponent(new TextInputBuilder()
        .setCustomId("before_amounts").setStyle(TextInputStyle.Short)
        .setPlaceholder("15 or 15, 30").setMaxLength(60).setRequired(false)),
    new LabelBuilder().setLabel("Early reminder unit")
      .setStringSelectMenuComponent(new StringSelectMenuBuilder()
        .setCustomId("before_unit").setPlaceholder("Choose a unit for the amounts above")
        .setRequired(false).setMinValues(0).addOptions(beforeUnits)),
  );
}

const command = {
  data: new SlashCommandBuilder()
    .setName("reminder")
    .setDescription("Open a form to schedule a reminder.")
    .addStringOption(option => option
      .setName("place")
      .setDescription("Optional place for this reminder")
      .setMaxLength(60)
      .setRequired(false)),

  execute: openReminderCalendar,

  isReminderForm(customId) {
    return customId.split("|")[0] === formId || customId.startsWith(`${formId}:`);
  },

  async handleCalendar(interaction) {
    const [base, ...parts] = interaction.customId.split("|");
    const place = parts.join("|");
    const [action, value] = base.slice(calendarId.length).split(":");
    if (action === "month") {
      await interaction.update(reminderCalendar(value, new Date(), place));
    } else if (action === "day") {
      await interaction.showModal(reminderForm(interaction.values[0], place));
    } else if (action === "delay") {
      await interaction.showModal(reminderForm(undefined, place));
    }
  },

  async handleForm(interaction) {
    const { fields } = interaction;
    const [base, ...parts] = interaction.customId.split("|");
    const place = parts.join("|").trim() || null;
    const date = base.slice(formId.length + 1);
    const message = fields.getTextInputValue("message").trim();

    let plan;
    try {
      if (!message) throw new Error("Enter something to be reminded about.");
      plan = buildReminderTimes({
        ...(date ? readDateAndTime(fields, date) : readTiming(fields.getTextInputValue("when").trim())),
        before: readBefore(fields),
      });
    } catch (error) {
      await interaction.reply({
        content: error.message,
        flags: MessageFlags.Ephemeral,
      });
      return;
    }

    for (const { time, label } of plan.times) {
      const text = label === "at the event" ? message : `${message} (${label})`;
      reminderStore.addReminder(interaction.user.id, text, time, "none", place);
    }

    const lines = plan.times.map(
      ({ time, label }) => `- ${discordTime(time)}, ${label}`
    );

    if (plan.skipped.length) {
      lines.push(
        `Skipped ${plan.skipped.join(", ")} before, since that time already passed.`
      );
    }

    const placeText = place ? ` at **${place}**` : "";

    await interaction.reply({
      content: `Reminder set for "${message}"${placeText}. I'll DM you:\n${lines.join(
        "\n"
      )}`,
      flags: MessageFlags.Ephemeral,
      allowedMentions: { parse: [] },
    });
  },
};

export default command;