FROM node:26.15.1-bookworm-slim@sha256:91800df00693b328158b9ed5ed77eb28d63afdba500fed37789eed57dc17e214 AS build

WORKDIR /app
COPY --chown=node:node package.json package-lock.json .npmrc ./
RUN chown node:node /app
USER node
RUN npm ci
COPY --chown=node:node . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.31.7-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e
COPY --from=build /app/dist/ /usr/share/nginx/html/
EXPOSE 8080
USER 101
