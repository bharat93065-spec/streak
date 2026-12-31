
export default function robots() {
  return {
    rules: [
      {
        userAgent: ["SERankingBacklinksBot", "Amzn-SearchBot", "ElevenlabsCrawler"],
        disallow: "/",
      },
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/login"],
      },
    ],
    sitemap: "https://4movie.sbs/sitemap.xml",
  };
}
