const defaultApiUrl = 'https://rms-ruddy-nine.vercel.app/api';
const defaultSiteUrl = 'https://www.app.chopasap.com';

const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')
  .replaceAll("'", '&#39;');

export default async function handler(request, response) {
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).send('Method not allowed');
  }

  const mealId = String(request.query?.id || '');
  if (!mealId) return response.status(400).send('Meal ID is required');

  const configuredApiUrl = process.env.VITE_API_URL || '';
  const apiUrl = (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(configuredApiUrl)
    ? defaultApiUrl
    : configuredApiUrl || defaultApiUrl).replace(/\/+$/, '');
  const menuResponse = await fetch(`${apiUrl}/public/menu`);
  if (!menuResponse.ok) {
    console.error(`Meal-share metadata request failed with status ${menuResponse.status}`);
    return response.status(502).send('Could not load meal details');
  }

  const menu = await menuResponse.json();
  const meal = menu.items?.find((item) => String(item.id) === mealId);
  if (!meal) return response.status(404).send('Meal not found');

  const siteUrl = (process.env.PUBLIC_SITE_URL || defaultSiteUrl).replace(/\/+$/, '');
  const shareUrl = `${siteUrl}/share/meal/${encodeURIComponent(meal.id)}`;
  const mealUrl = `${siteUrl}/?meal=${encodeURIComponent(meal.id)}`;
  const title = `${meal.name} | ChopASAP`;
  const description = String(meal.description || `Order ${meal.name} on ChopASAP.`).slice(0, 300);
  let imageUrl = `${siteUrl}/chopasap-logo.png`;
  if (meal.imageUrl) {
    try {
      const candidate = new URL(meal.imageUrl, siteUrl);
      if (candidate.protocol === 'https:' || candidate.protocol === 'http:') imageUrl = candidate.href;
    } catch {
      imageUrl = `${siteUrl}/chopasap-logo.png`;
    }
  }

  response.setHeader('Content-Type', 'text/html; charset=utf-8');
  response.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600');
  return response.status(200).send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="ChopASAP" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(shareUrl)}" />
    <meta property="og:image" content="${escapeHtml(imageUrl)}" />
    <meta property="og:image:alt" content="${escapeHtml(meal.name)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(imageUrl)}" />
    <meta http-equiv="refresh" content="0;url=${escapeHtml(mealUrl)}" />
    <link rel="canonical" href="${escapeHtml(shareUrl)}" />
  </head>
  <body>
    <p>Opening <a href="${escapeHtml(mealUrl)}">${escapeHtml(meal.name)}</a> on ChopASAP…</p>
    <script>window.location.replace(${JSON.stringify(mealUrl)});</script>
  </body>
</html>`);
}
