# Firestore backups

A GitHub Actions workflow (`.github/workflows/backup.yml`) saves a copy of the public Firestore records to the private `cjrace/almostyellow-backups` repo every day at 03:17 UTC. It can also be run by hand from the Actions tab.

## What is backed up

| Collection  | Contents                                                      |
| ----------- | ------------------------------------------------------------- |
| `whiskies`  | Whisky journal entries, including notes and both timestamps   |
| `films`     | The film list                                                 |
| `cocktails` | Cocktail recipes                                              |
| `uno`       | The Uno scoreboard, including the totals from before tracking |
| `unoGames`  | Every live and historic Uno game                              |

Each snapshot is one JSON file holding every document by ID. Timestamps are saved as `{ "__timestamp": "<Firestore's own string>" }`, so nothing is lost to rounding.

Not backed up:

- Uno scoring events (`unoGames/*/events`) and leases (`unoLeases`). They hold account IDs and only matter for games in progress. The tracker works out lifetime totals from the scoreboard's starting totals and the games, so those two are enough to rebuild its history.
- Shopping lists, game rooms and `authorisedUsers`. They are private, and the backup can only read what anyone can read.

To back up another collection, such as recipes, make it readable by anyone in `firestore.rules` and add it to `COLLECTIONS` in `scripts/backup/snapshot.mts`.

## How long backups are kept

The backups repo holds `daily/YYYY-MM-DD.json` for the last 30 days and `monthly/YYYY-MM.json` for the last 12 months, and `yearly/YYYY.json` for every year, which are never pruned. Each monthly and yearly file is that month's or year's latest snapshot, so it stops changing once the month or year has ended. Every run replaces the repo's history with a single commit, so a deleted record is gone from the backups once it has aged out of both. A run that changes nothing pushes nothing.

## Security

- The workflow reads through Firestore's REST API without signing in, so the Security Rules limit it to what an anonymous browser can read. It holds no Firebase credential, and a leak would expose nothing that isn't already public.
- The script uses only Node's built-in `fetch`, so the workflow installs no packages.
- The only secret is `BACKUP_DEPLOY_KEY`, a deploy key that can push to the backups repo and nothing else. The workflow's own token can only read `almostyellow`, and it only runs on its schedule or by hand, never for pull requests.
- If the workflow fails (Firestore refuses a read, or the whisky journal, Uno scoreboard or Uno history comes back empty), nothing is pushed and GitHub emails the repo owner.

## One-off set-up

1. Create the private repo `cjrace/almostyellow-backups` with a README, so it is not empty.
2. Make a key pair with `ssh-keygen -t ed25519 -N "" -f almostyellow-backups`.
   - Add `almostyellow-backups.pub` to the backups repo as a deploy key, with **Allow write access** ticked.
   - Add the private key, `almostyellow-backups`, to this repo as the Actions secret `BACKUP_DEPLOY_KEY`, then delete both files.
3. Add the Firebase project ID to this repo as the Actions variable `FIREBASE_PROJECT_ID`. It isn't secret.
4. Deploy the Security Rules with `firebase deploy --only firestore:rules`, so the Uno scoreboard and games can be read.
5. Run the workflow by hand and check the backups repo.

If Firestore refuses requests without an API key, add the site's public `FIREBASE_API_KEY` as an Actions variable of the same name. It is already sent to every browser that opens a signed-in page.

## Restoring

Check a backup by loading it into the local emulator. `scripts/restore-backup.mts` refuses to run against anything but a `demo-` project on the emulators.

```bash
pnpm emulators   # in another terminal
GCLOUD_PROJECT=demo-almostyellow FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
  FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
  node scripts/restore-backup.mts path/to/2026-12-20.json
```

To recover records to the live site, restore into the emulator first and check them, then copy across only the records you need: re-enter them through the admin pages, or write them with the Admin SDK by hand. There is deliberately no script that writes a backup to production.

`tests/firebase/backup.test.ts` checks that a backup saves every public record with its ID and timestamps, leaves out events and leases, and restores exactly, and `tests/unit/backup_retention.test.ts` checks the file names and pruning.
