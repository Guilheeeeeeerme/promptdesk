FROM node:22-alpine AS build
WORKDIR /web
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build:demo
FROM caddy:2-alpine
COPY --from=build /web/dist /srv
USER 1000
CMD ["caddy","file-server","--root","/srv","--listen",":8080"]
