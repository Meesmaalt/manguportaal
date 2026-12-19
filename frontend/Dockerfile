FROM node:22-alpine
WORKDIR /app

COPY package.json ./
COPY frontend/package.json ./frontend/
RUN npm install --no-audit --no-fund --omit=dev

COPY . .

ARG VITE_BASE_PATH=/
ENV VITE_BASE_PATH=$VITE_BASE_PATH
ENV NODE_OPTIONS=--max-old-space-size=2048

RUN node scripts/build-card-rules.mjs
RUN npm run build --workspace=ohtu-mangud
RUN rm -rf dist && mkdir -p dist && cp -r frontend/dist/* dist/

ENV NODE_ENV=production
RUN mkdir -p /app/data

EXPOSE 3000
CMD ["npm", "run", "start"]
