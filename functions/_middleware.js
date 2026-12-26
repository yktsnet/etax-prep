// Cloudflare Access applies only to your own domains; pages.dev belongs to Cloudflare, so neither
// production nor preview can be protected. Block it here to leave no unauthenticated entrance.
export const onRequest = ({ request, next }) => {
  const host = new URL(request.url).hostname;
  if (host === 'pages.dev' || host.endsWith('.pages.dev')) {
    return new Response('not found', {
      status: 404,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
    });
  }
  return next();
};
