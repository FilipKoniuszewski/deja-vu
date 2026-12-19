FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18 AS build
WORKDIR /build
COPY package.json bun.lock ./
RUN bun install --production --frozen-lockfile --ignore-scripts
COPY src/ src/
RUN bun build src/private/index.ts --target=bun --outfile=/build/server.js

FROM oven/bun:1.4.5@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18
WORKDIR /app
RUN mkdir /data && chown bun:bun /data
COPY --from=build /build/server.js ./
COPY deploy/probe.ts ./
ENV NODE_ENV=production TZ=Europe/Warsaw PRIVATE_DATA_DIR=/data
USER bun
ENTRYPOINT ["bun", "server.js"]
CMD ["serve"]
