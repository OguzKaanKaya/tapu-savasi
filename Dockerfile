FROM node:22-alpine
WORKDIR /app

# Önce bağımlılıklar (önbellek için)
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/server/package.json packages/server/
COPY packages/client/package.json packages/client/
RUN npm ci

COPY packages packages
RUN npm run build

ENV NODE_ENV=production
ENV PORT=3000
# Kalıcı disk buraya bağlanır (Render/Fly/Railway ayarında aynı yolu ver)
ENV DATA_DIR=/data
EXPOSE 3000
CMD ["npm", "start"]
