# [0.10.0](https://github.com/stritti/vitepress-plugin-openspec/compare/v0.9.0...v0.10.0) (2026-12-02)


### Bug Fixes

* address review on v2 doc sections (index collision, generated docs, recursive detect) ([8c87a58](https://github.com/stritti/vitepress-plugin-openspec/commit/8c87a58863babdc1cbed4d135d3f733a7313d9e7))
* address second review round on v2 doc sections ([9a7ae02](https://github.com/stritti/vitepress-plugin-openspec/commit/9a7ae02c4a1acd484a3da1bb39c87f4c4179313b))
* address third review round on v2 doc sections ([ab9267b](https://github.com/stritti/vitepress-plugin-openspec/commit/ab9267bbcb58e431b623bb0104e2331020aef632))


### Features

* render OpenSpec v2 top-level sections (explorations, initiatives, work) ([a519f56](https://github.com/stritti/vitepress-plugin-openspec/commit/a519f56d99d6623315f45c2bfc8130318f76f143))

# [0.9.0](https://github.com/stritti/vitepress-plugin-openspec/compare/v0.8.8...v0.9.0) (2026-12-02)


### Bug Fixes

* exclude manifest-marked output from artifact-based source detection ([c9224b5](https://github.com/stritti/vitepress-plugin-openspec/commit/c9224b583f6e7eacc1ce9d25f1797421bac27906))
* propagate spec discovery errors and follow symlinked spec.md ([62896c1](https://github.com/stritti/vitepress-plugin-openspec/commit/62896c1095fb73bdf22caaa4950af4081ea8c85a))
* **release:** use Node 26 in publish workflow for semantic-release v26 ([f2c65bb](https://github.com/stritti/vitepress-plugin-openspec/commit/f2c65bb03d45d370644255ca147fff33a376c7a7))


### Features

* discover nested capability paths under openspec/specs recursively ([39207fb](https://github.com/stritti/vitepress-plugin-openspec/commit/39207fb57bfa0b03323c1a82384bf31e3d509cfa))
* recognize changes without .openspec.yaml via artifact markers ([11d2dd9](https://github.com/stritti/vitepress-plugin-openspec/commit/11d2dd9bb5f3537d5f477fe76522f1a443f9f77f))
* use goal from .openspec.yaml as change title fallback (OpenSpec v2) ([8e1cce5](https://github.com/stritti/vitepress-plugin-openspec/commit/8e1cce5382f376dcb299d71539af823f441ec11e))

## [0.8.8](https://github.com/stritti/vitepress-plugin-openspec/compare/v0.8.7...v0.8.8) (2026-11-04)


### Bug Fixes

* replace version in menu with generic text 'Releases' ([c027a30](https://github.com/stritti/vitepress-plugin-openspec/commit/c027a308791c91806291043457700e482f2c2005))

## [0.8.7](https://github.com/stritti/vitepress-plugin-openspec/compare/v0.8.6...v0.8.7) (2026-11-04)


### Bug Fixes

* replace dead link /api with anchor #api-reference ([f404a63](https://github.com/stritti/vitepress-plugin-openspec/commit/f404a6348237ae596233930bfa8de7d25263ee6f)), closes [#api-reference](https://github.com/stritti/vitepress-plugin-openspec/issues/api-reference) [#api-reference](https://github.com/stritti/vitepress-plugin-openspec/issues/api-reference)

## [0.8.6](https://github.com/stritti/vitepress-plugin-openspec/compare/v0.8.5...v0.8.6) (2026-11-04)


### Bug Fixes

* configure Git identity before all Git operations ([150788c](https://github.com/stritti/vitepress-plugin-openspec/commit/150788c39f504e651dfe01df58031b4ca3df1cfb))
* handle race conditions in publish workflow ([eacbd08](https://github.com/stritti/vitepress-plugin-openspec/commit/eacbd0814a618da2be637f8c10f3ed32bb22a997))
* improve tag reconciliation in sync-version workflow ([9237075](https://github.com/stritti/vitepress-plugin-openspec/commit/9237075aac3200d33b7736040bd137627ff26c2b))
* make PR and tag-only recovery paths mutually exclusive ([03f5d6e](https://github.com/stritti/vitepress-plugin-openspec/commit/03f5d6e36e163164ca368a617d8cfe3e78eae496))
* make sync-version workflow safer with required target-commit ([945221f](https://github.com/stritti/vitepress-plugin-openspec/commit/945221fd91881e2b1ca4a1a353d8bfa726a06a0b))
* reconcile Git tags when syncing manually published versions ([a2209da](https://github.com/stritti/vitepress-plugin-openspec/commit/a2209daf21d27d24c83b1af5bd979633e46a20a1))

## [0.8.5](https://github.com/stritti/vitepress-plugin-openspec/compare/v0.8.4...v0.8.5) (2026-11-03)


### Bug Fixes

* correct documentation links to point to existing guide sections ([bc6d555](https://github.com/stritti/vitepress-plugin-openspec/commit/bc6d555f7fa52f9e335625adaccab32f3b174977)), closes [guide#api-reference](https://github.com/guide/issues/api-reference) [guide#troubleshooting](https://github.com/guide/issues/troubleshooting)
* use absolute URLs for documentation links in README ([913ee7b](https://github.com/stritti/vitepress-plugin-openspec/commit/913ee7bd1f3ca36449d965e5adb11434e688a6dc))
