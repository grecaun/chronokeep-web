# Instructions for AI agents

These are the rules for changing this repository with an AI agent. If the person you're working for tells you
something different, do what they say.

This is the public results website for races timed with Chronokeep. It's a React and TypeScript site built with Vite,
and
gets its results from the Chronokeep Results API. Most people open it on a phone, often on a slow connection at a race.

## Before you change anything

- Only change what was asked for. If you find something else that's wrong, say so instead of fixing it.
- Treat a reported bug as one example. Fix the one you were asked about, then look for the same mistake elsewhere and
  say where it is.
- A question isn't a request for a change. Answer it, and leave the code alone.
- Ask before choosing how something should work for the user when the request doesn't say. Decide small details
  yourself, and mention them at the end.
- Look for an existing helper, page or test that does something close, and follow it.

## When you're asked to find bugs

However it's worded, being asked to look for bugs means: go through the codebase again looking for bugs, find them but go
over them with the person who asked and propose fixes, and write tests as necessary to verify bugs.

- Don't fix anything until they say which ones to fix.
- Write those tests in a copy of the project, so this one isn't changed.
- For each bug, say what happens, when, and how you'd fix it. Say which ones a test showed and which are only from reading
  the code.

## Needs a plan and permission first

This site has no endpoints or database of its own, but it depends on the ones in the results, remote and accounts APIs.
Don't make a change here that needs an endpoint, table or query in one of them added, changed or removed without a plan
and direct permission.

Write a plan that says what would change, why, and what it affects, including older versions and data people already
have. Then wait for a clear yes to that plan. Being asked for a feature or a fix that would need one of these isn't
permission. If you're partway through something and find it needs one, stop and ask.

## Never do these unless you're asked to

- Commit, push, tag, or make a branch or pull request. Being asked once covers that one time only. Leave finished work
  uncommitted, and don't offer to commit it.
- Release or deploy anything, or change the workflows that do.
- Add, remove or update a package.
- Change or delete real data, or use a live server or database for testing. Work on a copy.
- Stop programs you didn't start.
- Reformat code you aren't changing.

Never put passwords, keys, tokens, or real people's names and details in code, tests, commits or logs. Never weaken
or delete a test just to make it pass.

## Finding your way around

| Folder | What's in it |
|---|---|
| `src/Pages` | A file for each page |
| `src/Parts` | Tables, headers and other pieces that pages share |
| `src/helpers` | Code that doesn't draw anything, such as formatting times and sorting age groups |
| `src/loaders` | Getting data from the APIs |
| `src/Interfaces` | What the APIs send |
| `src/Auth` | Logging in |
| `series-json` | The races in each series |

## Organizing files

- Put a file with others like it, following the folders above and the names already used there. Don't start a new folder
  when an existing one fits.
- Keep files small enough to understand. When one is getting long, look for functions that belong together and move them
  to a helper file named for what they do. Don't split a file only because of its length, or make a new file for one
  small function that fits in an existing one.
- Moving code and changing what it does are separate jobs. Don't mix them, and only move existing code when it's part of
  what you were asked to do.
- If you think something would be better organized another way, or isn't consistent, suggest it instead of moving it.
- Components start with a capital, and helpers don't.
- Use `.tsx` only for files that draw something, and `.ts` for the rest. Work out what to show in a `.ts` helper when it
  can be tested without drawing a page.

## Building and testing

```sh
npm install
npm run dev
npx tsc --noEmit
npm run lint
npm test
```

- Types, lint and tests all have to pass, and lint allows no warnings.
- When you run only some tests, check that the number that ran makes sense. A mistyped name can run none.
- Every fix gets a test that fails without the fix, and new features get tests too. The API and live updates are faked
  in tests, so they must not use a real server.
- When you change how something looks, check it in a browser at phone and desktop widths.

## Rules for this project

- **Branches:** only commit on `main`. Never commit or push to `deploy` or `test` without direct permission for that
  branch, since pushing those to GitHub puts the site live. Being asked to push means `main`, so name the branch when
  pushing, and don't use `--all` or `--mirror`.
- **Everything here is public:** anything in the code or in a `VITE_` setting can be read by anyone who opens the site.
  Never put in a key that can write or delete.
- **Results tables:** there's a table each for distance, time and backyard events, series, and doubles. A change to one
  often belongs in the others.
- **Don't change results while drawing them.** Pages draw again on every live update, so work out what to show in a
  separate variable.
- Don't edit generated files by hand. Change what they're made from. That's `package-lock.json`, `dist` and Bootstrap's
  files.
- **Older data:** the API may send results from older versions of Chronokeep, so handle anything that's missing.
- **Anonymous runners:** show their bib instead of their name on every public page, like the results tables do.
- **Accounts:** ask before changing how logging in or tokens work.

## Code style

- Write code that's easy to read and easy to test. Shorter is better, but not when it takes a trick that's hard to
  follow.
- Give a piece of code that does one job its own function when it could be used again, tested by itself, or would be
  easier to update there. Look for an existing one first.
- Keep names short, but clear enough that someone checking the code doesn't have to guess what they are. `distance` and
  `shownResults` are good. `d2` and `resultsFilteredBySearchAndDistance` aren't.
- Putting the constant first in comparisons is preferred, but not required: `if (0 === count)`. Don't change existing
  comparisons just for this.
- When a function builds up an answer, set one `output` variable to a default, fill it in, and return it at the end.
  Returning early from a check at the top is fine.
- Keep nesting shallow. Check for problems first and return early, or move a deep block into its own function.
- Keep comments simple. Say what a function is for and explain hard parts, but don't describe every line.
- Comments describe the code as it is now, not what it used to do or why it was changed.
- Don't silently ignore errors. Show them or log them. If ignoring one is on purpose, say why in a short comment.
- Files use Unix line endings (LF), which `.gitattributes` sets. If a file has the wrong ones, change the whole file.
- Pages and parts are function components, with `export default Name;` at the bottom.
- Return early for errors and loading.
- Compare true and false values explicitly: `state.error === true`.
- Use Bootstrap's classes before adding to `style.css`.
- Tests can be written in whatever style is clearest.

## Committing

- When you're asked to commit, commit on `main`. See Branches above. Check that it's up to date with the server first,
  and only include the work you were asked to commit.

## When you're done

- If a change makes something in this file wrong, fix it here too. Don't add details that go stale, such as versions and
  counts.
- Say what changed, what you tested, and what you didn't or couldn't test. If a test fails, say so.
- Say when a change needs something else to happen before people have it, such as a deploy or a change to another
  Chronokeep project.
