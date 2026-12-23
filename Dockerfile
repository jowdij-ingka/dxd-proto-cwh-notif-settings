FROM node:26.14.0-bookworm-slim@sha256:c54438ba7af5c051f986abcbd084d07111a0c442343f3c27941806a4dddcb57c AS build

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
