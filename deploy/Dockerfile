# One image serves the API and the built React site. Build from the repo root:
#   docker build -f deploy/Dockerfile -t lakeside .
FROM node:22-bookworm-slim AS client
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client ./
# Same-origin API: the site calls /api on the domain it was loaded from
ARG VITE_WHATSAPP_NUMBER=254700000000
ENV VITE_USE_API=true VITE_API_URL= VITE_WHATSAPP_NUMBER=$VITE_WHATSAPP_NUMBER
RUN npm run build

FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY server/package*.json server/
# better-sqlite3 ships prebuilt binaries (x64 + arm64). --ignore-scripts stops npm from trying a source
# build, which would need python/make/g++ that this slim image does not have.
RUN cd server && npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server server
COPY database database
COPY --from=client /app/client/dist client/dist
RUN mkdir -p /data && chown -R node:node /data /app
USER node
ENV PORT=4000 DB_PATH=/data/lakeside.db UPLOAD_DIR=/data/uploads BACKUP_DIR=/data/backups TRUST_PROXY=true
VOLUME /data
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
WORKDIR /app/server
CMD ["node", "src/index.js"]
