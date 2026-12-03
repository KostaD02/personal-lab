<h1>0.7 Remote Access with Cloudflare Tunnel</h1>

Our stacks are running, but they only answer on the LAN. Now it is time to open one of them to the internet. We are going to do it **without forwarding a single port** on your router.

> [!NOTE]
> This is the approach I use. A classic reverse proxy with port forwarding and Let's Encrypt works too, the important part is understanding what the tunnel replaces.

- [Why Not Port Forwarding](#why-not-port-forwarding)
- [How It Works](#how-it-works)
- [Creating the Tunnel](#creating-the-tunnel)
  - [Setup](#setup)
  - [Docker Compose Configuration](#docker-compose-configuration)
  - [Ingress Rules](#ingress-rules)
- [Exposing a Service](#exposing-a-service)
- [Telling the Service Its Public URL](#telling-the-service-its-public-url)
- [Locking It Down](#locking-it-down)
- [Summary](#summary)

## Why Not Port Forwarding

Port forwarding means opening `80` and `443` on your router and pointing them at the server. That needs a stable public address. It puts your server in front of the whole internet, and it leaves you managing certificates.

A tunnel flips the direction. The server dials **out** to Cloudflare and holds that connection open. Nothing listens for inbound traffic, so there is no port to scan and no firewall rule to write. It also works behind CGNAT, where port forwarding is simply not possible.

## How It Works

```mermaid
flowchart LR
    B["Browser"] -- HTTPS --> CF["Cloudflare edge<br/>TLS terminates here"]
    CF -- "request pushed down the tunnel" --> CD

    subgraph host["Our server"]
        subgraph net["proxy-nw network"]
            CD["cloudflared"] -- HTTP --> S["service:PORT"]
        end
    end

    CD -. "connection opened outbound, from the inside" .-> CF
```

The request hits Cloudflare first. Cloudflare matches the hostname against our ingress rules and pushes it down the open connection to `cloudflared`. From there it reaches the target container **by name**, over our shared `proxy-nw` network.

Two things follow from this, and both bite later:

- **TLS terminates at Cloudflare**, not at our service. The last hop is plain HTTP, which is fine because it never leaves the Docker network.
- **The service never learns its own public hostname** unless we tell it.

## Creating the Tunnel

Open the [Cloudflare Zero Trust dashboard](https://one.dash.cloudflare.com/) and go to **Networks > Tunnels > Create a tunnel**. Pick **Cloudflared**, name it, and copy the token it gives you. That token is the only credential the container needs.

> [!CAUTION]
> **The Secret Rule:** the tunnel token authenticates our server to Cloudflare. Treat it like a password and keep it out of git.

### Setup

Create the specific directory for the stack:

```bash
mkdir -p /opt/stacks/network/cloudflare
cd /opt/stacks/network/cloudflare
vim docker-compose.yml
```

### Docker Compose Configuration

Based on the [official documentation](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/):

```yaml
services:
  tunnel:
    container_name: cloudflared-tunnel
    image: cloudflare/cloudflared:latest
    restart: unless-stopped
    user: root
    volumes:
      - ./config.yml:/etc/cloudflared/config.yml:ro
    command: tunnel --config /etc/cloudflared/config.yml run --token YOUR_ACCESS_TOKEN
    networks:
      - proxy-nw

networks:
  proxy-nw:
    external: true
```

Joining `proxy-nw` is what lets `cloudflared` reach our other containers by name. Without it the tunnel connects to Cloudflare happily, then fails to resolve anything locally.

> [!NOTE]
> Replace `YOUR_ACCESS_TOKEN` with the token from the dashboard.

### Ingress Rules

```bash
vim config.yml
```

```yaml
tunnel: YOUR_TUNNEL_ID
ingress:
  - hostname: YOUR_SERVICE.YOUR_DOMAIN
    service: http://YOUR_SERVICE:YOUR_PORT
  - service: http_status:404
```

> [!IMPORTANT]
> **The Order Rule:** rules are read top to bottom and the first match wins, so the catch-all `http_status:404` must always be last. Without it `cloudflared` refuses to start.

Notice that `service` points at the **container name and its internal port**, not at the host IP and not at a published port. Both containers share `proxy-nw`, so Docker's own DNS resolves the name for us.

## Exposing a Service

Let's take [n8n](../stacks/workspace/n8n/) as the example. We append a rule and restart the tunnel:

```yaml
tunnel: YOUR_TUNNEL_ID
ingress:
  - hostname: n8n.YOUR_DOMAIN
    service: http://n8n:5678
  - service: http_status:404
```

```bash
cd /opt/stacks/network/cloudflare
docker compose restart tunnel
```

Cloudflare creates the DNS record for us when the route is added, so there is no CNAME to write by hand.

> [!NOTE]
> Our container does **not** need a `ports:` block for this to work. The tunnel reaches it over the Docker network, so a service can be public on the internet and still invisible on the LAN.

## Telling the Service Its Public URL

This is the step that is easy to miss. Our container only ever sees a plain HTTP request from `cloudflared`, so anything it generates itself comes out as `http://` pointing at an internal name. Webhook URLs, reset links, emails, all wrong.

Most self-hosted apps have settings for this. For n8n we set:

```yaml
environment:
  - N8N_HOST=n8n.YOUR_DOMAIN
  - N8N_PROTOCOL=https
  - WEBHOOK_URL=https://n8n.YOUR_DOMAIN/
  - N8N_SECURE_COOKIE=true
```

The names change per application, the pattern does not: **tell it the hostname, tell it the scheme**. `N8N_SECURE_COOKIE=true` can stay at its secure default precisely because the browser really is on HTTPS, even though our last hop inside Docker is not.

## Locking It Down

The tunnel publishes our service to the whole internet. Its own login page is now the only barrier, and for anything administrative that is thin.

[Cloudflare Access](https://developers.cloudflare.com/cloudflare-one/policies/access/) puts authentication **in front of** the hostname, so unauthenticated requests are rejected at the edge and never reach our server at all. Go to **Zero Trust > Access > Applications**, add a self-hosted application for the hostname, and attach a policy, for example allowing only your own email address.

> [!CAUTION]
> **The Second Door:** a `ports:` block on the target container also publishes it on the LAN, and that path never passes through Cloudflare. Any Access policy on the hostname does not apply to it. If the tunnel should be the only way in, drop the `ports` block.

## Summary

We replaced port forwarding, certificates and dynamic DNS with one outbound connection and a list of rules.

- **Transport Layer**: `cloudflared` dials out and holds the connection, so nothing on the server listens for inbound traffic and CGNAT stops being a problem.
- **Routing Layer**: ingress rules map a hostname to a container name on `proxy-nw`, so services never need a published port to be reachable.
- **Application Layer**: each service is told its own public hostname and scheme, otherwise it hands out internal `http://` links that nobody outside can use.
- **Access Layer**: Cloudflare Access gates the hostname before traffic reaches the host, and a published port is the one door it cannot guard.

Have fun!
