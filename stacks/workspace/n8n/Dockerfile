FROM docker:cli as dockercli

FROM n8nio/n8n:latest

USER root

COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker

RUN addgroup -g 962 docker_host && \
    addgroup node docker_host

USER node
