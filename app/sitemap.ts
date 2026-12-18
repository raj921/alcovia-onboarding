import type { MetadataRoute } from 'next'

const base = () =>
  process.env.APP_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')

// Only public page worth indexing on a private onboarding app.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: `${base()}/login`,
      lastModified: new Date(),
      changeFrequency: 'yearly',
      priority: 0.5,
    },
  ]
}
