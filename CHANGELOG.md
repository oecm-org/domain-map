# Changelog

## [0.31.0](https://github.com/apostx/domain-map/compare/v0.30.0...v0.31.0) (2026-12-23)


### Features

* **core:** read the operations of GraphQL schemas ([#170](https://github.com/apostx/domain-map/issues/170)) ([e54823e](https://github.com/apostx/domain-map/commit/e54823ef82ae02a2c517d95deb1a09ee942e9162))
* **demo:** take the demos from oecm-examples ([#171](https://github.com/apostx/domain-map/issues/171)) ([bf94d54](https://github.com/apostx/domain-map/commit/bf94d54ff44f407b8dc077ede881e71ed5f89951))
* **viewer:** keep the pages to short labels, with explanations behind hints ([#167](https://github.com/apostx/domain-map/issues/167)) ([fa39678](https://github.com/apostx/domain-map/commit/fa3967845935fb627218d5f73f9950be9c6f0dc9))


### Bug Fixes

* **core:** split the LikeC4 pictures that are too large to lay out ([#169](https://github.com/apostx/domain-map/issues/169)) ([104fa05](https://github.com/apostx/domain-map/commit/104fa05c4391a8ea79ecaa00ba38e1791698dbb6))

## [0.30.0](https://github.com/apostx/domain-map/compare/v0.29.1...v0.30.0) (2026-12-23)


### ⚠ BREAKING CHANGES

* **core:** datasets of the DomainMap format (specVersion 0.1 to 0.9) are no longer read and are reported as unsupported-version. The bundle command, datasets in parts and contentFile are removed; a model must be one resolved document with its contract documents embedded.

### Features

* **core:** read OECM 1.0 models instead of the dataset format ([#160](https://github.com/apostx/domain-map/issues/160)) ([83d01ec](https://github.com/apostx/domain-map/commit/83d01ec3d8b529e945e14d2d481d374cb5ba56e3))
* **core:** read OECM 1.1 models next to 1.0 ([#163](https://github.com/apostx/domain-map/issues/163)) ([c402179](https://github.com/apostx/domain-map/commit/c40217936296de86e8f9c5db979cf2e429c3a6da))


### Bug Fixes

* **core:** build a site whose flow phase starts with a hidden step ([#166](https://github.com/apostx/domain-map/issues/166)) ([0ee2f01](https://github.com/apostx/domain-map/commit/0ee2f01811b916ec23a6ea4d653cd63a1a4b82ca))
* follow the OECM tooling to its repository and build the LikeC4 page in containers ([#161](https://github.com/apostx/domain-map/issues/161)) ([31d0420](https://github.com/apostx/domain-map/commit/31d042073827c55b2d426407818efc1b2179142c))

## [0.29.1](https://github.com/apostx/domain-map/compare/v0.29.0...v0.29.1) (2026-11-10)


### Bug Fixes

* **release:** keep the demo site's custom domain when publishing ([#156](https://github.com/apostx/domain-map/issues/156)) ([a96473d](https://github.com/apostx/domain-map/commit/a96473dddff8920fd39862ea0ba7306f059b46ae))

## [0.29.0](https://github.com/apostx/domain-map/compare/v0.28.0...v0.29.0) (2026-11-05)


### ⚠ BREAKING CHANGES

* **schema:** datasets are written in format 0.9. Datasets of 0.1 to 0.8 are converted while they are read, with the note migrated-spec-version.

### Features

* **schema:** record where the logs of the components can be read ([#153](https://github.com/apostx/domain-map/issues/153)) ([5345a0e](https://github.com/apostx/domain-map/commit/5345a0e60d8e44e5b8fdcd0f0aa9d5ab4393d3be))

## [0.28.0](https://github.com/apostx/domain-map/compare/v0.27.2...v0.28.0) (2026-11-05)


### Features

* **viewer:** show the project each reader and writer of a table is built from ([#151](https://github.com/apostx/domain-map/issues/151)) ([79206b8](https://github.com/apostx/domain-map/commit/79206b8146bbf27d39dfc6e4805d88c30f7f61a8)), closes [#145](https://github.com/apostx/domain-map/issues/145)

## [0.27.2](https://github.com/apostx/domain-map/compare/v0.27.1...v0.27.2) (2026-11-05)


### Bug Fixes

* **viewer:** draw no bands between domains on a crowded map at rest ([#149](https://github.com/apostx/domain-map/issues/149)) ([0884f42](https://github.com/apostx/domain-map/commit/0884f426f889066ccc5def06f01f89a002e7474c)), closes [#144](https://github.com/apostx/domain-map/issues/144)
* **viewer:** keep an open map label on the screen, with the details below its list ([0884f42](https://github.com/apostx/domain-map/commit/0884f426f889066ccc5def06f01f89a002e7474c))

## [0.27.1](https://github.com/apostx/domain-map/compare/v0.27.0...v0.27.1) (2026-11-04)


### Bug Fixes

* **core:** lay out the learning sheets the way the quiz and flashcard apps show them ([#142](https://github.com/apostx/domain-map/issues/142)) ([9ac2a81](https://github.com/apostx/domain-map/commit/9ac2a817605c0847bf4e5dfd7cce0a82ffb68c33))

## [0.27.0](https://github.com/apostx/domain-map/compare/v0.26.0...v0.27.0) (2026-11-03)


### Features

* **viewer:** hand the glossary's terms to learning apps listed next to the viewer ([#140](https://github.com/apostx/domain-map/issues/140)) ([d36e643](https://github.com/apostx/domain-map/commit/d36e64395d7b571862f3abece29a5e14df51c786))


### Bug Fixes

* **core:** write the glossary sheets as the HTML the learning apps show ([d36e643](https://github.com/apostx/domain-map/commit/d36e64395d7b571862f3abece29a5e14df51c786))

## [0.26.0](https://github.com/apostx/domain-map/compare/v0.25.0...v0.26.0) (2026-11-01)


### ⚠ BREAKING CHANGES

* **schema:** datasets are written in format 0.8. Datasets of 0.1 to 0.7 are converted while they are read, with the note migrated-spec-version.

### Features

* **schema:** give glossary terms topics, who uses them and how much they take to know ([#137](https://github.com/apostx/domain-map/issues/137)) ([1154ef3](https://github.com/apostx/domain-map/commit/1154ef384c5f6d377ae0adc163cf0a2f9e4fc0c4))
* **viewer:** narrow the map by hand to some domains, systems and components, kept in the address ([#136](https://github.com/apostx/domain-map/issues/136)) ([f593900](https://github.com/apostx/domain-map/commit/f59390059c1294b03373e46bfae640501dd9c460))


### Bug Fixes

* **viewer:** draw the lines of one component at a time on component and system pages ([#135](https://github.com/apostx/domain-map/issues/135)) ([df88edd](https://github.com/apostx/domain-map/commit/df88edd774a3d0120ffa796b3d84f2d43e8786d7))
* **viewer:** keep the dataset name readable in a crowded top bar ([#138](https://github.com/apostx/domain-map/issues/138)) ([a8621df](https://github.com/apostx/domain-map/commit/a8621df54f18652c02dcc82da9c8eca1f3a6e60b))

## [0.25.0](https://github.com/apostx/domain-map/compare/v0.24.0...v0.25.0) (2026-10-25)


### Features

* **viewer:** list the contracts by path, procedure and channel across documents ([#133](https://github.com/apostx/domain-map/issues/133)) ([cc7520a](https://github.com/apostx/domain-map/commit/cc7520ab6f33f4d09ae1a6c8c5b92a40109ddf4b))


### Bug Fixes

* **viewer:** give the contracts overview room, and say its counts and gaps briefly ([#132](https://github.com/apostx/domain-map/issues/132)) ([a30dbbe](https://github.com/apostx/domain-map/commit/a30dbbed88222d170c393e48739ff452aeb82a70))

## [0.24.0](https://github.com/apostx/domain-map/compare/v0.23.1...v0.24.0) (2026-10-25)


### Features

* **core:** warn about a covered component that answers calls no contract describes ([#130](https://github.com/apostx/domain-map/issues/130)) ([e61a2ce](https://github.com/apostx/domain-map/commit/e61a2ce4d0d4df678a1009cb2d6e502b5103dab3))


### Bug Fixes

* **viewer:** one word for unused, cloud providers on tags, links in the coverage card ([#129](https://github.com/apostx/domain-map/issues/129)) ([2da1f31](https://github.com/apostx/domain-map/commit/2da1f31a76e0bbed0112b8ba82cb147345296558))

## [0.23.1](https://github.com/apostx/domain-map/compare/v0.23.0...v0.23.1) (2026-10-24)


### Bug Fixes

* **viewer:** show a component's coverage details in a card, without a warning badge ([#125](https://github.com/apostx/domain-map/issues/125)) ([e7704ee](https://github.com/apostx/domain-map/commit/e7704eedb028577f54e5478c2585a65fae165220))

## [0.23.0](https://github.com/apostx/domain-map/compare/v0.22.1...v0.23.0) (2026-10-24)


### ⚠ BREAKING CHANGES

* **schema:** datasets are written in format 0.7. Datasets of 0.1 to 0.6 are converted while they are read, with the note migrated-spec-version.

### Features

* **schema:** record the version read and the version that runs ([#123](https://github.com/apostx/domain-map/issues/123)) ([a558af0](https://github.com/apostx/domain-map/commit/a558af0acc7284d81ddcf8009fdd3be588353cee))

## [0.22.1](https://github.com/apostx/domain-map/compare/v0.22.0...v0.22.1) (2026-10-24)


### Bug Fixes

* **viewer:** draw no lines for a selected system ([#120](https://github.com/apostx/domain-map/issues/120)) ([c15056c](https://github.com/apostx/domain-map/commit/c15056ce9de2492b66fb28c5814e929b706e82ce))
* **viewer:** leave the camera where it is when a level is chosen ([#121](https://github.com/apostx/domain-map/issues/121)) ([2b5e8c8](https://github.com/apostx/domain-map/commit/2b5e8c84a5ddadec27185a8f9e5257212d419dd5))

## [0.22.0](https://github.com/apostx/domain-map/compare/v0.21.0...v0.22.0) (2026-10-23)


### ⚠ BREAKING CHANGES

* **schema:** datasets are written in format 0.6. Datasets of 0.1 to 0.5 are converted while they are read, with the note migrated-spec-version; the producer guide says how to turn a 0.5 component with parts into a system.

### Features

* **schema:** group the components built and run together into systems ([#118](https://github.com/apostx/domain-map/issues/118)) ([efe7f19](https://github.com/apostx/domain-map/commit/efe7f196aa997b3844d3ec55bf7deef20e4de4fb))

## [0.21.0](https://github.com/apostx/domain-map/compare/v0.20.0...v0.21.0) (2026-10-23)


### Features

* **viewer:** say on each map card whether its component runs in the cloud or on-premise ([#116](https://github.com/apostx/domain-map/issues/116)) ([dfe6a6c](https://github.com/apostx/domain-map/commit/dfe6a6c4ecff14fed4ba6f6c406a0203cb6eaed4))

## [0.20.0](https://github.com/apostx/domain-map/compare/v0.19.0...v0.20.0) (2026-10-22)


### Features

* **core:** warn about a component that takes part in no interaction ([#113](https://github.com/apostx/domain-map/issues/113)) ([f2150bc](https://github.com/apostx/domain-map/commit/f2150bcf5d4296a878d5a1ef7c4b253ccce15f50))

## [0.19.0](https://github.com/apostx/domain-map/compare/v0.18.0...v0.19.0) (2026-10-22)


### ⚠ BREAKING CHANGES

* **schema:** datasets are written in format 0.5. Datasets of 0.1 to 0.4 are converted while they are read, with the note migrated-spec-version, and their environmentIds on interactions keep their meaning.

### Features

* **schema:** say where things exist, per environment, and show one environment ([#111](https://github.com/apostx/domain-map/issues/111)) ([903744b](https://github.com/apostx/domain-map/commit/903744b7202d7caa4689e5d6a994d579a334366f))


### Bug Fixes

* **release:** keep the previous build's assets when the demo is published ([#109](https://github.com/apostx/domain-map/issues/109)) ([5170619](https://github.com/apostx/domain-map/commit/51706199f3cd8a4a591d8ce934bd7ab468923a62))
* **viewer:** draw a selected domain's lines zoomed out only, and drill into its components ([#110](https://github.com/apostx/domain-map/issues/110)) ([1d3a687](https://github.com/apostx/domain-map/commit/1d3a6878243b2d7166e32bf361235e332644115b))

## [0.18.0](https://github.com/apostx/domain-map/compare/v0.17.0...v0.18.0) (2026-10-21)


### Features

* **viewer:** list every component in an inventory to filter and sort ([#106](https://github.com/apostx/domain-map/issues/106)) ([8e9911f](https://github.com/apostx/domain-map/commit/8e9911f5e5ba1f3a416cdb888c8fdb5f29fd8c92))

## [0.17.0](https://github.com/apostx/domain-map/compare/v0.16.0...v0.17.0) (2026-10-21)


### Features

* **viewer:** drop the perspectives row and count the sections in the tree ([#105](https://github.com/apostx/domain-map/issues/105)) ([4f2ffda](https://github.com/apostx/domain-map/commit/4f2ffdae10edb5f680fae31ff6c37d13d71e660b))

## [0.16.0](https://github.com/apostx/domain-map/compare/v0.15.0...v0.16.0) (2026-10-21)


### Features

* **viewer:** draw a component page with only its neighborhood ([#102](https://github.com/apostx/domain-map/issues/102)) ([023813c](https://github.com/apostx/domain-map/commit/023813cf56b1b0d587dd5c8242a70fbce0ceeb7f))


### Bug Fixes

* **viewer:** keep the arrows between neighbouring domains in sight ([#103](https://github.com/apostx/domain-map/issues/103)) ([0223d58](https://github.com/apostx/domain-map/commit/0223d587058ad1fa45d7fa2a89b92121b180655f))

## [0.15.0](https://github.com/apostx/domain-map/compare/v0.14.0...v0.15.0) (2026-10-21)


### ⚠ BREAKING CHANGES

* **schema:** datasets are written in format 0.4; datasets of 0.1 to 0.3 are converted while they are read, with the note migrated-spec-version.

### Features

* **schema:** describe a component's lifecycle and whether it is peripheral ([#99](https://github.com/apostx/domain-map/issues/99)) ([c61715a](https://github.com/apostx/domain-map/commit/c61715a6dab77fe48fe5741de18a6cdf15e4ef47))
* **viewer:** leave retired and peripheral components off the map unless asked ([#100](https://github.com/apostx/domain-map/issues/100)) ([b6be655](https://github.com/apostx/domain-map/commit/b6be655b533bac1b3ed2f6be07a30dd1121f3aef))


### Bug Fixes

* **viewer:** open the legends as bubbles over the drawing ([#98](https://github.com/apostx/domain-map/issues/98)) ([593aeb6](https://github.com/apostx/domain-map/commit/593aeb6805736fb0a9249546b4dfbb26eaeb430a))

## [0.14.0](https://github.com/apostx/domain-map/compare/v0.13.0...v0.14.0) (2026-10-21)


### Features

* **viewer:** draw a flow's route with only its components ([#95](https://github.com/apostx/domain-map/issues/95)) ([4985bd9](https://github.com/apostx/domain-map/commit/4985bd9b7e233edd6a08818eb23e8c34eb0e3513))
* **viewer:** keep the map's selection lit and show it at every level ([#92](https://github.com/apostx/domain-map/issues/92)) ([c8ae365](https://github.com/apostx/domain-map/commit/c8ae36550ba2fe5d32d6754205bd3aebbf9cc944))
* **viewer:** select a domain on the map without zooming into it ([#94](https://github.com/apostx/domain-map/issues/94)) ([2c4c65c](https://github.com/apostx/domain-map/commit/2c4c65c65333372a5247ab78d01964013b8dd261))

## [0.13.0](https://github.com/apostx/domain-map/compare/v0.12.0...v0.13.0) (2026-10-20)


### Features

* **demo:** add a large online marketplace as the fourth demo ([#89](https://github.com/apostx/domain-map/issues/89)) ([a7c4d7a](https://github.com/apostx/domain-map/commit/a7c4d7a886b8edaf86083694bd57df9cfa062ad6))
* **viewer:** arrange each domain of the map mixed, in layers or in a grid ([#90](https://github.com/apostx/domain-map/issues/90)) ([f17cffe](https://github.com/apostx/domain-map/commit/f17cffe5054b2bf8bd36d10425a2d2a3e56a1c4d))

## [0.12.0](https://github.com/apostx/domain-map/compare/v0.11.0...v0.12.0) (2026-10-20)


### Features

* **viewer:** keep a map's level while zooming out a little, or whatever the zoom ([#83](https://github.com/apostx/domain-map/issues/83)) ([727edb8](https://github.com/apostx/domain-map/commit/727edb87c571130c31a23861eb5d123a47d3ca27))
* **viewer:** let every domain of a map say the same when zoomed out ([#85](https://github.com/apostx/domain-map/issues/85)) ([66339f3](https://github.com/apostx/domain-map/commit/66339f3d440f2bcde127405b5baac970fa134e64))
* **viewer:** one switch for the labels of the map, saying what runs on each line ([#84](https://github.com/apostx/domain-map/issues/84)) ([6e93fac](https://github.com/apostx/domain-map/commit/6e93facd5bf5e139f139cab13c45252aaaa9c89c))
* **viewer:** show the map and a flow's route on the whole screen ([#88](https://github.com/apostx/domain-map/issues/88)) ([2b2ec59](https://github.com/apostx/domain-map/commit/2b2ec59a4bae2a530f952dc089ab2d97ae5f947c))


### Bug Fixes

* **viewer:** frame both ends of each step on the route, however far apart ([#87](https://github.com/apostx/domain-map/issues/87)) ([fc884d0](https://github.com/apostx/domain-map/commit/fc884d03770d518b6b3764384cb32a89eb257cac))

## [0.11.0](https://github.com/apostx/domain-map/compare/v0.10.0...v0.11.0) (2026-10-18)


### Features

* **cli:** write a site that opens one dataset on its own ([#78](https://github.com/apostx/domain-map/issues/78)) ([00eac07](https://github.com/apostx/domain-map/commit/00eac071f1b18109b1470bef31a4ec8788e7b2c1))
* **viewer:** draw the lines of a crowded map on demand ([#80](https://github.com/apostx/domain-map/issues/80)) ([3e7d908](https://github.com/apostx/domain-map/commit/3e7d908baee2ef7c574be7cdb94d5b6b7248534e))


### Bug Fixes

* **viewer:** answer the requests that arrive while the local server closes ([#81](https://github.com/apostx/domain-map/issues/81)) ([35c32ab](https://github.com/apostx/domain-map/commit/35c32abf11f75a78ad20798530b9fe461057ab84))

## [0.10.0](https://github.com/apostx/domain-map/compare/v0.9.0...v0.10.0) (2026-10-18)


### ⚠ BREAKING CHANGES

* **schema:** datasets are written in format 0.3; datasets of 0.1 and 0.2 are converted while they are read, with the note migrated-spec-version. The diagnostic invalid-phase is gone.

### Features

* **core:** check a dataset against the conventions of the producer guide ([#76](https://github.com/apostx/domain-map/issues/76)) ([f21c9d4](https://github.com/apostx/domain-map/commit/f21c9d42216fe9e9603b88abdfa5a052ad9f9f5e))
* **schema:** give flows their phases in format 0.3 ([#74](https://github.com/apostx/domain-map/issues/74)) ([fc51477](https://github.com/apostx/domain-map/commit/fc51477689c4867bf329ac3b70a965daa24126a0))
* **viewer:** add a dark theme ([#77](https://github.com/apostx/domain-map/issues/77)) ([927f8f5](https://github.com/apostx/domain-map/commit/927f8f54408ca25a49e5037f7b5ad00a5aa68954))
* **viewer:** bend map arcs around other cards and mark where they start ([#65](https://github.com/apostx/domain-map/issues/65)) ([034a65d](https://github.com/apostx/domain-map/commit/034a65ddd25049533ade583d7831abbc66f599e0))
* **viewer:** find the map where it was left on the way back ([#63](https://github.com/apostx/domain-map/issues/63)) ([bea27ab](https://github.com/apostx/domain-map/commit/bea27abbfa4cbc44d21de2582380774a26805cc9))
* **viewer:** give a component page the inspector, and a pair its flow steps ([#62](https://github.com/apostx/domain-map/issues/62)) ([727ed9e](https://github.com/apostx/domain-map/commit/727ed9e24445846759d3a887d789e5041b64a5c7))
* **viewer:** keep the arrows between neighbouring domains in sight ([#66](https://github.com/apostx/domain-map/issues/66)) ([9c590dd](https://github.com/apostx/domain-map/commit/9c590dd9e1a265fdc86296f302cf112b0ea35f9e))
* **viewer:** make the palette the one search, with operations ([#59](https://github.com/apostx/domain-map/issues/59)) ([c300d9c](https://github.com/apostx/domain-map/commit/c300d9c671da20a5793d86d8cbe5c10061b87dc0))
* **viewer:** offer newcomers three ways in from the home page ([#55](https://github.com/apostx/domain-map/issues/55)) ([648d96e](https://github.com/apostx/domain-map/commit/648d96e1fe8d3b7dbf6974321e4ee90c067850da))
* **viewer:** open on the map, with an inspector beside it ([#61](https://github.com/apostx/domain-map/issues/61)) ([0358abb](https://github.com/apostx/domain-map/commit/0358abbc87c20478d98ee73d03d38877a3cba26a))
* **viewer:** order step details from meaning to detail ([#56](https://github.com/apostx/domain-map/issues/56)) ([92aaf77](https://github.com/apostx/domain-map/commit/92aaf7746566259b424db99ece1d1b8cf981ace5))
* **viewer:** show the phases in every flow view ([#54](https://github.com/apostx/domain-map/issues/54)) ([cdbf5d2](https://github.com/apostx/domain-map/commit/cdbf5d2696237e206c580fb83087c7b2a36a567d))
* **viewer:** show the phases of a flow above its walkthrough ([#53](https://github.com/apostx/domain-map/issues/53)) ([6e862c1](https://github.com/apostx/domain-map/commit/6e862c166b259b4531553a2f3080b62455ef241b))
* **viewer:** show the scope and its perspectives beside the breadcrumbs ([#60](https://github.com/apostx/domain-map/issues/60)) ([e3cfcab](https://github.com/apostx/domain-map/commit/e3cfcab336d449f04350a44776873eefcdae4f2e))
* **viewer:** sum up a domain above its map ([#57](https://github.com/apostx/domain-map/issues/57)) ([f6fa18f](https://github.com/apostx/domain-map/commit/f6fa18f75cea7217b9cc5978ea60ee5f76667c1b))


### Bug Fixes

* **viewer:** keep an opened map label's toggle where it was ([#67](https://github.com/apostx/domain-map/issues/67)) ([444f0e3](https://github.com/apostx/domain-map/commit/444f0e368997d603964569b004494c0230bba1e2))
* **viewer:** keep map arcs from hooking back between boxes side by side ([#64](https://github.com/apostx/domain-map/issues/64)) ([d716e57](https://github.com/apostx/domain-map/commit/d716e578b801a56ed150ae352ce8d654f5936af5))
* **viewer:** keep map labels above the lines and clear of each other ([#69](https://github.com/apostx/domain-map/issues/69)) ([9396f00](https://github.com/apostx/domain-map/commit/9396f0034570861ab3041508186bc9f60f5b59f5))
* **viewer:** open every line and band with Expand all ([#68](https://github.com/apostx/domain-map/issues/68)) ([9791824](https://github.com/apostx/domain-map/commit/97918242c753eb678898b6936dd469fada066c8a))
* **viewer:** open one map label at a time, and show labels by selection ([#70](https://github.com/apostx/domain-map/issues/70)) ([3019920](https://github.com/apostx/domain-map/commit/3019920ebc94fd71086dbd146fc59d2fb79f1f2b))

## [0.9.0](https://github.com/apostx/domain-map/compare/v0.8.0...v0.9.0) (2026-10-18)


### Features

* **viewer:** open the architecture as the map by default ([#48](https://github.com/apostx/domain-map/issues/48)) ([ebc91d1](https://github.com/apostx/domain-map/commit/ebc91d10e4ae5066f36f43337176b44b6689c608))


### Bug Fixes

* **viewer:** lead back to the default view from a trial view ([#49](https://github.com/apostx/domain-map/issues/49)) ([8ec3e35](https://github.com/apostx/domain-map/commit/8ec3e3504446aa6b2baf2e44ef305021aaa49d2b))
* **viewer:** show the tree of pages beside the home page too ([#50](https://github.com/apostx/domain-map/issues/50)) ([1629338](https://github.com/apostx/domain-map/commit/1629338719f77236b05e5a6e7ffb02e10c3768cb))

## [0.8.0](https://github.com/apostx/domain-map/compare/v0.7.2...v0.8.0) (2026-10-18)


### ⚠ BREAKING CHANGES

* **schema:** datasets are written in format 0.2; evidence, discoveryRuns, contradictions, resolution, resolutionHint and staleAfterDays are replaced by coverage, coverageNote and sourceIds. Format 0.1 is still read and converted.

### Features

* **schema:** say how well each component is known, in format 0.2 ([#45](https://github.com/apostx/domain-map/issues/45)) ([f6496f2](https://github.com/apostx/domain-map/commit/f6496f2c4bcd8e9469d3cf90b0e296a8f6aefb3c))
* **viewer:** open a flow as a route on the map by default ([#46](https://github.com/apostx/domain-map/issues/46)) ([b2b65e3](https://github.com/apostx/domain-map/commit/b2b65e32feab28af31a0911d0a6c1a0b2ac66472))


### Bug Fixes

* **viewer:** drop the heavy ring around the filter dropdowns ([#43](https://github.com/apostx/domain-map/issues/43)) ([c933481](https://github.com/apostx/domain-map/commit/c933481fdcb30cdd79e99c2bd83a02eecc019773))
* **viewer:** start the maps where they look, without a jump ([#47](https://github.com/apostx/domain-map/issues/47)) ([7a2a512](https://github.com/apostx/domain-map/commit/7a2a512273f84a128283c143bf87eda074c26e66))

## [0.7.2](https://github.com/apostx/domain-map/compare/v0.7.1...v0.7.2) (2026-10-17)


### Bug Fixes

* **viewer:** list the sections in one menu at a time ([#40](https://github.com/apostx/domain-map/issues/40)) ([cc52281](https://github.com/apostx/domain-map/commit/cc522817da4ed4d755f723edcb388fa60b1a791b))
* **viewer:** show what went wrong instead of a blank page ([#39](https://github.com/apostx/domain-map/issues/39)) ([86c3ce6](https://github.com/apostx/domain-map/commit/86c3ce6a8ee4d4d1db1bdd1b3c572673b1bb2192))

## [0.7.1](https://github.com/apostx/domain-map/compare/v0.7.0...v0.7.1) (2026-10-17)


### Bug Fixes

* **viewer:** join the home page's boxes at their sides ([#37](https://github.com/apostx/domain-map/issues/37)) ([beb67c0](https://github.com/apostx/domain-map/commit/beb67c00ec3644d19cfc49ff3eb9e146dd5a5203))

## [0.7.0](https://github.com/apostx/domain-map/compare/v0.6.0...v0.7.0) (2026-10-17)


### Features

* **viewer:** apply the filters to the data and contract pages ([#35](https://github.com/apostx/domain-map/issues/35)) ([180a3e0](https://github.com/apostx/domain-map/commit/180a3e01a2c7399edc78f6f3de12c3ad7aee8dd5))

## [0.6.0](https://github.com/apostx/domain-map/compare/v0.5.0...v0.6.0) (2026-10-16)


### Features

* **viewer:** switch views from a right-click menu on the drawing ([#29](https://github.com/apostx/domain-map/issues/29)) ([f859146](https://github.com/apostx/domain-map/commit/f859146e7bf169d2eb2ae022f07e09a58b2b7879))


### Bug Fixes

* **core:** keep the LikeC4 export out of the viewer's first load ([#30](https://github.com/apostx/domain-map/issues/30)) ([08d8c45](https://github.com/apostx/domain-map/commit/08d8c45d434042600297dff9dc1173ddad45dd6f))

## [0.5.0](https://github.com/apostx/domain-map/compare/v0.4.0...v0.5.0) (2026-10-16)


### Features

* **core:** export every way through a flow as a LikeC4 dynamic view ([997a8df](https://github.com/apostx/domain-map/commit/997a8df964f0322fad61a952c072ca70ef2c8469))
* **core:** export every way through a flow as a LikeC4 dynamic view ([3f948a2](https://github.com/apostx/domain-map/commit/3f948a2be9974e6ccd974f84ba7180591e8c7cb9))
* **viewer:** draw a flow as a sequence diagram ([3568689](https://github.com/apostx/domain-map/commit/35686899bb15d38a3c31c9d5f3e0bcada37f6d1d))
* **viewer:** draw a flow as a sequence diagram ([fd845d8](https://github.com/apostx/domain-map/commit/fd845d8182e7d8d462ff0677e95e3c646a8b00f7))

## [0.4.0](https://github.com/apostx/domain-map/compare/v0.3.0...v0.4.0) (2026-10-15)


### Features

* **release:** publish the viewer with its demos to a public site ([c6ab5c9](https://github.com/apostx/domain-map/commit/c6ab5c9fd3f26f14c87405aae923c2dc61e2643c))
* **release:** publish the viewer with its demos to a public site ([a4956d0](https://github.com/apostx/domain-map/commit/a4956d0b6a0143475673ebc32a54787a7bb7502a))


### Bug Fixes

* **viewer:** keep the search box usable when the top bar is crowded ([4220bb8](https://github.com/apostx/domain-map/commit/4220bb88f510ef76c4174c486e56cfd7494d2746))
* **viewer:** keep the search box usable when the top bar is crowded ([a1e3a8c](https://github.com/apostx/domain-map/commit/a1e3a8cb1c61ed9b89b6e8c2e4f09bbab5acd0ca))

## [0.3.0](https://github.com/apostx/domain-map/compare/v0.2.0...v0.3.0) (2026-10-15)


### Features

* a simple and a medium demo next to the wallet ([d7008da](https://github.com/apostx/domain-map/commit/d7008da3d127009f6dbb9c45ab6a7d5cdaddfbb8))
* **cli:** validate and bundle datasets described in parts ([8beeadb](https://github.com/apostx/domain-map/commit/8beeadb401eba0690c6765fa52c287c7f6d6e184))
* **core:** assemble a dataset from a main source and its parts ([bf051a6](https://github.com/apostx/domain-map/commit/bf051a6122d5249689eb237e52638ce7a3e6780b))
* **demo:** add a town library in three layers as the simplest demo ([bfde4a5](https://github.com/apostx/domain-map/commit/bfde4a520c7f1506bb077a28e2fe86b998ff02e8))
* **demo:** add an online grocery written in parts as the medium demo ([b52699d](https://github.com/apostx/domain-map/commit/b52699d573cd6786afe7845594fd6c619915b790))
* describe a dataset in parts, one per project ([95908cc](https://github.com/apostx/domain-map/commit/95908ccdf876666f77297d2130908c126cb71a6a))
* **viewer:** offer three demos on the start screen, from the simplest ([0a4daf0](https://github.com/apostx/domain-map/commit/0a4daf066b1b8d61a7fe14d24851bae2598a0be2))

## [0.2.0](https://github.com/apostx/domain-map/compare/v0.1.0...v0.2.0) (2026-10-15)


### Features

* **core:** describe tables, stores and who uses them ([b992f39](https://github.com/apostx/domain-map/commit/b992f395032e54f4dc4858ade5b7fbdcf878a897))
* **core:** describe the operations of every contract document ([6eb70d5](https://github.com/apostx/domain-map/commit/6eb70d548da9725da5416d1579747899f000f7a1))
* **core:** describe the pages of the explorer and the links between them ([e9c3340](https://github.com/apostx/domain-map/commit/e9c3340d46026bec0ebac4222cccaece7e864b51))
* **core:** work out where every component runs in each environment ([8216112](https://github.com/apostx/domain-map/commit/821611209b91d889e84c2a6d81499a5eb022ba5c))
* **viewer:** bring the contract, deployment and navigation views to main ([09a7cbd](https://github.com/apostx/domain-map/commit/09a7cbdf3dbccc44411b57e4d62c410f1e9a7bb6))
* **viewer:** draw each contract between its users and its provider ([6f8ffd8](https://github.com/apostx/domain-map/commit/6f8ffd840d789a7f43bbe6b3bf020c477de1e079))
* **viewer:** draw the contract graph around the selection on large datasets ([3e24ee7](https://github.com/apostx/domain-map/commit/3e24ee76d0094cb4fa1279125934efceb7d09837))
* **viewer:** draw the data stores as an entity-relationship diagram ([8819a63](https://github.com/apostx/domain-map/commit/8819a63c9f5d983619e91fd3ffff38d8736766dd))
* **viewer:** draw who reads and writes each table as a matrix ([c6a163d](https://github.com/apostx/domain-map/commit/c6a163d2f40ca1f675f8db996b9980107e9938b3))
* **viewer:** explore the payloads of the contracts by operation ([a6e2706](https://github.com/apostx/domain-map/commit/a6e2706553220ebec4d958783cb24954c134fc52))
* **viewer:** frame every page with a home page, a tree of pages and a palette ([748096b](https://github.com/apostx/domain-map/commit/748096bd5faebc159d792ace023e4a123a964c33))
* **viewer:** give the contracts a page of their own and switchable views ([a40bcd0](https://github.com/apostx/domain-map/commit/a40bcd0241efd96d5f5759b275180c8a6091463d))
* **viewer:** index the fields of every contract by name ([05be77c](https://github.com/apostx/domain-map/commit/05be77c8795aebde855afa215d41b610c9f4c5dd))
* **viewer:** mark the contracts of each line on the component map ([c8a04f5](https://github.com/apostx/domain-map/commit/c8a04f55c975a4e7dd7feb00bd242a7ab42cfa17))
* **viewer:** put one table in the middle with everything around it ([e8e1916](https://github.com/apostx/domain-map/commit/e8e1916f98949f8a32d9fe9648db0df0230102d5))
* **viewer:** read every contract as an API reference ([09071a3](https://github.com/apostx/domain-map/commit/09071a397db2f6e1f2f50e6e982a908db84d4654))
* **viewer:** show the operation of each step beside the route ([361717f](https://github.com/apostx/domain-map/commit/361717fe64091478e89d15c93b5398c84b7b91b9))
* **viewer:** show where everything runs in four switchable deployment views ([26a603d](https://github.com/apostx/domain-map/commit/26a603d7d5871683f1053a6beb35762f846ef056))
* **viewer:** show where the data sits on the component map ([b585b1f](https://github.com/apostx/domain-map/commit/b585b1f05fe5e28e832872150170181415d5d995))
* **viewer:** switch between data views through the address ([b4b99c9](https://github.com/apostx/domain-map/commit/b4b99c90836d9a3955bf4eccaefbed851913e28b))
* **viewer:** switchable contract views from iteration D ([ba4c0b3](https://github.com/apostx/domain-map/commit/ba4c0b3974c01d4533e03a20183542c2dbe653d0))
* **viewer:** switchable data views from iteration C ([8cf479a](https://github.com/apostx/domain-map/commit/8cf479a41fe50add59296bd6fb14abca7c9cd593))
* **viewer:** switchable deployment views from iteration E ([9f4b0cd](https://github.com/apostx/domain-map/commit/9f4b0cddf2a4d31efe98d90cc8ee5cef6ed951e9))
* **viewer:** the navigation frame from iteration F ([2ee3037](https://github.com/apostx/domain-map/commit/2ee30375104e42346a8ec0153932e1c02e732336))


### Performance Improvements

* **core:** mark the package free of side effects ([ed992d1](https://github.com/apostx/domain-map/commit/ed992d1dee2db3e8dee883e88749fb80b882fb3f))
* **viewer:** load the data pages when the data is opened ([2f1dac3](https://github.com/apostx/domain-map/commit/2f1dac3e1b947040800f6f06604f95b07bc565c4))

## 0.1.0 (2026-10-14)


### Features

* **cli:** add the export likec4 command ([493e91f](https://github.com/apostx/domain-map/commit/493e91f0c9a65092172ec55aba349cbd50152128))
* **cli:** add validate and bundle commands ([ee775ee](https://github.com/apostx/domain-map/commit/ee775eebb7c69d4f69534843246eaa0786a7d1f6))
* **core:** add the view model shared by all viewers ([cc85ace](https://github.com/apostx/domain-map/commit/cc85ace5e23cc2db62becc9c172286d3b9bd7061))
* **core:** compare data structures across snapshots ([8f57a7a](https://github.com/apostx/domain-map/commit/8f57a7a4b82d664d08aef54f3b968a2b1f5d8735))
* **core:** export a dataset as a LikeC4 model with a view index ([94f2f40](https://github.com/apostx/domain-map/commit/94f2f408a9d531e3eb5dcb202197211b178178c4))
* **core:** give step facts the pattern of an interaction ([ab72a88](https://github.com/apostx/domain-map/commit/ab72a885a8bc2ff75ff798e02cc477981e60e0f9))
* **core:** locate documentation targets and walk flow steps ([b13f281](https://github.com/apostx/domain-map/commit/b13f2810659d7b867a6414b4aa69db58828b3c30))
* **core:** tell which option each decision of a walk takes by itself ([b1a412c](https://github.com/apostx/domain-map/commit/b1a412ce5f9ef8619e30a933f3f235dd470a9975))
* **core:** validate datasets structurally and semantically ([e9db8eb](https://github.com/apostx/domain-map/commit/e9db8ebe82dc9d030e3669fb951cad3dad62d919))
* **core:** walk one way through a flow and list every way through it ([f9cca8b](https://github.com/apostx/domain-map/commit/f9cca8bf83b6b0fa9fa39f4451284345667f142b))
* **demo:** add contracts and flows to the wallet demo ([5e19e5c](https://github.com/apostx/domain-map/commit/5e19e5c16ba5a0977189a6067449fb7f41e1aa6f))
* **demo:** add the first slice of the wallet demo ([3436439](https://github.com/apostx/domain-map/commit/34364395d2e493e2c708b7ae6101916828ac1991))
* **demo:** describe the demo databases from several sources ([593d79b](https://github.com/apostx/domain-map/commit/593d79bcdbb4190303031a2d013c417a7d988bd1))
* **eval:** add a deterministic synthetic dataset generator ([907da65](https://github.com/apostx/domain-map/commit/907da65b3916fef6790058571782bc1c794032e1))
* **eval:** add a flows area and record the views each task used ([465eac9](https://github.com/apostx/domain-map/commit/465eac94c865836a9d3deade79acdd9306a7472c))
* **eval:** fail the license gate without shipped notices ([41ddccc](https://github.com/apostx/domain-map/commit/41ddcccecc3d00482552b8fb9e21bfd12c3f6842))
* **eval:** measure every view at scale and what the default views load ([8938170](https://github.com/apostx/domain-map/commit/89381700fcd92355b841d1087f0c644266cbcd3e))
* **graph:** c4 component chart ([2a4aa3b](https://github.com/apostx/domain-map/commit/2a4aa3b890d19903b2f1010047e2f56e535d58f8))
* **graph:** component map with semantic zoom ([b9bf249](https://github.com/apostx/domain-map/commit/b9bf249b09a71525801831634612e1d6d09c98a3))
* **graph:** graph renderer interface version 2 ([a8145ac](https://github.com/apostx/domain-map/commit/a8145ac611e0dbbeef599d7fd695a34927bd3863))
* **graph:** radial focus graph on component pages ([79f705e](https://github.com/apostx/domain-map/commit/79f705eac9e23fa570d858e131cc1fed59d409d2))
* **proto:** add four component chart prototypes for iteration A ([75e9df7](https://github.com/apostx/domain-map/commit/75e9df7a3063bca26ca65043b7377f04396a64c3))
* **proto:** add four component chart prototypes for iteration A ([fffa755](https://github.com/apostx/domain-map/commit/fffa755e1d0a83488bd14b4e1d38a0a03d62281b))
* **proto:** add four component chart prototypes for iteration A ([1b248ca](https://github.com/apostx/domain-map/commit/1b248ca4c3b9d947b606d4f1594af6d0c8a6c7c7))
* **proto:** add four flow chart prototypes for iteration B ([3b5fc82](https://github.com/apostx/domain-map/commit/3b5fc823c9d104618f4a68df0ade99d60cbcda84))
* **schema:** add dataset format 0.1 ([26d9884](https://github.com/apostx/domain-map/commit/26d9884cf9aec6fb9da2c1a8e3d8627781b28990))
* **viewer:** add flow walkthroughs and the contract view ([09f07a0](https://github.com/apostx/domain-map/commit/09f07a0b8e8c38d1efb25ff9e0790dd1a61c7b31))
* **viewer:** add the data explorer, coverage page and glossary ([85a582c](https://github.com/apostx/domain-map/commit/85a582c57130fa048c3d48cf97a844f91defab0e))
* **viewer:** add the viewer shell, list renderer and loopback server ([348a464](https://github.com/apostx/domain-map/commit/348a4648599b1bb723d5e6c831ad0dbff72d03e9))
* **viewer:** keep the label of a target that has no other locator ([2d150a8](https://github.com/apostx/domain-map/commit/2d150a85cc2276f0138a65fef02c6710c9467ce8))
* **viewer:** let renderers be switched and observed by shared journeys ([5c8bb23](https://github.com/apostx/domain-map/commit/5c8bb235c9fbd220f0474f53d26386a5a75a08d7))
* **viewer:** open diagrams by default and keep the lists as fallback ([7bfc6d3](https://github.com/apostx/domain-map/commit/7bfc6d3123bc8d1766ecb05d037c86df5c4fb29e))
* **viewer:** play a flow as a route on the component map ([5cbd354](https://github.com/apostx/domain-map/commit/5cbd354916329cbac5082d4fb933c0d77646e300))
* **viewer:** remember where a diagram was while a dataset is open ([4835e17](https://github.com/apostx/domain-map/commit/4835e171b28a7bae69a93d032be869883549d74c))
* **viewer:** save, export and import named views ([a8ac333](https://github.com/apostx/domain-map/commit/a8ac3332d9c1dcf2f71a97f7cbd858e4cfa796d5))
* **viewer:** serve and link the LikeC4 page ([dfadbca](https://github.com/apostx/domain-map/commit/dfadbcaf46db19453e935723c614017029b80702))
* **viewer:** show a flow as a swimlane flowchart ([5be14f5](https://github.com/apostx/domain-map/commit/5be14f5db1faba03896a20e1a787cc488e4fb635))
* **viewer:** switchable diagram views and a LikeC4 page next to the viewer ([df76ecd](https://github.com/apostx/domain-map/commit/df76ecd952b8b5e73a52ddf04eadc6789564c317))
* **viewer:** switchable flow renderers with the step list as fallback ([daba54b](https://github.com/apostx/domain-map/commit/daba54b446cf929856588181f414415794780b1f))


### Bug Fixes

* **cli:** refuse an output directory that holds another LikeC4 model ([7671320](https://github.com/apostx/domain-map/commit/7671320862db9872d44d836758ebbaabdbacaca3))
* **cli:** refuse an output directory with any LikeC4 model in it ([f5929a2](https://github.com/apostx/domain-map/commit/f5929a2a5e4277299895450d2bf75be93540447e))
* **core:** escape every LikeC4 keyword and accept only links LikeC4 reads ([4eb8af2](https://github.com/apostx/domain-map/commit/4eb8af2a3e4e414fde40af865eb5477edfff5035))
* **core:** place a component at its nearer distance in a neighborhood ([62d1219](https://github.com/apostx/domain-map/commit/62d12192473f52a27f64601f7504f21235c138ab))
* **core:** write no LikeC4 view for an environment named like an object member ([fd1de4c](https://github.com/apostx/domain-map/commit/fd1de4c685dafb5a7bba2131d678b6821da85994))
* **eval:** record the view that drew a page and report the default view ([bc2dc1b](https://github.com/apostx/domain-map/commit/bc2dc1b5950b24395c5728d9374fe538a95197f0))
* **graph:** keep every component and the keyboard's place in the radial graph ([bea7220](https://github.com/apostx/domain-map/commit/bea7220f00f6cb6afd26378893f54c8e1e0480cc))
* **graph:** keep the map readable and usable from the keyboard ([744158d](https://github.com/apostx/domain-map/commit/744158d3a5b550aa0b3eb2d1e76baad1035bdd03))
* **graph:** lay out every C4 neighborhood, without layers when ELK cannot ([54a3cc7](https://github.com/apostx/domain-map/commit/54a3cc72f3d4aba52bccf403a729a18edafacba9))
* **repo:** keep build paths out of the LikeC4 page and check its keywords ([6205c3d](https://github.com/apostx/domain-map/commit/6205c3dd8672f9b9b5d669080d4f4a5e16b9e19c))
* **repo:** keep every path of the build machine out of the LikeC4 page ([0dd0cff](https://github.com/apostx/domain-map/commit/0dd0cff19447d041e52953a063b5b65ba4bd396b))
* **viewer:** answer the LikeC4 index request without an error ([182ad3f](https://github.com/apostx/domain-map/commit/182ad3f1ed1d9683e9952dbd2e15cd778a1153a6))
* **viewer:** keep the chosen renderers when clearing filters ([dd08e11](https://github.com/apostx/domain-map/commit/dd08e11cf6846af54473fcc2a61bad9cb20f0544))
* **viewer:** keep the route's camera, focus and history right while stepping ([3ab2a5d](https://github.com/apostx/domain-map/commit/3ab2a5d69d921e35341e8fedf8d2b71d8e6d9e00))
* **viewer:** route swimlane arrows clear of the steps and show the full facts ([43d8221](https://github.com/apostx/domain-map/commit/43d82217ddba5c89c0bba7368d03ca7675974948))


### Performance Improvements

* **core:** sort the interactions of a neighborhood in linear time ([a052be9](https://github.com/apostx/domain-map/commit/a052be961f18f0e9782e8c847eb11831cb4b31a0))
* **viewer:** keep the overview fast and readable on large datasets ([4819c6e](https://github.com/apostx/domain-map/commit/4819c6ec5f092d0279c1f83a76e6dab326823fce))
* **viewer:** load the flow page when a flow is opened ([d895b74](https://github.com/apostx/domain-map/commit/d895b74c6f16161300cdbe91e9f24ffcaf125d38))
