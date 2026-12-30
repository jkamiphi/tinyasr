# Releasing @jkamiphi/tinyasr

Use Node.js 24 and npm from the repository root. The Astro demo is private and has its own lockfile.

## Prepare a release

1. Start from a clean checkout of `main`. Choose a new semantic version. npm does not allow a published version to be reused.
2. Run `npm version patch --no-git-tag-version` for a patch release. Substitute `minor` or `major` when appropriate. Refresh the demo lockfile with `npm --prefix example install --package-lock-only`.
3. If you changed the models or runtime, review the licenses and `NOTICE`. Check that the package file list and the packaging test cover the same assets.
4. Install dependencies and inspect the proposed release.

```sh
npm ci
npm --prefix example ci
npm publish --dry-run
npm pack
```

The `prepublishOnly` script runs `npm run check`. A dry run checks the package contents without uploading the package or verifying write access.

In a clean application, install the tarball with `pnpm add /path/to/jkamiphi-tinyasr-VERSION.tgz`. Replace `VERSION` with the release number. Verify the asset copy, SDK import, and [browser demo](example/README.md). Commit the reviewed changes and push the release commit.

## Publish

Sign in with an account authorized to publish under `@jkamiphi`. Confirm the account and complete the two-factor authentication prompt in your browser. Keep credentials out of the repository.

```sh
npm login --registry=https://registry.npmjs.org/
npm whoami --registry=https://registry.npmjs.org/
npm publish --access public
```

## Verify

Wait for the registry to process the release. Run `npm view @jkamiphi/tinyasr version dist.integrity dist-tags` and confirm that `latest` matches the intended version. Install the public package in a clean app, check the assets, and tag the published commit with `v` followed by the version.

See [npm's guide to public scoped packages](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/) for account and publishing requirements.
