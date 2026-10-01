export const runtime = "edge";

export default function robots() {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: "https://4movie.in/sitemap.xml",
  };
}
