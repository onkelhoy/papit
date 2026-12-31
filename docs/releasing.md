# Releasing

A package is released when its version is one npm doesn't have. Nothing else marks it.

## 1. Bump the version

In the package that changed, on your branch:

```bash
cd packages/<path to the package>
npm version patch
```

[@papit/version](../packages/runtime/cli/version/README.md) runs with it. Every package that depends on this one gets the new version as its dependency and a patch of its own, and so on up the graph. A package is bumped at most once between two releases.

Never edit a `version` by hand, its dependents would stay behind.

| From the root | Does |
| --- | --- |
| `npm run version:sync` | Notes the version npm has for every package, as `remoteVersion` |
| `npm run version:reset` | Sets every package back to the version on npm, undoing bumps that weren't released |

## 2. Merge

The pull request builds and tests the packages that are new and changed in it. A package without a bump isn't tested there. The steps are in [CONTRIBUTING](../CONTRIBUTING.md).

## 3. Publish

Create a GitHub release from `main`. The `publish` workflow builds and publishes every new package in dependency order.

| Result | Means |
| --- | --- |
| passed | It's on npm |
| skipped | npm already has it, or a package it needs failed |
| failed | It didn't build, or npm refused it |

One failure doesn't stop the others, but the run ends red. Fix it and run the workflow again: what's already out is skipped. Started by hand, the workflow also has a dry run. Packages marked `private` are never published.

## A new package

Publishing uses npm's trusted publishing, so no token is stored anywhere. npm has to know the workflow for each package, on `https://www.npmjs.com/package/<name>/access`:

| Setting | Value |
| --- | --- |
| Repository | yours |
| Workflow | `publish.yml` |
| Environment | `npm` |

Without it npm answers 404, and the run links to that page.
