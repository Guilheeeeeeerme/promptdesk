FROM node:22-alpine AS build
WORKDIR /app/demo
COPY apps/demo/package*.json ./
RUN npm ci
COPY apps/chat-worker/src/*.ts ../chat-worker/src/
COPY apps/chat-worker/prompts/registry.yml ../chat-worker/prompts/
COPY apps/demo/ ./
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/demo/node_modules node_modules
COPY --from=build /app/demo/dist dist
USER node
ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "dist/api.js"]
