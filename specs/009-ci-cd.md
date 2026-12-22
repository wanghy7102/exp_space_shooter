# Ci Cd

Foundation default

Require PR checks. Verify relative paths under a prefix and root index.html inside the release ZIP. Smoke-test the extracted game before uploading. Obtain approval before tagging or publishing.

## Proposed acceptance

- Run the extracted build over local HTTP at the root and under a prefix. Check that scripts, textures and music resolve.
- Verify movement, firing and save recovery after reload. Record the build and results in the release notes.
- Keep packaging separate from external publication.
