/** Webpack replacement for `pg` on Cloudflare Worker builds. */

export class Pool {
  constructor() {
    throw new Error("pg is not available on Cloudflare Workers.");
  }
}

export default { Pool };
