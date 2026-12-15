
# Team1ReminderBot Architecture Guide

## Control Flow Graph – Reminder Command

```mermaid
flowchart TD
    A([Run /reminder]) --> K[Open private calendar]
    K --> M[Pick a date or choose a delay]
    M --> B[Read the submitted message, timing, and optional early pings]
    B --> C[Build reminder schedule]
    C -->|Invalid timing| D[Reply with validation error]
    C -->|Valid timing| E[Save each scheduled reminder]
    E --> F[Reply with scheduled times]
```

The command opens a private calendar. Selecting a date opens a Pacific-time form, and the delay button opens a quick reminder form. The form accepts optional early reminder amounts and offers a unit dropdown. The confirmation lists the scheduled times.

## System Context Diagram

![System Context Diagram](docs/diagrams/system-context.png)

This system context diagram shows the bot operating inside the system boundary while remaining connected to both the Discord user and the Discord platform. The user initiates reminder-related actions and receives responses through Discord, while the Discord Platform acts as the gateway that handles commands, events, and message delivery. The bot sits in the middle of this exchange and is responsible for processing commands and translating user requests into reminder behavior.

The architecture keeps concerns separated between the user-facing Discord experience and the bot’s internal logic. Discord handles the communication layer, including slash commands, gateway events, and DMs, while the bot interprets commands, calculates reminder timing, and prepares notifications. This arrangement makes the reminder workflow easier to understand and supports future growth, such as additional reminder features, event handling, or richer user interactions without tightly coupling the external interface to the bot’s core scheduling behavior.

  
## Data Flow Diagram – View and Complete Reminders

```mermaid
flowchart LR
    U[Discord user] -->|/reminders command| D[Discord]
    D -->|command interaction and user ID| C[src/commands/reminders.js]
    C -->|user ID query| S[(SQLite reminder database)]
    S -->|active reminders and history| C
    C -->|formatted list with Mark done buttons| D
    D -->|private reminder list| U
    U -->|clicks Mark done| D
    D -->|button interaction and user ID| I[src/events/interactionCreate.js]
    I -->|owner-checked completion update| S
    S -->|updated reminder state| I
    I -->|refreshed private list| D
    D -->|updated list| U
```

### Explanation
When a user runs /reminders, Discord sends the interaction and user ID to src/commands/reminders.js. The command requests that user's upcoming reminders and counts from src/helpers/reminderStore.js. The private reply offers completion buttons, keyword search across all reminders, and a confirmation step before clearing completed reminders.

When the user clicks Mark done, src/events/interactionCreate.js routes the button interaction to the reminders command. The store checks that the reminder belongs to the clicking user, removes it from the active list, and records when it was marked done. The bot refreshes the private list to show the updated state. The SQLite database preserves reminder state across restarts. Docker deployments mount a persistent volume for the database.

## Activity Diagram – User Reminder Process

```mermaid
flowchart TD
    A([Start]) --> B[Student opens Discord]
    B --> C[Student enters a reminder command]
    C --> D[Discord sends the request to the bot]
    D --> E{Are the reminder details valid?}
    E -->|No| F[Bot sends an error message]
    F --> Z([End])
    E -->|Yes| G[Bot creates and schedules the reminder]
    G --> H[Bot sends a confirmation]
    H --> I[Bot waits until the reminder is due]
    I --> J[Bot sends a reminder notification]
    J --> K[Student receives the notification]
    K --> Z
```

### Explanation

This activity diagram shows the user experience from creating a reminder to receiving a notification. A student enters a reminder command in Discord. The bot checks the details and either returns an error or creates the reminder. When the scheduled time arrives, the bot sends a notification to the student.

## User Layer

The user layer is the part of Team1ReminderBot that students interact with through Discord. Students can create reminders using `/reminder` and view upcoming and past reminders using `/reminders`.

Discord provides the user interface and passes commands to the bot. The bot's command handlers process the requests, while the reminder scheduling logic determines when notifications are sent. The bot communicates results back to the student through Discord confirmations, error messages, and reminder notifications.

The user layer separates the student-facing interface from the bot's internal processing. This makes it easier for students to use the bot without understanding its code.
  
