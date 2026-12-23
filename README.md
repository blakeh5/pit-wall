# Pit Wall

Unofficial Formula One stats site for f1.kvpv.com.au.

- `public/` is the deployable site (Cloudflare Pages default output directory; no build command).
- `kit/` is the source and build kit. Run `node build.mjs` in `kit/` to regenerate `public/`.
- `functions/` holds an optional Cloudflare Pages Function for family tipping (off until a KV namespace is bound as `TIPS`).

Data from Jolpica F1 and OpenF1. Not affiliated with Formula 1 companies, the FIA or any team.
