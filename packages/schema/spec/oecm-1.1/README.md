# OECM 1.1 schemas

A copy of the JSON Schemas of the
[Open Enterprise Context Model](https://github.com/apostx/open-enterprise-context-model) 1.1:
`schemas/1.1` at commit `2126a31`, unmodified, under the Apache License 2.0. DomainMap depends on no
package or tool of OECM.

Version 1.1 is not released yet, so its schemas can still change. Take them again when it is.

A minor version of OECM only adds, so these schemas also describe the models of 1.0: `scripts/build.ts`
generates the standalone validator and the shape map in `src/generated/` from them. It compares them
with the [schemas of 1.0](../oecm-1.0/) to mark the members that 1.1 adds, which a model of 1.0 cannot
have ([ADR 0023](../../../../docs/adr/0023-minor-versions-of-oecm.md)). To take a newer revision,
replace the files, run `npm run build:schema` and the tests, and record the commit here and in
`NOTICE`.
