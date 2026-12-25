FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w packages/shared && npm run build -w apps/api && npm prune --omit=dev && mkdir /app/.local && chown node:node /app/.local
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node","apps/api/dist/main.js"]
