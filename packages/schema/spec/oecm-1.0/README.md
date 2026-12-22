# OECM 1.0 schemas

A copy of the JSON Schemas of the
[Open Enterprise Context Model](https://github.com/apostx/open-enterprise-context-model) 1.0:
`schemas/1.0` at commit `afd015a`, unmodified, under the Apache License 2.0. DomainMap reads models
of this version; it depends on no package or tool of OECM.

`scripts/build.ts` generates the standalone validator and the shape map in `src/generated/` from
these files. To take a newer revision of the schemas, replace the files, run `npm run build:schema`
and the tests, and record the commit here and in `NOTICE`.
