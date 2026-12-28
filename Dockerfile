# One image that serves the page, the API and the live-fight socket on port 3001.
#   docker build -t parsequest .
FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare yarn@3.5.1 --activate
COPY package.json yarn.lock .yarnrc.yml tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/client apps/client
COPY apps/server/package.json apps/server/package.json
COPY apps/desktop/package.json apps/desktop/package.json
RUN yarn plugin import workspace-tools && yarn workspaces focus @parse-quest/client @parse-quest/server
RUN yarn workspace @parse-quest/client build

FROM node:24-alpine
WORKDIR /app
RUN corepack enable && corepack prepare yarn@3.5.1 --activate
COPY package.json yarn.lock .yarnrc.yml tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/server apps/server
COPY apps/client/package.json apps/client/package.json
COPY apps/desktop/package.json apps/desktop/package.json
RUN yarn plugin import workspace-tools && yarn workspaces focus @parse-quest/server
COPY --from=build /app/apps/client/dist /app/client-dist

ENV NODE_ENV=production
ENV PORT=3001
ENV CLIENT_DIST=/app/client-dist
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s CMD wget -qO- http://127.0.0.1:3001/api/health || exit 1
USER node
CMD ["yarn", "workspace", "@parse-quest/server", "start"]
