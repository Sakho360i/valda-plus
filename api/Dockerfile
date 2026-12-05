FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY public ./public
# La base SQLite vit dans /data : montez-y un disque persistant (Render Starter, volume Docker).
# Le service tourne en root car les disques Render sont montés avec les droits root.
ENV DB_PATH=/data/valda.db
RUN mkdir -p /data
EXPOSE 3000
CMD ["node", "--no-warnings", "src/server.js"]
