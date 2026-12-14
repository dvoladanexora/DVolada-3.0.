# Exact rollout candidate (not deployed)

Live baseline audited: Worker `7eb9ad7d-efe4-4552-b8b7-14176742b87d` with PIN4 + ratings, otherwise verify drift. No migration or binding changes. Read exact active multipart module, verify worker ID, expected active version and all prior wrappers. Use Cloudflare Workers Versions upload strict inherit, not direct override. Apply these unique exact pairs independently, abort if any does not occur exactly once or if marker is not within known authenticated role dispatch / expected courier function:

```
await aB(t,e,Q,r) → await __dvRefreshBudget.read(t,e,w,Q,"restaurant",()=>aB(t,e,Q,r),_,wr,Ne)
await gB(e,w) → await __dvRefreshBudget.read(t,e,w,null,"courier",profile=>gB(e,w,profile),_,wr,Ne)
await yB(e,w) → await __dvRefreshBudget.read(t,e,w,null,"customer",()=>yB(e,w),_,wr,Ne)
async function gB(t,e){let r=await wr(t,e), → async function gB(t,e,__dvValidatedCourier=null){let r=__dvValidatedCourier??await wr(t,e),
```

Rename unique final `export default __dvPin4Ui(...)` (discover exact runtime symbol from active terminal; do not guess the casing) to `const __dvOrderBudgetBase=__dvPin4Ui(...)`, retain that wrapper, append `staging/qa-order-budget-overlay.iife.js` then append:

```js
export default __dvRefreshBudget.makeOrderBudgetOverlay(__dvOrderBudgetBase,["8e96b892fa7e7b87e7c3cf83c323175d99403e1bc6d9015d2fd76f6843cace69","f92c5695ce9437290527bb68d320d558c224e22f93468a8531034c580519cf21"]);
```

The first accepted SHA is exact original `index-C28-hW_W.js`, second is exact PIN4 result with existing `?qa-pin=pin-20261214-r1`. Both native and web have matching SHA per variant. The HTML rewrite appends `qa-budget=budget-20261214-r1` preserving the PIN query. The outer overlay deliberately strips only its `qa-budget` parameter before fetching an asset from the inner PIN worker: the inner layer matches an exact `?qa-pin=pin-20261214-r1` query, and would otherwise send the unmodified asset. Then outer verifies the correct raw/Pin variant SHA. The composed fetch adapter was tested in Node using the actual two live asset URLs, both native and web. Pin input accepts 4/6 and budget marker both present. No other pages or asset paths are changed. Hardcoded literal splice failure returns original chunk. Claims, offers, push, ratings, map, and other role/tenant identity checks stay in existing layers.

Tests: live raw and PIN4 assets, both web/native, accepted all 10 unique exact replacement anchors, and transformed output parses. Worker inspected from exact active runtime: all four route/function anchors unique. Core HMAC and scheduling tested with synthetic state; since requests are QA-only and none authorized as production data, authenticated physical trial still needed. Anonymous read must still 401. Compare HTML modules and digest/markers (PIN4 + budget) across three roles browser + native, verify load errors, and watch Worker/D1 usage. No phone trial or publication performed by agent.
