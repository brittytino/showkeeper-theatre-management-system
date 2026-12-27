# Showkeeper

One self-hosted platform for running a theatre: tickets, snacks and beverages, and every display in the building. It works for a single-screen hall or a multiplex, and it runs on a computer you own.

![The 3D landing page](landing/public/hero.jpg)

The sample theatre in the demo data and the 3D tour is called **Divine Cinemas**. Yours can be called anything.

This repository holds two things:

| | What it is | Where it runs |
|---|---|---|
| **The platform** | Booking site, tills, kitchen, door check, signage and admin | Your own computer |
| **The landing page** (`landing/`) | A 3D scroll-through tour that introduces the project | Vercel, as a static site |

## What it does

- **Tickets**: online booking with timed seat holds, a 3D view from each seat, box office till, QR and PDF tickets, promo codes, loyalty points, cancellations and refund tracking.
- **Food and drink**: menu with combos, add-ons at booking, counter till, order to seat, kitchen queue, stock counts and low-stock alerts.
- **Displays and flyers**: turn any TV into a lobby timetable, price board, door sign, menu board, order-number board or flyer slideshow. Change them all from one page and broadcast a notice or emergency message to every screen.
- **Programme**: film lookup that fills in cast, director, synopsis and running time, schedule with clash checking and cleaning time, seat plan editor, printable A4 flyers.
- **Business**: takings, occupancy, best sellers, spreadsheet export, staff roles, private hire enquiries, activity log, backup.

It has no online card gateway. Guests reserve and pay at the box office, or pay by UPI with a QR code that staff confirm.

## Install

You need a computer that stays on. All tills, phones and TVs on the same network can use it.

### With Docker

```bash
git clone https://github.com/brittytino/showkeeper-theatre-management-system.git
cd showkeeper-theatre-management-system
docker compose up -d
```

### With Node.js 22.18 or newer

```bash
git clone https://github.com/brittytino/showkeeper-theatre-management-system.git
cd showkeeper-theatre-management-system
npm ci
npm run build
npm start
```

Open <http://localhost:8080> and follow the three setup steps. They create the admin account; there is no default password. Do this before you make the server reachable from the internet, because the first visitor to an empty install becomes its admin.

From other devices, use the computer's network address, such as `http://192.168.1.20:8080`.

### Settings

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `8080` | Port to listen on (with Docker, the port on your computer) |
| `HOST` | `0.0.0.0` | Address to listen on. Use `127.0.0.1` behind a proxy on the same machine |
| `DATA_DIR` | `./data` | Database and uploaded media. `/data` in Docker |
| `TRUST_PROXY` | off | Set to `1` behind one reverse proxy or tunnel |
| `MAX_VIDEO_MB` | `1024` | Largest trailer or video upload |
| `FILMDB_CONTACT` | none | Your website or email, sent to Wikidata and Wikipedia with film lookups. Optional; they allow more requests when they know who is asking |

With Docker, `PORT` and `TRUST_PROXY` can go in a `.env` file next to `docker-compose.yml`. Add the others under `environment` in that file.

## Set up the TVs

1. On the TV, open `http://<server address>:8080/display` in its browser. It shows a six-digit code.
2. In the admin area, open **Signage**, add the display with that code, and choose what it shows.

The TV remembers its pairing, updates by itself and reconnects after a power cut. Portrait screens work too.

## Film details

In **Films → Add film**, search for a title and the form fills itself in. You can edit everything before saving, and **Look up** on an existing film refreshes it.

| Source | Key | Gives you | Terms |
|---|---|---|---|
| Wikidata and Wikipedia (default) | None | Title, cast, director, genre, language, running time, release date, synopsis, and a poster for the few films that have a free one | Free for any use. The film page credits Wikipedia, as its licence asks |
| [TMDB](https://developer.themoviedb.org/docs/getting-started) (optional) | Yours, added under **Settings → Film database** | The above plus posters, backdrops, trailers, local certificates, and lists of films now in cinemas and coming up | Free for non-commercial use. A theatre that sells tickets needs TMDB's written permission |

TMDB lists follow the country in your **Number and date style** setting, such as `en-IN`. Artwork is saved to your media folder, so displays keep working offline. TMDB's terms limit how long you may keep it (six months at the time of writing), so look the film up again if it runs longer.

## Staff roles

| Role | Can use |
|---|---|
| Admin | Everything, including staff accounts, settings and backup |
| Manager | Everything except staff accounts, settings and backup |
| Box office | Tonight board, ticket and snack tills, door check, bookings |
| Kitchen | Snack counter and kitchen queue |
| Usher | Tonight board and door check |

## Let customers in from the internet

Use HTTPS. Phone cameras also need it for the door check; a USB scanner or typed code works without it. In both cases below, set `TRUST_PROXY=1`.

**A tunnel** needs no router changes. With Cloudflare Tunnel, point a public hostname at `http://localhost:8080`.

**A reverse proxy** suits a machine with a public address. With Caddy, this is the whole file, and it fetches the certificate for you:

```
tickets.example.com {
    reverse_proxy localhost:8080
}
```

With nginx, turn buffering off so live updates arrive, and allow large uploads:

```nginx
location / {
    proxy_pass http://127.0.0.1:8080;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
    proxy_read_timeout 1h;
    client_max_body_size 1024m;
}
```

Leave `TRUST_PROXY` off when nothing sits in front of the server.

## Back up and restore

**Settings → Download backup** saves the whole database as one file. It holds customer details and password hashes, so keep it somewhere private. Uploaded posters, flyers and videos are not in it: copy the `media` folder as well. With Docker:

```bash
docker compose cp showkeeper:/data/media ./media
```

To restore with Node.js, stop the server, delete `data/showkeeper.db-wal` and `data/showkeeper.db-shm` if they exist, save the backup as `data/showkeeper.db`, put `media` back in `data/`, and start again.

To restore with Docker, put the backup next to `docker-compose.yml` as `backup.db`, with the `media` folder if you have one:

```bash
docker compose stop
docker compose run --rm -u root -v "$PWD:/from:ro" showkeeper sh -c '
  rm -f /data/showkeeper.db-wal /data/showkeeper.db-shm
  cp /from/backup.db /data/showkeeper.db
  if [ -d /from/media ]; then cp -r /from/media /data/; fi
  chown -R node:node /data'
docker compose up -d
```

## Update

Download a backup first. Then:

```bash
git pull
docker compose up -d --build     # Docker
npm ci && npm run build          # Node.js, then restart the server
```

## The landing page

`vercel.json` tells Vercel to build `landing/` and nothing else, so pushes to the production branch update the site. To host it elsewhere, run `npm run build:landing` and upload `dist-landing/`.

## Develop

```bash
npm ci
npm run dev            # app on http://localhost:5173, API on 8080
npm run dev:landing    # landing page
npm test               # API tests, each against a temporary database
npm run typecheck
npm run lint
```

```
server/    Express API, SQLite database, sales rules
shared/    Types, seat layouts and time zones used by both sides
src/       React app: customer site, admin and displays
landing/   3D landing page
tests/     API tests
```

See [CONTRIBUTING.md](CONTRIBUTING.md) to help. Released under the [MIT licence](LICENSE).
