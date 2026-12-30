# Builds the website to finished files and serves them with nginx.
#
# It matches deploy/deployment.yaml: nginx listens on port 3000, runs as any user, writes
# only to /tmp, and stores nothing about visitors. Both images are pinned by digest, so
# Dependabot proposes each rebuilt image as a reviewed update.
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1-alpine@sha256:b5047b9b76845eac124358373c6852377c52e4b05834a47647e955dd91cb8f1e
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/.svelte-kit/redirects.conf /etc/nginx/redirects.conf
COPY --from=build /app/build /usr/share/nginx/html
COPY --from=build /app/.svelte-kit/site-nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 3000
USER 1000
ENTRYPOINT ["nginx", "-g", "daemon off;"]
