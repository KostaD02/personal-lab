<h1>Documentation</h1>

These are the guides I wrote while building the server. They go from an empty drive to a running lab you can reach from outside.

The guides now live on my blog as the [self-hosting series](https://konstantinedatunishvili.com/tags/self-host). The files in this folder only point there. Read them in order, each one assumes the previous is done.

| Part | Article | What it covers |
| ---- | ------- | -------------- |
| 1 | [What is self-hosting and why I run my own server](https://konstantinedatunishvili.com/blog/what-is-self-hosting/) | What self-hosting is, what it costs and whether it is for you. |
| 2 | [How to install Arch Linux for a home server](https://konstantinedatunishvili.com/blog/install-arch-linux-home-server/) | Flashing the install media and a clean Arch install, ready for a Docker-heavy workload. |
| 3 | [How to keep a home server running 24/7](https://konstantinedatunishvili.com/blog/keep-home-server-running/) | Keeping the machine up 24/7: power recovery, no sleep, a responsive network interface. |
| 4 | [How to add storage that survives a reboot](https://konstantinedatunishvili.com/blog/home-server-storage/) | Partitioning, formatting and mounting the secondary drive at `/mnt/data`. |
| 5 | [How to configure Docker for a home server](https://konstantinedatunishvili.com/blog/docker-home-server-setup/) | Tuning the engine, and the directory layout every stack expects. |
| 6 | [How to deploy your first self-hosted services](https://konstantinedatunishvili.com/blog/first-self-hosted-services/) | Deploying the first two services and checking the setup end to end. |
| 7 | [How to expose a self-hosted service without opening a port](https://konstantinedatunishvili.com/blog/cloudflare-tunnel-home-server/) | Exposing a service over HTTPS with a Cloudflare Tunnel, without forwarding a port. |
| 8 | [How to back up a home server and test the restore](https://konstantinedatunishvili.com/blog/home-server-backups/) | Engine-level dumps, SQLite snapshots and hardlinked rsync sets, scheduled by systemd. |
| 9 | [How to monitor and maintain a home server](https://konstantinedatunishvili.com/blog/monitor-maintain-home-server/) | Glances, healthchecks, logs and a simple update and cleanup routine. |
| 10 | [How to keep secrets out of your Docker Compose files](https://konstantinedatunishvili.com/blog/docker-compose-env-file/) | Moving keys, tokens and personal values out of the Compose files into `.env`. |
| 11 | [How to self-host n8n on a home server](https://konstantinedatunishvili.com/blog/n8n-home-server-setup/) | n8n with the Docker client inside, published through the tunnel, with one open path for webhooks. |
| 12 | [How to set up an automatic pull request reviewer with n8n](https://konstantinedatunishvili.com/blog/n8n-auto-pr-review/) | A GitHub webhook, an n8n workflow and Claude Code that leaves a first review for a person to check. |

## Conventions

These hold across every guide and every stack:

- Stacks live in `/opt/stacks/<category>/<app>/`, one folder per app.
- Data lives in `/mnt/data/appdata/<app>/`, never inside the stack folder and never inside Docker's own `/mnt/data/docker`. Deleting a stack does not take its data with it.
- Anything that has to be reachable joins the external `proxy-nw` network.
- Secrets and personal values live in a `.env` file next to the Compose file. Git only gets the `.env.example`.
- Service names carry their app as a prefix, so nothing collides when the stacks are combined.

> [!NOTE]
> Values like `YOUR_DOMAIN`, `YOUR_TUNNEL_ID` or `YOUR_ACCESS_TOKEN` are placeholders. Most of them are in the `.env.example` of a stack. The real ones go in its `.env`, which git ignores.

## Stacks

The service catalogue lives in [../stacks/README.md](../stacks/README.md).

Have fun!
