import { getGtaRealEstateNews } from "./lib/api/gtaNews.ts";
import { summaryParagraphs } from "./lib/news/summary.ts";

const articles = await getGtaRealEstateNews(8);
for (const x of articles) {
  const hasP = /<p[\s>]/i.test(x.summary);
  const paras = summaryParagraphs(x.summary);
  console.log({
    source: x.source.slice(0, 24),
    len: x.summary.length,
    hasP,
    paras: paras.length,
    title: x.title.slice(0, 45),
    head: x.summary.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().slice(0, 70),
  });
}
