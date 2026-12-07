<h1>Documentation</h1>

These are the guides I wrote while building the server. They go from an empty drive to a running lab you can reach from outside.

Read them in order. Each one assumes the previous is done.

| # | Guide | What it covers |
| - | ----- | -------------- |
| 0.1 | [Arch Linux Installation](./01-arch-installation.md) | Flashing the install media and a clean Arch install, ready for a Docker-heavy workload. |
| 0.2 | [Server Life Cycle](./02-server-lifecycle.md) | Keeping the machine up 24/7: power recovery, no sleep, a responsive network interface. |
| 0.3 | [Storage Configuration](./03-storage-configuration.md) | Partitioning, formatting and mounting the secondary drives at `/mnt/data`. |
| 0.4 | [Automated Backups & Disaster Recovery](./04-automated-backups-disaster-recovery.md) | Engine-level dumps, SQLite snapshots and hardlinked rsync sets, scheduled by systemd. |
| 0.5 | [Docker Configuration](./05-docker-configuration.md) | Installing and tuning the engine, and the directory layout every stack expects. |
| 0.6 | [Initial Stack Deployment](./06-initial-stack-deployment.md) | Deploying the first two services and checking the setup end to end. |
| 0.7 | [Remote Access with Cloudflare Tunnel](./07-remote-access-cloudflare-tunnel.md) | Exposing a service over HTTPS without forwarding a port. |

## Conventions

These hold across every guide and every stack:

- Stacks live in `/opt/stacks/<category>/<app>/`, one folder per app.
- Data lives in `/mnt/data/appdata/<app>/`, never inside the stack folder and never inside Docker's own `/mnt/data/docker`. Deleting a stack does not take its data with it.
- Anything that has to be reachable joins the external `proxy-nw` network.
- Service names carry their app as a prefix, so nothing collides when the stacks are combined.

> [!NOTE]
> Values like `YOUR_DOMAIN`, `YOUR_TUNNEL_ID` or `YOUR_ACCESS_TOKEN` are placeholders. Replace them locally and keep the real ones out of git.

## Stacks

The service catalogue lives in [../stacks/README.md](../stacks/README.md).

Have fun!
