FROM node:24-bookworm as builder

WORKDIR /app

COPY package*.json ./

RUN npm install

COPY . .

RUN npm run build

FROM node:24-bookworm as prod

WORKDIR /app

ENV NODE_ENV=production
ENV REMINDER_DB_PATH=/data/reminders.sqlite

COPY package*.json ./
COPY --from=builder /app/build /app/build

RUN npm ci --omit=dev

ENTRYPOINT [ "npm", "run", "prod" ]
