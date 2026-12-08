import { useState } from "react";
import { Clock, Newspaper, Search } from "lucide-react";
import { SiteHeader, SiteFooter } from "@/components/layout/SiteHeader";
import { LoadingState, ModeBanner } from "@/components/shared/States";
import { useNews } from "@/lib/hooks/useData";
import type { NewsArticle } from "@/lib/domain/types";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const CATEGORIES = ["All", "Tournaments", "National Rankings", "Player Spotlight", "Western Cape", "Gauteng", "KZN", "Eastern Cape"];

export default function News() {
  const { data: articles, isLoading } = useNews();
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeArticle, setActiveArticle] = useState<NewsArticle | null>(null);

  const filtered = (articles ?? []).filter((a) => {
    const matchCat = selectedCategory === "All" || a.category === selectedCategory;
    const matchQuery =
      searchQuery === "" ||
      a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchCat && matchQuery;
  });

  return (
    <div className="min-h-screen bg-cream">
      <SiteHeader />
      <ModeBanner />
      <main>
        {/* Banner */}
        <section className="bg-forest-900 text-cream py-12 px-4 sm:px-6 border-b border-forest-800">
          <div className="mx-auto max-w-7xl">
            <div className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-mint-400">
              <Newspaper className="h-4 w-4" /> Veldt Polo Newsroom
            </div>
            <h1 className="mt-2 text-3xl font-extrabold sm:text-5xl tracking-tight text-cream">
              School Water Polo News &amp; Wraps
            </h1>
            <p className="mt-2 max-w-2xl text-sm sm:text-base text-cream/70 leading-relaxed">
              Match wraps, tournament previews, provincial notes, and weekly coverage across South African high school water polo.
            </p>
          </div>
        </section>

        {/* Content */}
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-8">
          {/* Controls */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 bg-white p-4 rounded-xl border border-forest-600/15 shadow-sm">
            {/* Category pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    selectedCategory === cat
                      ? "bg-forest-700 text-cream shadow-sm"
                      : "text-forest-900/70 hover:bg-forest-50 hover:text-forest-950"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Search */}
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-forest-900/40" />
              <Input
                placeholder="Search articles, schools..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-cream/50 border-forest-600/20 text-xs"
              />
            </div>
          </div>

          {/* Grid */}
          {isLoading ? (
            <LoadingState label="Loading dispatches" />
          ) : filtered.length === 0 ? (
            <div className="py-16 text-center text-sm text-muted-foreground bg-white rounded-xl border border-forest-600/15">
              No articles match your search criteria.
            </div>
          ) : (
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((art) => (
                <article
                  key={art.id}
                  onClick={() => setActiveArticle(art)}
                  className="group cursor-pointer rounded-xl border border-forest-600/15 bg-white p-6 shadow-sm transition-all hover:shadow-md hover:border-forest-600/30 flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-muted-foreground pb-2">
                      <span className="font-bold text-mint-600 uppercase tracking-wider text-[11px]">
                        {art.category}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {art.read_time}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-forest-950 group-hover:text-forest-700 transition-colors mt-2 leading-snug">
                      {art.title}
                    </h2>
                    <p className="mt-2.5 text-xs text-forest-900/70 leading-relaxed line-clamp-3">
                      {art.summary}
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-cream-deep flex items-center justify-between text-xs text-muted-foreground">
                    <span>{new Date(art.published_at).toLocaleDateString("en-ZA", { month: "short", day: "numeric", year: "numeric" })}</span>
                    <span className="font-bold text-forest-700 group-hover:underline">Read dispatch →</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Reader Modal */}
      <Dialog open={!!activeArticle} onOpenChange={(open) => !open && setActiveArticle(null)}>
        <DialogContent className="max-w-2xl bg-white max-h-[85vh] overflow-y-auto">
          {activeArticle && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-mint-600">
                  <span>{activeArticle.category}</span>
                  <span>·</span>
                  <span>{activeArticle.read_time}</span>
                </div>
                <DialogTitle className="text-2xl font-bold text-forest-950 mt-1">
                  {activeArticle.title}
                </DialogTitle>
                <DialogDescription className="text-sm font-medium text-forest-800/80 italic mt-1">
                  {activeArticle.subtitle}
                </DialogDescription>
                <div className="text-xs text-muted-foreground mt-2">
                  By {activeArticle.author} · {new Date(activeArticle.published_at).toLocaleDateString("en-ZA", { dateStyle: "long" })}
                </div>
              </DialogHeader>
              <div className="mt-4 space-y-4 text-sm leading-relaxed text-forest-900/90 whitespace-pre-line border-t border-cream-deep pt-4 font-sans">
                {activeArticle.content}
              </div>
              <div className="mt-6 pt-4 border-t border-cream-deep flex flex-wrap gap-2">
                {activeArticle.tags.map((t) => (
                  <span key={t} className="rounded bg-cream-deep px-2 py-0.5 text-xs font-mono text-forest-800">
                    #{t}
                  </span>
                ))}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      <SiteFooter />
    </div>
  );
}
