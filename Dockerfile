# 1. Build the React app
FROM node:22-alpine AS client
WORKDIR /client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# 2. The API, which also serves the built React app
FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY migrations/ ./migrations/
COPY scripts/ ./scripts/
COPY src/ ./src/
COPY --from=client /client/dist ./client/dist
USER node
# node directly, not npm: npm does not pass SIGTERM on reliably
CMD ["node", "src/server.js"]
