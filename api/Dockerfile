FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
# La base SQLite vit dans un volume pour survivre aux redémarrages
ENV DB_PATH=/data/valda.db
VOLUME ["/data"]
EXPOSE 3000
USER node
CMD ["node", "--no-warnings", "src/server.js"]
