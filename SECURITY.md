# Security policy

## Reporting a vulnerability

Please do not report security problems in public issues. Use GitHub's private
vulnerability reporting instead: open the repository's **Security** tab and choose
**Report a vulnerability**.

## What counts as a vulnerability

DomainMap treats every dataset as untrusted input. Examples of issues we want to hear
about:

- script execution or HTML injection caused by dataset content;
- network requests triggered by opening or browsing a dataset;
- the local server being reachable from other machines, or serving files outside its
  directory;
- the validator or viewer hanging or exhausting memory on crafted input.

## Supported versions

Until 1.0, only the latest release receives security fixes.
