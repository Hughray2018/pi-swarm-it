## Summary

<!-- Briefly describe what this PR changes and why. -->

## Changes

- 

## Verification

- [ ] `node --check gui/server.mjs scripts/sanitize.mjs scripts/validate-content.mjs src/loader.mjs`
- [ ] `node scripts/validate-content.mjs`
- [ ] Manually smoke-tested `gui/server.mjs` on a non-default port (e.g. `PORT=4179`)

## Checklist

- [ ] No personal paths, API keys, or local session/log files included
- [ ] `.gitignore` still excludes `.pi/sessions/`, `node_modules/`, `.env*`, and local runtime artifacts
- [ ] Docs (`README.md` / `CHANGELOG.md`) updated if behavior changed

## Related Issues

<!-- Closes #... -->
