# Builds the website and runs it on Node, because the contact page has to send mail.
#
# It matches deploy/deployment.yaml: the server listens on port 3000 (the PORT variable), runs
# as the non-root `node` user (UID 1000), and stores nothing. The Node major matches
# .node-version; bump them together. Both stages pin the image by digest, so Dependabot proposes
# each rebuilt image as a reviewed update.
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33
WORKDIR /app
COPY --from=build /app/build ./build
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json /app/server.js ./
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
USER 1000
CMD ["node", "server.js"]
