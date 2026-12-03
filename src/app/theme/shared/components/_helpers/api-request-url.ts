/** Match the configured API origin and path, rather than a raw URL prefix. */
export function isOikioApiRequest(requestUrl: string, apiUrl: string, pageUrl: string): boolean {
  try {
    const base = new URL(apiUrl, pageUrl);
    const target = new URL(requestUrl, pageUrl);
    const apiPath = base.pathname.replace(/\/+$/, '') + '/api/';
    return (
      ['http:', 'https:'].includes(base.protocol) &&
      target.origin === base.origin &&
      !target.username &&
      !target.password &&
      target.pathname.startsWith(apiPath)
    );
  } catch {
    return false;
  }
}
