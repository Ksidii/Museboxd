"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

interface ProfileComment {
    id: string;
    content: string;
    created_at: string;
    author_id: string;
    author: {
        username: string;
        avatar_url: string | null;
    } | null;
}

interface ProfileCommentsProps {
    profileId: string;
}

export default function ProfileComments({ profileId }: ProfileCommentsProps) {
    const [comments, setComments] = useState<ProfileComment[]>([]);
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const [newComment, setNewComment] = useState("");
    const [submitting, setSubmitting] = useState(false);

    const loadComments = async () => {
    const { data, error } = await supabase
      .from("profile_comments")
      .select(`
        id,
        content,
        created_at,
        author_id,
        author:profiles!profile_comments_author_id_fkey(username, avatar_url)
      `)
      .eq("profile_id", profileId)
      .order("created_at", { ascending: false });

      if (error) console.error("Failed to load comments:", error);

    setComments((data as unknown as ProfileComment[]) ?? []);
  };

  useEffect(() => {
    let cancelled = false;

    async function init() {
      const [{ data: { user } }, { data: commentsData }] = await Promise.all([
        supabase.auth.getUser(),
        supabase
          .from("profile_comments")
          .select(`
            id,
            content,
            created_at,
            author_id,
            author:profiles!profile_comments_author_id_fkey(username, avatar_url)
          `)
          .eq("profile_id", profileId)
          .order("created_at", { ascending: false }),
      ]);

      if (cancelled) return;
      setCurrentUserId(user?.id ?? null);
      setComments((commentsData as unknown as ProfileComment[]) ?? []);
    }

    init();

    return () => {
      cancelled = true;
    };
  }, [profileId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newComment.trim();
    if (!currentUserId || !trimmed || submitting) return;

    setSubmitting(true);
    const { error } = await supabase.from("profile_comments").insert({
      profile_id: profileId,
      author_id: currentUserId,
      content: trimmed,
    });

    if (error) {
        console.error("Failed to post a comment:", error);
    } else {
      setNewComment("");
      await loadComments();
    }
    setSubmitting(false);
  };

  const handleDelete = async (commentId: string) => {
    const { error } = await supabase
      .from("profile_comments")
      .delete()
      .eq("id", commentId);

    if (!error) {
      setComments((prev) => prev.filter((c) => c.id !== commentId));
    }
  };

  return (
    <div className="flex flex-col w-full">
      <div className="w-full mb-4">
        <h2 className="font-orbitron font-bold text-[16px] text-text uppercase mb-1">
          COMMENTS ({comments.length})
        </h2>
        <div className="w-full h-px bg-text/50"></div>
      </div>

      {currentUserId ? (
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 mb-6">
          <textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Leave a comment on this profile..."
            rows={3}
            maxLength={500}
            className="w-full bg-transparent border border-effect/50 focus:border-effect rounded-sm p-3 font-orbit text-[14px] text-text placeholder:text-text/40 focus:outline-none resize-none"
          />
          <button
            type="submit"
            disabled={submitting || !newComment.trim()}
            className="self-end h-10 px-6 bg-effect hover:bg-effect/80 disabled:bg-brand/50 disabled:cursor-not-allowed text-white font-orbitron font-bold text-[13px] uppercase rounded-sm transition-all cursor-pointer"
          >
            {submitting ? "Posting..." : "Post Comment"}
          </button>
        </form>
      ) : (
        <p className="font-orbit text-[13px] text-text/60 mb-6">
          <Link href="/login" className="underline underline-offset-4 hover:text-effect transition-colors">
            Log in
          </Link>{" "}
          to leave a comment.
        </p>
      )}

      {comments.length > 0 ? (
        <div className="flex flex-col gap-3">
          {comments.map((comment) => {
            const authorName = comment.author?.username || "Unknown User";
            const date = new Date(comment.created_at);
            const formattedDate = `${date.getDate().toString().padStart(2, "0")}.${(date.getMonth() + 1)
              .toString()
              .padStart(2, "0")}.${date.getFullYear()}`;
            const canDelete = currentUserId === comment.author_id || currentUserId === profileId;

            return (
              <div
                key={comment.id}
                className="flex gap-3 p-4 bg-effect/5 border border-effect/30"
              >
                <Link
                  href={`/profile/${authorName}`}
                  className="relative w-10 h-10 rounded-full overflow-hidden border border-effect/50 shrink-0"
                >
                  <Image
                    src={comment.author?.avatar_url || "/avatar.jpg"}
                    alt={authorName}
                    fill
                    className="object-cover"
                  />
                </Link>

                <div className="flex flex-col grow min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <Link
                        href={`/profile/${authorName}`}
                        className="font-orbitron font-bold text-[13px] text-text hover:text-effect transition-colors truncate"
                      >
                        {authorName}
                      </Link>
                      <span className="font-orbit text-[11px] text-text/50 shrink-0">
                        {formattedDate}
                      </span>
                    </div>

                    {canDelete && (
                      <button
                        onClick={() => handleDelete(comment.id)}
                        className="font-orbit text-[11px] text-text/50 hover:text-red-400 transition-colors cursor-pointer shrink-0"
                      >
                        Delete
                      </button>
                    )}
                  </div>

                  <p className="font-orbit text-[14px] text-text/90 whitespace-pre-wrap wrap-break-word">
                    {comment.content}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="font-orbit text-[12px] text-text/50">No comments yet.</p>
      )}
    </div>
  );
}