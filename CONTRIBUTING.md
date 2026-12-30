# Reporting a problem and contributing

## Report a problem

- Something here is wrong or does not work: a skill, a folder under `dist/`, the `rollie` command, a line in a README.
  Open an issue at [github.com/heyrollie/rollie/issues](https://github.com/heyrollie/rollie/issues). Say which app or
  runtime you used, the version in [`VERSION`](VERSION), what you ran or asked, and what came back.
- Something about your Rollie account, a portfolio or a trade: write to support@heyrollie.com or see
  [heyrollie.com/support](https://heyrollie.com/support). Leave account details out of a public issue.
- A security problem: follow [SECURITY.md](SECURITY.md). Leave it out of public issues until it is fixed.

Leave every key, token, wallet key and sign-in link out of an issue. The `rollie` command hides them in what it
prints; check a pasted log all the same.

## Change something

This repo is a published copy. Rollie's team writes these files elsewhere and copies each version here, so a pull
request cannot be merged as it is. One is still welcome as a way to show a fix: we make the change in the source and
it arrives here with the next version, listed in [CHANGELOG.md](CHANGELOG.md).

Two things to know before you edit:

- The files under `dist/`, the two files for Gemini CLI at the root, `cli/tool-manifest.json`, `cli/REFERENCE.md` and
  the marked blocks in the READMEs are generated. The text of a skill is in `skills/<name>/SKILL.md`, and the folders
  under `dist/` copy it.
- The `rollie` command builds and tests from `cli/` alone: `npm install`, `npm test`, `npm run build`.

The files here are under the [MIT License](LICENSE). Rollie itself, the service these files talk to, is not in this
repo.
