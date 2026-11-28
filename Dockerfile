# syntax=docker/dockerfile:1
# Static Angular files are architecture independent; build once on the runner CPU.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
RUN apk add --no-cache git
WORKDIR /customization
COPY UPSTREAM_COMMIT ./
COPY scripts/prepare-source.sh scripts/prepare-source.sh
COPY patches/five-levels.patch patches/five-levels.patch
RUN sh scripts/prepare-source.sh /source
# Include corresponding source and license in each distributed image.
RUN tar --exclude=.git -czf /sam-source.tar.gz -C /source .
WORKDIR /source/ui/src/main/webui
RUN --mount=type=cache,target=/root/.npm npm ci
RUN npx tsc --noEmit && npm test -- --watch=false \
    --include=src/app/features/sheets/sheet-form.spec.ts \
    --include=src/app/features/sheets/sheet-detail.spec.ts \
    --include=src/app/features/collections/collection-sheets.spec.ts
RUN npm run build

FROM caddy:2.11
COPY --from=build /source/ui/src/main/webui/dist/sam/browser /srv
COPY --from=build /source/docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /sam-source.tar.gz /usr/share/sam/source.tar.gz
COPY --from=build /source/LICENSE /usr/share/sam/LICENSE
LABEL org.opencontainers.image.title="SAM Musikkapelle UI" \
      org.opencontainers.image.description="SAM frontend with A–E difficulty levels and sheet contributions for all members" \
      org.opencontainers.image.source="https://github.com/mschabhuettl/sam-musikkapelle" \
      org.opencontainers.image.licenses="EUPL-1.2"
EXPOSE 80 443
