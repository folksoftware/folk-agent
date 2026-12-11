# One image for every app; compose.yaml picks the entry point. pnpm stays in the build stage.
FROM node:24-alpine AS build
RUN npm install --global pnpm@12
WORKDIR /app
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch --prod
COPY . .
RUN pnpm install --offline --frozen-lockfile --prod

FROM node:24-alpine
# Marks our images, so a deploy prunes only its own old ones.
LABEL folk-agent=app
WORKDIR /app
COPY --from=build /app .
RUN mkdir data && chown node data
USER node
