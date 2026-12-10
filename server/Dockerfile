FROM node:22-alpine
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund && npm install prisma@6.19.0 --no-save
COPY prisma ./prisma
RUN npx prisma generate
COPY src ./src
EXPOSE 4000
CMD ["node", "src/server.js"]
