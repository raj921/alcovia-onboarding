import type { MetadataRoute } from 'next'

const base = () =>
  process.env.APP_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')

// Private app: only the login page is crawlable; everything else needs a session or a signed token.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/admin', '/app', '/form/', '/demo-pay/', '/api/'],
      },
    ],
    sitemap: `${base()}/sitemap.xml`,
  }
}
