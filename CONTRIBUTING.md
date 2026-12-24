# Contributing to AnyStudio

Thank you for helping. Bug reports, ideas and pull requests are all welcome.

## Before you start

For anything larger than a small fix, please open an issue first, so we can agree on the direction before you spend time on it.

## Set up

Clone your fork into `ComfyUI/custom_nodes/comfyui-anystudio` and restart ComfyUI. `web/` holds only the launcher, the app is in `app/`, built from `ui/` (see [ui/README.md](ui/README.md)), and the workflows are built in `graphs.py`. See [How it works](README.md#how-it-works).

## Tests

The tests need no models and no graphics card, but Google Chrome or Microsoft Edge must be installed. Use a separate Python environment, not ComfyUI's own:

```
pip install -r tests/requirements.txt
python -m pytest tests --cov --cov-config=tests/coverage.ini
```

Add or update tests with your change. GitHub runs them on every pull request, and needs at least 95% Python coverage.

## Commit messages

Releases are made from commit messages, so please use [Conventional Commits](https://www.conventionalcommits.org):

| Message | Result |
|---|---|
| `fix: ...` | patch release (0.1.0 to 0.1.1) |
| `feat: ...` | minor release (0.1.0 to 0.2.0) |
| `docs:`, `test:`, `ci:`, `chore:` | no release |

A release is only made when the app's code changed since the last one (the Python files outside `tests/`, `app/`, `web/` or `example_workflows/`).

Do not edit `CHANGELOG.md` or the version in `pyproject.toml`. The release does that.

## Pull requests

- The owner reviews every pull request, and only the owner can merge it.
- Pull requests are merged by **rebase only**, so each of your commits lands on `main` as it is. Keep them clean and each with a good message.
- To update your branch, rebase it on `main` instead of merging `main` into it.

By contributing, you agree that your work is released under the [MIT licence](LICENSE).
