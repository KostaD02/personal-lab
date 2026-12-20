<h1> n8n </h1>

Self-hosted workflow automation. This stack answers on HTTPS from outside the network. The tunnel that makes it work is covered in [How to expose a self-hosted service without opening a port](https://konstantinedatunishvili.com/blog/cloudflare-tunnel-home-server/).

- [Setup](#setup)
- [LAN Only Alternative](#lan-only-alternative)
- [The Custom Image](#the-custom-image)
- [Public URL](#public-url)
- [Timezones](#timezones)
- [Security Notes](#security-notes)

## Setup

Create the network and the data directory:

```bash
docker network create proxy-nw
sudo mkdir -p /mnt/data/appdata/n8n/data
sudo chown -R 1000:1000 /mnt/data/appdata/n8n
```

Then add the ingress rule for this stack to the tunnel:

```yaml
- hostname: n8n.YOUR_DOMAIN
  service: http://n8n:5678
```

## LAN Only Alternative

[`docker-compose-easy.yml`](docker-compose-easy.yml) is the same stack without the tunnel. It serves plain HTTP on the server address, so there is no domain and no TLS. For this one, set `N8N_HOST` in `.env` to the address of the server.

I do not run this one. It is here if you want n8n on the LAN first and a domain later.

> [!CAUTION]
> **The Cookie Trap:** n8n only sends its auth cookie over a secure connection. On plain HTTP the login silently fails, so you also need `N8N_SECURE_COOKIE=false`. Set it on a LAN-only instance and nowhere else, because the session cookie then travels in clear text.

## The Custom Image

We build our own image instead of using `n8nio/n8n` directly. The base image ships **no Docker client**, so we copy the `docker` binary out of `docker:cli`. The `node` user then joins a group whose GID matches your host's `docker` group, and that matching GID is what makes the mounted socket readable from inside the container.

> [!IMPORTANT]
> **The Portability Rule:** `962` is this host's `docker` group GID, it is not universal. On another machine check it with `getent group docker` first and change the `addgroup -g` value to match, otherwise the socket stays unreadable.

## Public URL

We set `N8N_HOST`, `N8N_PROTOCOL` and `WEBHOOK_URL` ourselves. The container only ever sees a plain HTTP request from `cloudflared`, so it cannot work out its own public address. `WEBHOOK_URL` matters most: it is baked into every webhook URL the editor shows you, so a wrong value hands out links that point nowhere.

## Timezones

`TZ` sets the container clock. It does **not** set the timezone our Schedule and Cron nodes run in, which is what `GENERIC_TIMEZONE` controls.

> [!WARNING]
> **The Midnight Trap:** with `GENERIC_TIMEZONE` unset, n8n falls back to its own default of `America/New_York` no matter what `TZ` says. A workflow set to 09:00 fires at 09:00 New York time instead. Set both variables to the same value.

## Security Notes

This instance is deliberately permissive. The combination below means **anyone who can create or edit a workflow here effectively has root on the host**.

| Setting | What it grants |
| ------- | -------------- |
| `/var/run/docker.sock` mounted | Full control of the Docker engine, which is root on the host |
| `N8N_ENABLE_EXECUTE_COMMAND=true` | The Execute Command node runs shell commands |
| `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` | Workflows read the container's environment variables |
| `NODES_EXCLUDE=[]` | No nodes are disabled |
| `/opt/stacks` mounted read-only | Workflows read every stack file on the server |

That is the point, it lets our workflows manage the server itself, but it raises the stakes of the login page a long way.

> [!CAUTION]
> **The Thin Barrier:** the tunnel publishes this instance, so put a Cloudflare Access policy in front of the hostname. See [Locking it down](https://konstantinedatunishvili.com/blog/cloudflare-tunnel-home-server/#locking-it-down).

Have fun!
