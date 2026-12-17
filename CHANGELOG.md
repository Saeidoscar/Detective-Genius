# Changelog

All notable changes to Detective Genius are documented here. This changelog follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) and the project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html) for app releases.

## [Unreleased]

### Changed
- Refreshed the English and Persian READMEs to match the shipped Android/local-play scope and distinguish implemented features from roadmap concepts.
- Updated release documentation and APK checksums to match the files currently tracked in `release/`.
- Documented the latest merged noir UI, sealed-envelope, and evidence-dossier update (PR #36).
- Reconciled implementation and release-scope reports with the shipped Android/local-play scope.

### Documentation
- Clarified that Campaign, global online multiplayer, and the Clue Coin store are prototypes/planned scope, not live backend services.
- Added build/test/preview guidance and called out the exposed release signing identity.

## [1.0.1] - 2026-11-23

### Fixed & Enhanced
- Incremented `versionCode` to `2` and `versionName` to `1.0.1` to enable clean Android package updates over previous builds without an “App not installed” conflict.
- Bundled sound effects in `assets/www/audio/` and character stickers in `assets/www/stickers/`.
- Enhanced `MainActivity` with defensive exception handling and dark window background initialization.

## [1.0.0] - 2026-11-23

### Added
- Documentation for game design, architecture, development, implementation status, testing, and release history.
- Multi-module Gradle configuration for `app`, `core`, `game-engine`, `networking`, and `design-system`.
- Pure Kotlin domain models, protocol DTOs, constrained assignment solver, rule validation, and authoritative game state engine.
- Local multiplayer networking with session tokens, state synchronization, private chat routing, discovery helpers, and network tests.
- English and Persian Android resources, game UI screens, design tokens, avatar models, audio and haptics support.
- Android APK packaging and verification scripts, plus a Node.js web preview server.
