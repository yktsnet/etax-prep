import { GitHubStore } from '../../core/store-github.mjs';
import { createApi } from '../../core/api.mjs';
import accounts from '../../config/accounts.json';
import taxCfg from '../../config/tax-2026.json';

// Cloudflare Access (Google login only) handles access control in front.
// No auth here: this assumes only requests that passed Access arrive.
export const onRequest = ({ request, env }) => {
  const store = new GitHubStore({
    token: env.GITHUB_TOKEN,
    repo: env.GITHUB_REPO,
    branch: env.GITHUB_BRANCH ?? 'main',
    root: env.LEDGER_ROOT ?? 'ledger',
  });
  return createApi({ store, accounts, taxCfg })(request);
};
