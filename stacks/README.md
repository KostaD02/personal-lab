<h1>My Stacks</h1>

This directory contains the Docker Compose files for the services I use in my personal lab.

[`docker-compose.yml`](docker-compose.yml) is the master stack. It uses `include` to pull in every file below. One command brings the whole lab up.

> [!NOTE]
> These are the stacks I run. Take whichever ones you want, the layout is the part worth copying.

- [Configuration](#configuration)
- [Dashboard](#dashboard)
- [Finance](#finance)
- [Gaming](#gaming)
- [Media](#media)
- [Monitoring](#monitoring)
- [Network](#network)
- [Tools](#tools)
- [Utility](#utility)
- [Workspace](#workspace)

## Configuration

Secrets and personal values are not in the Compose files. A stack that needs them has a `.env.example` next to its `docker-compose.yml`. Copy it and fill in your own values before the first start:

```bash
cp .env.example .env
```

Git ignores `.env`, so the real values stay on the server. The guide is [How to keep secrets out of your Docker Compose files](https://konstantinedatunishvili.com/blog/docker-compose-env-file/).

## Dashboard

- [Homarr](dashboard/homarr/docker-compose.yml)

## Finance

- [Sure](finance/sure/docker-compose.yml)

## Gaming

- [Steam Idler](gaming/steam-idler/docker-compose.yml)

## Media

- [Arr Suite](media/arr-suite/docker-compose.yml) ([readme](media/arr-suite/README.md))
- [Immich](media/immich/docker-compose.yml) ([readme](media/immich/README.md))

## Monitoring

- [Glances](monitoring/glances/docker-compose.yml)

## Network

- [Cloudflare Tunnel](network/cloudflare/docker-compose.yml) ([guide](https://konstantinedatunishvili.com/blog/cloudflare-tunnel-home-server/))

## Tools

- [IT Tools](tools/it-tools/docker-compose.yml)

## Utility

- [Filebrowser](utility/filebrowser/docker-compose.yml)
- [MicroBin](utility/microbin/docker-compose.yml)
- [qBittorrent](utility/qbittorrent/docker-compose.yml) ([readme](utility/qbittorrent/README.md))
- [Stirling PDF](utility/stirling-pdf/docker-compose.yml)
- [Vaultwarden](utility/vaultwarden/docker-compose.yml)

## Workspace

- [Code Server](workspace/code-server/docker-compose.yml)
- [Excalidraw](workspace/excalidraw/docker-compose.yml)
- [Kan](workspace/kan/docker-compose.yml)
- [n8n](workspace/n8n/docker-compose.yml) ([readme](workspace/n8n/README.md), [guide](https://konstantinedatunishvili.com/blog/n8n-home-server-setup/))
- [NoteDiscovery](workspace/notediscovery/docker-compose.yml)

Have fun!
