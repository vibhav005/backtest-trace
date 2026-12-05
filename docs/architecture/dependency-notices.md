# Dependency Licence and Notice Review

**Status** Release-candidate review

**Last reviewed** 2026-12-04

`pnpm check:licenses` inspects installed package manifests and permits only the
reviewed MIT, Apache-2.0, BSD-3-Clause, ISC, MIT OR Apache-2.0, and MPL-2.0
expressions. A manifest is not a complete notice audit, so this page records the
additional bundled review.

- The shipped browser runtime directly uses React and React DOM under MIT. Their
  scheduler runtime is also MIT.
- Vite is build and development tooling under MIT. Its installed `LICENSE.md`
  additionally declares bundled BSD-2-Clause, CC0-1.0, ISC, and MIT material.
- TypeScript is Apache-2.0. Vitest and the Vite React plugin are MIT. Biome is
  MIT OR Apache-2.0.
- The installed transitive manifest scan also includes MPL-2.0 Lightning CSS,
  BSD-3-Clause source-map utilities, and ISC Picocolors. No copyleft runtime
  dependency requiring source redistribution was identified.
- GitHub Actions are pinned to exact commits. They execute CI and are not bundled
  into the application.

All identified licences are compatible with the repository's MIT project
licence, approved by the owner on 2026-12-05. See the root [licence](../../LICENSE).

[Dependency register](dependency-register.md) · [Release test matrix](../qa/release-test-matrix.md)
