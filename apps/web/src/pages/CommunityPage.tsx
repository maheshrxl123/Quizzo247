import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  MessageSquare,
  Plus,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import type { DiscussionCategory, ForumPost, ForumPostDetail } from '@quizom/shared';
import { apiRequest } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  EmptyState,
  Input,
  Modal,
  Select,
  Skeleton,
  Textarea,
  useToast,
} from '../components/ui';

const CATEGORIES: Array<{ value: DiscussionCategory; label: string }> = [
  { value: 'doubt', label: 'Doubt' },
  { value: 'strategy', label: 'Strategy' },
  { value: 'resources', label: 'Resources' },
  { value: 'exam_update', label: 'Exam Update' },
  { value: 'general', label: 'General' },
];

export function CommunityPage({ onRequireAuth }: { onRequireAuth: () => void }) {
  const { firebaseUser } = useAuth();
  const toast = useToast();
  const [posts, setPosts] = useState<ForumPost[]>([]);
  const [category, setCategory] = useState<'' | DiscussionCategory>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedPost, setSelectedPost] = useState<ForumPostDetail | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);

  const [askOpen, setAskOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newCategory, setNewCategory] = useState<DiscussionCategory>('doubt');
  const [creating, setCreating] = useState(false);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (category) params.set('category', category);
      if (search.trim()) params.set('search', search.trim());
      const qs = params.toString();
      const res = await apiRequest<{ posts: ForumPost[] }>(
        `/api/v1/community/posts${qs ? `?${qs}` : ''}`,
      );
      setPosts(res.posts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load community discussions.');
    } finally {
      setLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  async function openPost(postId: string) {
    try {
      const res = await apiRequest<{ post: ForumPostDetail }>(
        `/api/v1/community/posts/${encodeURIComponent(postId)}`,
      );
      setSelectedPost(res.post);
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not open thread.', 'error');
    }
  }

  async function handleCreatePost(e: FormEvent) {
    e.preventDefault();
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }
    setCreating(true);
    try {
      const res = await apiRequest<{ post: ForumPost }>('/api/v1/community/posts', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          body: newBody.trim(),
          category: newCategory,
        }),
      });
      setPosts((prev) => [res.post, ...prev]);
      setNewTitle('');
      setNewBody('');
      setAskOpen(false);
      toast.push('Discussion posted.', 'success');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not create post.', 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleReply(e: FormEvent) {
    e.preventDefault();
    if (!selectedPost) return;
    if (!firebaseUser) {
      toast.push('Sign in to reply.', 'warning');
      onRequireAuth();
      return;
    }
    setSubmittingReply(true);
    try {
      await apiRequest(`/api/v1/community/posts/${encodeURIComponent(selectedPost.id)}/replies`, {
        method: 'POST',
        body: JSON.stringify({ body: replyBody.trim() }),
      });
      setReplyBody('');
      toast.push('Reply posted.', 'success');
      await openPost(selectedPost.id);
      void loadPosts();
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not post reply.', 'error');
    } finally {
      setSubmittingReply(false);
    }
  }

  async function handleVote(postId: string, direction: 'up' | 'down') {
    if (!firebaseUser) {
      toast.push('Sign in to vote.', 'warning');
      onRequireAuth();
      return;
    }
    try {
      const res = await apiRequest<{
        upvotes: number;
        downvotes: number;
        userVote: 'up' | 'down' | null;
      }>(`/api/v1/community/posts/${encodeURIComponent(postId)}/vote`, {
        method: 'POST',
        body: JSON.stringify({ direction }),
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, upvotes: res.upvotes, downvotes: res.downvotes } : p,
        ),
      );
      if (selectedPost?.id === postId) {
        setSelectedPost((prev) =>
          prev ? { ...prev, upvotes: res.upvotes, downvotes: res.downvotes, userVote: res.userVote } : prev,
        );
      }
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not record vote.', 'error');
    }
  }

  async function handleReport(postId: string) {
    if (!firebaseUser) {
      toast.push('Sign in to report content.', 'warning');
      onRequireAuth();
      return;
    }
    try {
      await apiRequest(`/api/v1/community/posts/${encodeURIComponent(postId)}/report`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Flagged by student for moderator review' }),
      });
      toast.push('Reported for moderator review.', 'info');
    } catch (err) {
      toast.push(err instanceof Error ? err.message : 'Could not submit report.', 'error');
    }
  }

  if (selectedPost) {
    return (
      <div className="space-y-5">
        <Button
          variant="tertiary"
          size="sm"
          leftIcon={<ArrowLeft className="h-4 w-4" />}
          onClick={() => setSelectedPost(null)}
        >
          Back to Community Feed
        </Button>

        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge label={selectedPost.category} tone="info" />
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {selectedPost.authorName} • {new Date(selectedPost.createdAt).toLocaleDateString()}
              </span>
            </div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {selectedPost.title}
            </h1>
            <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">
              {selectedPost.body}
            </p>
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Button
                variant={selectedPost.userVote === 'up' ? 'primary' : 'secondary'}
                size="sm"
                leftIcon={<ThumbsUp className="h-3.5 w-3.5" />}
                onClick={() => void handleVote(selectedPost.id, 'up')}
              >
                {selectedPost.upvotes}
              </Button>
              <Button
                variant={selectedPost.userVote === 'down' ? 'destructive' : 'secondary'}
                size="sm"
                leftIcon={<ThumbsDown className="h-3.5 w-3.5" />}
                onClick={() => void handleVote(selectedPost.id, 'down')}
              >
                {selectedPost.downvotes}
              </Button>
              <Button
                variant="tertiary"
                size="sm"
                leftIcon={<Flag className="h-3.5 w-3.5" />}
                onClick={() => void handleReport(selectedPost.id)}
                className="ml-auto"
              >
                Report
              </Button>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Replies ({selectedPost.replies.length})
          </h2>
          {selectedPost.replies.length === 0 ? (
            <EmptyState
              title="No replies yet"
              description="Be the first to help answer this question."
            />
          ) : (
            selectedPost.replies.map((reply) => (
              <Card key={reply.id}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {reply.authorName}
                    </span>
                    <div className="flex items-center gap-2">
                      {reply.isAccepted && (
                        <Badge
                          label="Accepted Answer"
                          tone="success"
                          icon={<CheckCircle2 className="h-3 w-3" />}
                        />
                      )}
                      <span className="text-slate-400">
                        {new Date(reply.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">
                    {reply.body}
                  </p>
                </CardContent>
              </Card>
            ))
          )}
        </div>

        <Card>
          <CardContent className="p-4">
            <form onSubmit={handleReply} className="space-y-3">
              <Textarea
                label="Add a reply"
                rows={3}
                required
                minLength={2}
                placeholder="Share a clear explanation or tip..."
                value={replyBody}
                onChange={(e) => setReplyBody(e.target.value)}
              />
              <Button type="submit" variant="primary" size="sm" loading={submittingReply}>
                Post Reply
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Community
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Ask doubts, share preparation strategies, and learn with fellow aspirants.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => {
            if (!firebaseUser) {
              toast.push('Sign in to ask a doubt.', 'warning');
              onRequireAuth();
              return;
            }
            setAskOpen(true);
          }}
        >
          Ask a Doubt
        </Button>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Input
              label="Search discussions"
              placeholder="Search topics, exams, or questions..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select
            label="Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as '' | DiscussionCategory)}
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {error && (
        <Alert tone="warning" title="Could not load discussions">
          {error}
        </Alert>
      )}

      {loading ? (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : posts.length === 0 ? (
        <EmptyState
          icon={<MessageSquare className="h-5 w-5" />}
          title="No discussions found"
          description="Try a different search term or start a new discussion thread."
        />
      ) : (
        <div className="space-y-3">
          {posts.map((post) => (
            <Card key={post.id} className="transition hover:border-brand-300 dark:hover:border-brand-700">
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge label={post.category} tone="info" />
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {post.authorName}
                    </span>
                  </div>
                  <span className="text-xs text-slate-400">
                    {new Date(post.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => void openPost(post.id)}
                  className="block text-left"
                >
                  <h2 className="text-base font-semibold text-slate-900 hover:text-brand-600 dark:text-white dark:hover:text-brand-300">
                    {post.title}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
                    {post.body}
                  </p>
                </button>
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<ThumbsUp className="h-3.5 w-3.5" />}
                    onClick={() => void handleVote(post.id, 'up')}
                  >
                    {post.upvotes}
                  </Button>
                  <Button
                    variant="tertiary"
                    size="sm"
                    leftIcon={<MessageSquare className="h-3.5 w-3.5" />}
                    onClick={() => void openPost(post.id)}
                  >
                    {post.replyCount} repl{post.replyCount === 1 ? 'y' : 'ies'}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={askOpen}
        onClose={() => setAskOpen(false)}
        title="Ask a Doubt"
        description="Post a clear question for other aspirants to help solve."
      >
        <form onSubmit={handleCreatePost} className="space-y-4">
          <Input
            label="Title"
            required
            minLength={5}
            maxLength={160}
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="How to solve successive percentage questions faster?"
          />
          <Select
            label="Category"
            value={newCategory}
            onChange={(e) => setNewCategory(e.target.value as DiscussionCategory)}
          >
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
          <Textarea
            label="Details"
            required
            minLength={10}
            maxLength={2000}
            rows={4}
            value={newBody}
            onChange={(e) => setNewBody(e.target.value)}
            placeholder="Explain where you are stuck or what you have tried so far..."
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAskOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={creating}>
              Post Question
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
