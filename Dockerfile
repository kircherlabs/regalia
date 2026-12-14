FROM node:24-alpine
WORKDIR /app
COPY server ./server
COPY src/game ./src/game
RUN mkdir /data && chown node:node /data
USER node
ENV PORT=8787 HOST=0.0.0.0 DATABASE_PATH=/data/rooms.sqlite
VOLUME ["/data"]
EXPOSE 8787
CMD ["node", "--disable-warning=ExperimentalWarning", "server/main.ts"]
