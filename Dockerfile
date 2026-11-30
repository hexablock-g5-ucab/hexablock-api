# Debian slim, not Alpine: bcrypt and Prisma's engines expect glibc and OpenSSL.
FROM node:24-bookworm-slim AS base
WORKDIR /app
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

FROM base AS build
# `prepare` installs git hooks and there is no repository in the image.
COPY package.json package-lock.json ./
RUN npm pkg delete scripts.prepare \
  && npm ci --no-audit --no-fund
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build
# `prisma` is a production dependency: `migrate deploy` needs its CLI at start.
RUN npm prune --omit=dev --no-audit --no-fund

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
# Check the environment, apply pending migrations, then replace the shell with
# the API process.
CMD ["sh", "-c", "node dist/infrastructure/config/check-env.js && node_modules/.bin/prisma migrate deploy && exec node dist/main"]
