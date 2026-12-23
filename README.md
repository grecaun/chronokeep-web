# Chronokeep Web

The public results website for races timed with Chronokeep. It lists events and shows their results, awards and
each runner's own page, updating live during a race. Results come from a
[Chronokeep Results API](https://github.com/grecaun/chronokeep-results) server, which Chronokeep uploads to as
runners finish.

## What it does

- **Events:** every event with results, with search, paging, and today's and upcoming races picked out.
- **Results:** overall, gender, age group and division results for distance based races, time based events and
  backyard ultras, a tab for each distance, search by name or bib, and a dropdown for past years. Tables show 25
  rows at a time, or all of them.
- **Live updates:** while a race is running, the Results and runner pages update by themselves, with a Live
  badge, new results tinted, and a list of the latest finishers. A page whose updates stop reconnects.
- **Runner pages:** each runner's time and places for every segment and, for distance races, a finisher
  certificate they can save as an image. When the distance has a course, a map shows it with each segment and
  their times, its elevation, and an estimate of where they are while they're running.
- **Awards:** award winners for each distance.
- **Status:** a grid of bibs for each distance showing who hasn't been seen, who is on the course, who has
  finished and who dropped.
- **Check-in:** a list of participants to check in at packet pickup.
- **QR codes:** most pages have a `/qr` page with a QR code linking to them, for printing and posting at the race.
- **Multi-race pages:** series standings across several races (from the files in `series-json/`), doubles that
  combine two races, team results, and pages for particular race series.
- **Accounts:** results and remote accounts can log in to manage their API keys and linked accounts.
- **Email:** unsubscribe and subscribe pages, which add an address to the do-not-email list or take it off
  again.

## Pages

| Page | Path |
|---|---|
| Events | `/` |
| Results | `/results/:slug/:year?` |
| Runner | `/results/:slug/:year/:bib` |
| Awards | `/awards/:slug/:year?` |
| Status | `/results/:slug/:year?/status` |
| Check-in | `/checkin/:slug/:year?` |
| Series, doubles and teams | `/series/...`, `/double/...`, `/team-results/...` |
| Certificate | `/certificate/:slug/:year/:bib` |
| Accounts | `/account`, `/remote` |

Add `/qr` to the end of most of these for the page's QR code.

## Settings

Settings are read at build time from environment variables (or a `.env` file):

| Variable | What it's for |
|---|---|
| `VITE_CHRONOKEEP_API_URL` | The Chronokeep Results API server |
| `VITE_CHRONOKEEP_ACCESS_TOKEN` | A read-only API key for that server |
| `VITE_CHRONOKEEP_REMOTE_URL` | The Chronokeep Remote server |
| `VITE_CHRONOKEEP_ACCOUNTS_URL` | The Chronokeep Accounts API, where everyone logs in. Its logins work on both results and remote. |
| `VITE_MAP_STYLE_URL` | The [MapLibre](https://maplibre.org/) style for course maps. It's [OpenFreeMap](https://openfreemap.org/)'s when this isn't set. |
| `VITE_TEXT_ALERTS` | `on` to show the text alert sign-up on results pages. It's off for now, since the server has it turned off. |

The access token is built into the site, so it should be a read-only key.

## Building

Chronokeep Web is a React and TypeScript site built with [Vite](https://vite.dev/). It needs Node 26.

```sh
npm install
npm run dev       # local development server
npm run build     # production build in dist/
npm run lint
npm test
```

The tests use Vitest and Testing Library, with the API and live updates faked.

## License

MIT. See [LICENSE](LICENSE).
