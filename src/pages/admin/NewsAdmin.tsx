import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AdminPage, DarkField, DarkTable, Td, ghostBtnCls, inputCls } from "./shared";
import { EmptyState, LoadingState } from "@/components/shared/States";
import { repo } from "@/lib/data";
import { qk, useNews } from "@/lib/hooks/useData";
import type { NewsArticle } from "@/lib/domain/types";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";

const NEWS_CATEGORIES: NewsArticle["category"][] = [
  "Tournaments",
  "National Rankings",
  "Player Spotlight",
  "Western Cape",
  "Gauteng",
  "KZN",
  "Eastern Cape",
];

export default function AdminNews() {
  const { data: articles, isLoading } = useNews();
  const queryClient = useQueryClient();

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingArticle, setEditingArticle] = useState<NewsArticle | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [category, setCategory] = useState<NewsArticle["category"]>("Tournaments");
  const [author, setAuthor] = useState("Veldt Editorial Desk");
  const [readTime, setReadTime] = useState("3 min read");
  const [summary, setSummary] = useState("");
  const [content, setContent] = useState("");
  const [tagsText, setTagsText] = useState("");
  const [featured, setFeatured] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [deletingArticle, setDeletingArticle] = useState<NewsArticle | null>(null);

  function openNew() {
    setEditingArticle(null);
    setTitle("");
    setSubtitle("");
    setCategory("Tournaments");
    setAuthor("Veldt Editorial Desk");
    setReadTime("3 min read");
    setSummary("");
    setContent("");
    setTagsText("");
    setFeatured(false);
    setError(null);
    setEditorOpen(true);
  }

  function openEdit(art: NewsArticle) {
    setEditingArticle(art);
    setTitle(art.title);
    setSubtitle(art.subtitle);
    setCategory(art.category);
    setAuthor(art.author);
    setReadTime(art.read_time);
    setSummary(art.summary);
    setContent(art.content);
    setTagsText((art.tags ?? []).join(", "));
    setFeatured(Boolean(art.featured));
    setError(null);
    setEditorOpen(true);
  }

  async function saveArticle() {
    if (!title.trim() || !summary.trim() || !content.trim()) {
      setError("Headline, summary, and full article body are required.");
      return;
    }
    setBusy(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const saved = await repo.upsertNewsArticle({
        id: editingArticle?.id,
        title: title.trim(),
        subtitle: subtitle.trim(),
        category,
        author: author.trim() || "Veldt Editorial Desk",
        read_time: readTime.trim() || "3 min read",
        summary: summary.trim(),
        content: content.trim(),
        tags,
        featured,
        published_at: editingArticle?.published_at ?? new Date().toISOString(),
      });
      await queryClient.invalidateQueries({ queryKey: qk.news });
      setEditorOpen(false);
      setSuccessMsg(
        editingArticle ? `Updated article "${saved.title}".` : `Published new dispatch "${saved.title}".`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save article.");
    } finally {
      setBusy(false);
    }
  }

  async function toggleFeatured(art: NewsArticle) {
    setError(null);
    try {
      await repo.upsertNewsArticle({
        ...art,
        featured: !art.featured,
      });
      await queryClient.invalidateQueries({ queryKey: qk.news });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update featured state.");
    }
  }

  async function confirmDelete() {
    if (!deletingArticle) return;
    setBusy(true);
    setError(null);
    try {
      await repo.deleteNewsArticle(deletingArticle.id);
      await queryClient.invalidateQueries({ queryKey: qk.news });
      setSuccessMsg(`Deleted dispatch "${deletingArticle.title}".`);
      setDeletingArticle(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete article.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AdminPage
      title="News & Editorial"
      sub="Write, edit, feature, or remove water polo news dispatches. Published articles appear immediately on the public News archive and Homepage Latest News."
      action={
        <Button onClick={openNew} className="gap-1.5 bg-mint-400 font-bold text-navy-950 hover:bg-mint-300">
          <Plus className="h-4 w-4" /> New Article
        </Button>
      }
    >
      {error && <p className="mb-4 text-sm text-red-300">{error}</p>}
      {successMsg && (
        <p className="mb-4 text-xs text-emerald-300 font-medium bg-emerald-950/40 border border-emerald-500/30 p-2.5 rounded-lg">
          {successMsg}
        </p>
      )}

      {isLoading ? (
        <LoadingState />
      ) : !articles || articles.length === 0 ? (
        <EmptyState dark title="No news dispatches published yet" hint="Click New Article to publish your first tournament wrap or match report." />
      ) : (
        <DarkTable headers={["Headline", "Category", "Published", "Featured", "Actions"]} caption="Published articles">
          {articles.map((art) => (
            <tr key={art.id} className="border-t border-white/5 text-white">
              <Td className="max-w-md">
                <div className="font-semibold text-white leading-snug">{art.title}</div>
                <div className="text-xs text-white/60 line-clamp-1 mt-0.5">{art.summary}</div>
              </Td>
              <Td className="whitespace-nowrap text-xs text-mint-300 font-medium">{art.category}</Td>
              <Td mono className="whitespace-nowrap text-xs text-white/70">
                {new Date(art.published_at).toLocaleDateString("en-ZA", { day: "2-digit", month: "short", year: "numeric" })}
              </Td>
              <Td>
                <button
                  type="button"
                  onClick={() => void toggleFeatured(art)}
                  className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-semibold transition-colors ${
                    art.featured
                      ? "bg-mint-400/20 text-mint-300 border border-mint-400/30"
                      : "bg-white/5 text-white/50 hover:text-white"
                  }`}
                >
                  <Star className={`h-3 w-3 ${art.featured ? "fill-mint-400 text-mint-400" : ""}`} />
                  {art.featured ? "Featured" : "Standard"}
                </button>
              </Td>
              <Td className="text-right">
                <div className="flex items-center justify-end gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-mint-500/30 bg-mint-500/10 text-mint-300 hover:bg-mint-500/20 text-xs font-semibold gap-1"
                    onClick={() => openEdit(art)}
                  >
                    <Pencil className="h-3 w-3" /> Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-label={`Delete ${art.title}`}
                    className="border-red-500/30 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:text-red-200 text-xs px-2.5"
                    onClick={() => setDeletingArticle(art)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </Td>
            </tr>
          ))}
        </DarkTable>
      )}

      {/* Article Composer Modal */}
      <Dialog open={editorOpen} onOpenChange={(open) => !open && setEditorOpen(false)}>
        <DialogContent className="border border-white/10 bg-navy-950 text-white sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-white text-lg">
              {editingArticle ? "Edit News Article" : "Publish New Dispatch"}
            </DialogTitle>
            <DialogDescription className="text-white/60 text-xs">
              Updates sync immediately to the public News page and Homepage highlights.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <DarkField label="Headline">
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. SACS Clinch Dramatic Final in Cape Town"
                className={inputCls}
              />
            </DarkField>

            <DarkField label="Subtitle / Standfirst">
              <Input
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Short supporting deck beneath the headline"
                className={inputCls}
              />
            </DarkField>

            <div className="grid gap-3 sm:grid-cols-3">
              <DarkField label="Category">
                <Select value={category} onValueChange={(v) => setCategory(v as NewsArticle["category"])}>
                  <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                  <SelectContent className="border-white/20 bg-forest-950 text-white">
                    {NEWS_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </DarkField>
              <DarkField label="Author">
                <Input value={author} onChange={(e) => setAuthor(e.target.value)} className={inputCls} />
              </DarkField>
              <DarkField label="Read Time">
                <Input value={readTime} onChange={(e) => setReadTime(e.target.value)} placeholder="3 min read" className={inputCls} />
              </DarkField>
            </div>

            <DarkField label="Card Summary (2-3 sentences)">
              <Textarea
                rows={2}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Concise preview shown on article cards..."
                className={inputCls + " min-h-[68px]"}
              />
            </DarkField>

            <DarkField label="Full Article Body">
              <Textarea
                rows={8}
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Write the full match report or tournament wrap..."
                className={inputCls + " min-h-[180px] leading-relaxed"}
              />
            </DarkField>

            <div className="grid gap-3 sm:grid-cols-[1fr_auto] items-end">
              <DarkField label="Tags (comma-separated)">
                <Input
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="SACS, Bishops, Western Cape"
                  className={inputCls}
                />
              </DarkField>
              <label className="flex items-center gap-2 rounded-md border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-white cursor-pointer">
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="accent-mint-400 h-4 w-4"
                />
                Feature on Newsroom
              </label>
            </div>

            {error && <p className="text-xs text-red-300">{error}</p>}
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" className={ghostBtnCls} onClick={() => setEditorOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button className="bg-mint-400 font-bold text-navy-950 hover:bg-mint-300" onClick={() => void saveArticle()} disabled={busy}>
              {busy ? "Saving…" : editingArticle ? "Save Article" : "Publish Article"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation modal */}
      {deletingArticle && (
        <Dialog open={!!deletingArticle} onOpenChange={(open) => !open && setDeletingArticle(null)}>
          <DialogContent className="border border-white/10 bg-navy-950 text-white sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-white text-lg">Delete News Article?</DialogTitle>
              <DialogDescription className="text-white/70 text-xs">
                Remove <span className="font-semibold text-white">{deletingArticle.title}</span> permanently from the newsroom?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="outline" className={ghostBtnCls} onClick={() => setDeletingArticle(null)} disabled={busy}>
                Cancel
              </Button>
              <Button className="bg-red-600 font-bold text-white hover:bg-red-500" onClick={() => void confirmDelete()} disabled={busy}>
                {busy ? "Deleting…" : "Delete Article"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </AdminPage>
  );
}
