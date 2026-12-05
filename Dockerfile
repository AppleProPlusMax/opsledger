FROM node:24-slim AS web-builder
WORKDIR /app/web
COPY web/package*.json ./
RUN npm install
COPY web/ ./
RUN npm run build

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
COPY server/package*.json ./server/
RUN npm --prefix server install --omit=dev
COPY server/ ./server/
COPY --from=web-builder /app/web/dist ./web/dist
RUN mkdir -p /app/data
EXPOSE 3100
CMD ["node", "--no-warnings=ExperimentalWarning", "server/src/index.js"]
