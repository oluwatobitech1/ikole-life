# Multiplayer server for Ikole 3D. Build from the repository root (it needs packages/shared):
#   docker build -f packages/realtime/Dockerfile -t ikole-realtime .
#   docker run -p 8787:8787 -e ALLOWED_ORIGINS=https://your-site.vercel.app ikole-realtime
FROM node:22-slim
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared packages/shared
COPY packages/realtime packages/realtime
RUN pnpm install --filter @ikole/realtime... --frozen-lockfile --ignore-scripts
ENV NODE_ENV=production PORT=8787
EXPOSE 8787
USER node
CMD ["pnpm", "--filter", "@ikole/realtime", "start"]
