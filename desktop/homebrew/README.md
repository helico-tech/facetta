# Homebrew tap for Facetta

Users install with:

    brew install --cask GITHUB_USER/facetta/facetta

Set-up (once):

1. Create a public GitHub repo named `homebrew-facetta`.
2. Copy `facetta.rb.template` to `Casks/facetta.rb` in it.
3. Replace `GITHUB_USER`, `VERSION` and `SHA256` (`shasum -a 256 Facetta-<version>-arm64.zip`; the release workflow builds, signs and uploads that file and prints the sha256 in its job summary).

Per release: zip the app with `ditto -c -k --keepParent dist/Facetta.app Facetta-<version>-arm64.zip`
(plain `zip` breaks signatures), upload it to the GitHub release `v<version>`, then update `version` and `sha256`
in the tap and run `brew audit --cask --online facetta` and `brew install --cask ./Casks/facetta.rb`.

An unsigned or un-notarized app is blocked by Gatekeeper on other Macs; do not publish the cask before `scripts/desktop.ts` has signed and notarized it.
