# Firestore backups

A GitHub Actions workflow (`.github/workflows/backup.yml`) saves a copy of the public Firestore records to the public `cjrace/almostyellow-backups` repo every day at 03:17 UTC. It can also be run by hand from the Actions tab.

## What is backed up

| Collection         | Contents                                                      |
| ------------------ | ------------------------------------------------------------- |
| `whiskies`         | Whisky journal entries, including notes and both timestamps   |
| `films`            | The film list                                                 |
| `cocktails`        | Cocktail recipes                                              |
| `uno`              | The Uno scoreboard, including the totals from before tracking |
| `unoGames`         | Every live and historic Uno game                              |
| `visitedCountries` | The countries on the world map, and who has been              |

Each snapshot is one JSON file holding every document by ID. Timestamps are saved as `{ "__timestamp": "<Firestore's own string>" }`, so nothing is lost to rounding.

Not backed up:

- Uno scoring events (`unoGames/*/events`) and leases (`unoLeases`). They hold account IDs and only matter for games in progress. The tracker works out lifetime totals from the scoreboard's starting totals and the games, so those two are enough to rebuild its history.
- Shopping lists, game rooms and `authorisedUsers`. They are private, and the backup can only read what anyone can read.

To back up another collection, such as recipes, make it readable by anyone in `firestore.rules` and add it to `COLLECTIONS` in `scripts/backup/snapshot.mts`.

## How long backups are kept

The workflow runs every day, but only saves a daily file, `daily/YYYY-MM-DD.json`, when the data has changed since the newest one. The backups repo keeps the last 30 of these, so in quiet periods they reach back more than 30 days. To restore a particular day, use the newest daily file dated on or before it.

It also keeps `monthly/YYYY-MM.json` for the last 12 months and `yearly/YYYY.json` for every year, which are never pruned. Each monthly and yearly file is that month's or year's latest snapshot, so it stops changing once the month or year has ended. A month always gets its own file, even if nothing changed.

A run that changes nothing pushes nothing; otherwise it adds one commit. The Actions tab shows every run, including those with nothing to save. Pruning only removes files from the latest version: every snapshot ever saved stays in the repo's history.

The repo is public. Everything in it can already be read on the site, but a record deleted from the site stays in the backups' history for good. Removing it would mean turning off the ruleset and rewriting history, and by then anyone could have copied it.

## Security

- The workflow reads through Firestore's REST API without signing in, so the Security Rules limit it to what an anonymous browser can read. It holds no Firebase credential, and a leak would expose nothing that isn't already public.
- The script uses only Node's built-in `fetch`, so the workflow installs no packages.
- The only secret is `BACKUP_DEPLOY_KEY`, a deploy key that can push to the backups repo and nothing else. The workflow's own token can only read `almostyellow`, and it only runs on its schedule or by hand, never for pull requests.
- A ruleset on the backups repo's `main` blocks force pushes and deleting the branch, with nobody allowed to bypass it. Even with the deploy key, someone could only add commits, such as one deleting files, never remove the ones already there. Recover from that by taking the files from an earlier commit.
- If the workflow fails (Firestore refuses a read, or the whisky journal, Uno scoreboard or Uno history comes back empty), nothing is pushed and GitHub emails the repo owner.

## One-off set-up

1. Create the public repo `cjrace/almostyellow-backups` with a README, so it is not empty. To make an existing private one public, use Settings → General → Danger Zone → Change visibility.
2. In the backups repo, go to Settings → Rules → Rulesets → New ruleset → New branch ruleset.
   - Name it `Keep history` and set **Enforcement status** to Active.
   - Leave the **Bypass list** empty.
   - Under **Target branches**, add **Include default branch**.
   - Tick **Restrict deletions** and **Block force pushes**, and nothing else.
   - Save it with **Create**.
3. Make a key pair with `ssh-keygen -t ed25519 -N "" -f almostyellow-backups`.
   - Add `almostyellow-backups.pub` to the backups repo as a deploy key, with **Allow write access** ticked.
   - Add the private key, `almostyellow-backups`, to this repo as the Actions secret `BACKUP_DEPLOY_KEY`, then delete both files.
4. Add the Firebase project ID to this repo as `FIREBASE_PROJECT_ID`, either as an Actions variable or a secret. It isn't secret, as the site sends it to browsers, but the workflow reads either; a variable shows its value in the run log, which makes a typo easier to spot.
5. Deploy the Security Rules with `firebase deploy --only firestore:rules`, so the Uno scoreboard and games can be read.
6. Once the workflow is on `main`, run it by hand from the Actions tab and check the backups repo.

If Firestore refuses requests without an API key, add the site's public `FIREBASE_API_KEY` as an Actions variable or secret of the same name. It is already sent to every browser that opens the buzzer, online Uno or the admin login page.

## Restoring

Check a backup by loading it into the local emulator. `scripts/restore-backup.mts` refuses to run against anything but a `demo-` project on the emulators.

```bash
pnpm emulators   # in another terminal
GCLOUD_PROJECT=demo-almostyellow FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 \
  FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 \
  node scripts/restore-backup.mts path/to/2026-12-20.json
```

For a snapshot that has been pruned, find the commit that last had it (`git log --all -- daily/2026-10-01.json` in a full clone of the backups repo, or the file's history on GitHub), then `git show <commit>:daily/2026-10-01.json > 2026-10-01.json`.

To recover records to the live site, restore into the emulator first and check them, then copy across only the records you need: re-enter them through the admin pages, or write them with the Admin SDK by hand. There is deliberately no script that writes a backup to production.

`tests/firebase/backup.test.ts` checks that a backup saves every public record with its ID and timestamps, leaves out events and leases, and restores exactly, and `tests/unit/backup_retention.test.ts` checks the file names and pruning.
