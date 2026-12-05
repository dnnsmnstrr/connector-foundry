# Contributing

Thanks for wanting to help. Connector Foundry is a one-person project run in spare time, so
answers can take a few days.

## Reporting a problem, asking for a part

[Open an issue](https://github.com/dnnsmnstrr/connector-foundry/issues/new/choose) and pick the
form that fits. For a part that renders or fits wrong, the parameters you set (or a bench link)
are what makes it reproducible. For a part that is missing, a link to where the system is defined
and its licence are what decides whether and how it can be built.

A question about how to do something, print settings that worked for you, or a mount you built
belong in [Discussions](https://github.com/dnnsmnstrr/connector-foundry/discussions). The
[guides](https://connectorfoundry.org/docs/) are the documentation; there is no wiki.

A security problem goes through [SECURITY.md](SECURITY.md), not an issue.

## Sending a change

1. Read [AGENTS.md](AGENTS.md). It is the map of the repository: what the pieces are, which
   command proves which kind of change, and the rules that are easy to break. Its "Setup" section
   gets you a working checkout; mind the submodules.
2. For anything larger than a fix, open an issue first and say what you plan. It saves you from
   building something that cannot be merged.
3. Keep to one logical change per pull request, with a commit subject of the form
   `area: what changed` and a body that says why.
4. Run `make check` before you push. The pull request template lists what else to run for a
   change to a part, to the web app or to the desktop shell.
5. A change a user can see gets a line under **Unreleased** in [CHANGELOG.md](CHANGELOG.md).

## Licences: what you may bring in

- **Your own work** is contributed under the repository's [MIT licence](LICENSE). By opening a
  pull request you confirm that you wrote it or have the right to contribute it under those terms.
- **Somebody else's library or model** needs a licence that allows it to be redistributed. Say
  which one in the pull request. Code goes under `vendor/` as a git submodule, untouched; the
  part's `catalogue.yaml` entry names the licence and the source, and the README's "Licensing"
  table and [docs/LICENCES.md](docs/LICENCES.md) get a row.
- **GPL or unlicensed sources** are not vendored or copied. Such a design can be measured and
  modelled from scratch, and the catalogue entry says that this is what was done.
- **A design with no licence at all** is "all rights reserved". Ask its designer before you
  rebuild it here.

## Conduct

Be kind and assume good faith. Criticise the model, the code or the fit, not the person. The
maintainer may edit or remove comments that are abusive or off topic, and block people who keep
at it.
