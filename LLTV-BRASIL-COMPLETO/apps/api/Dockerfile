FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json ./
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/* && npm install --workspace apps/api --omit=dev
COPY apps/api ./apps/api
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm","run","start","--workspace","apps/api"]
