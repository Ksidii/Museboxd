"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { supabase } from "@/lib/supabase";
import StarRating from "@/components/StarRating";

interface UserSummary {
  id: string;
  username: string;
  avatar_url: string | null;
}

interface FriendReview {
  id: string;
  item_id: string;
  item_type: "song" | "album";
  rating: number;
  review_text: string | null;
  item_title: string;
  item_artist: string;
  item_cover: string | null;
  item_album: string | null;
  profiles: {
    username: string;
    avatar_url: string | null;
  } | null;
}

type NetworkTab = "feed" | "following" | "followers";

export default function NetworkPage() {
  const [activeTab, setActiveTab] = useState<NetworkTab>("feed");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [following, setFollowing] = useState<UserSummary[]>([]);
  const [followers, setFollowers] = useState<UserSummary[]>([]);
  const [friendReviews, setFriendReviews] = useState<FriendReview[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadNetwork() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      setCurrentUserId(user.id);

      const [followingRes, followersRes] = await Promise.all([
        supabase
        .from("follows")
        .select("following:profiles!follows_following_id_fkey(id, username, avatar_url)")
        .eq("follower_id", user.id),
        supabase
        .from("follows")
        .select("follower:profiles!follows_follower_id_fkey(id, username, avatar_url)")
        .eq("following_id", user.id)
      ]);

      const followingUsers = (followingRes.data ?? [])
        .map((row) => (row as unknown as { following: UserSummary }).following)
        .filter(Boolean);

      const followerUsers = (followersRes.data ?? [])
        .map((row) => (row as unknown as { follower: UserSummary }).follower)
        .filter(Boolean);

      setFollowing(followingUsers);
      setFollowers(followerUsers);

      const followingIds = followingUsers.map((u) => u.id);
      if (followingIds.length > 0) {
        const { data: reviews } = await supabase
          .from("reviews")
          .select(
            "id, item_id, item_type, rating, review_text, item_title, item_artist, item_cover, item_album, profiles(username, avatar_url)"
          )
          .in("user_id", followingIds)
          .order("created_at", { ascending: false })
          .limit(20);

        setFriendReviews((reviews as unknown as FriendReview[]) ?? []);
      }

      setLoading(false);
    }

    loadNetwork();
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    const timer = setTimeout(async () => {
      const { data: matchedUsers } = await supabase
        .from("profiles")
        .select("id, username, avatar_url")
        .ilike("username", `%${trimmed}%`)
        .limit(8);

        setSearchResults((matchedUsers as UserSummary[]) ?? []);
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  if (loading) {
    return (
      <div className="flex justify-center flex-col gap-4 items-center h-[60vh]">
        <p className="font-orbit text-[16px] text-text/70">Loading...</p>
      </div>
    );
  }

  if (!currentUserId) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <p className="font-orbit text-[16px] text-text/70">You must be logged in to view your network.</p>
        <Link href="/login" className="px-6 py-3 bg-mark hover:bg-effect text-white font-orbitron font-bold text-[14px] uppercase rounded-sm">
        Log In
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col items-center pt-10 pb-20 px-4 min-h-screen">
      <div className="w-full max-w-266.25 flex flex-col gap-8">
        <h1 className="font-orbitron font-bold text-[28px] md:text-[36px] text-text uppercase">
          Network
        </h1>

        <div className="flex flex-col gap-3">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              const nextQuery = e.target.value;
              setSearchQuery(nextQuery);
              if (nextQuery.trim().length < 2) {
                setSearchResults([]);
              }
            }}
            placeholder="Search users by username..."
            className="w-full md:max-w-md bg-transparent border border-effect/50 focus:border-effect rounded-sm px-4 py-3 font-orbit text-text placeholder:text-text/40 focus:outline-none"
          />

          {searchResults.length > 0 && (
            <div className="w-full md:max-w-md bg-brand border border-effect/50 flex flex-col">
              {searchResults.map((matchedUser) => (
                <Link
                  key={matchedUser.id}
                  href={`/profile/${matchedUser.username}`}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-effect/15 transition-colors border-b border-effect/20 last:border-0">
                    <div className="relative w-8 h-8 rounded-full overflow-hidden border border-effect/40 shrink-0">
                    <Image src={matchedUser.avatar_url || "/avatar.jpg"} alt={matchedUser.username} fill className="object-cover" />
                    </div>
                    <span className="font-orbit text-[14px] text-text">{matchedUser.username}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="flex border-b border-text/30 gap-8 overflow-x-auto">
        {(
          [
            { id: "feed", label: "Friends Feed" },
            { id: "following", label: `Following (${following.length})` },
            { id: "followers", label: `Followers (${followers.length})` }
          ] as const
        ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`font-orbitron font-bold text-[14px] md:text-[16px] uppercase py-3 border-b-2 transition-colors ${
                activeTab === tab.id 
                ? "border-effect text-effect" 
                : "border-transparent text-text/70 hover:text-text/90"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === "feed" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {friendReviews.length > 0 ? (
            friendReviews.map((review) => {
              const authorName = review.profiles?.username || "Unknown User";
              const itemHref = review.item_type === "album" ? `/albums/${review.item_id}` : `/songs/${review.item_id}`;
              return (
                <div key={review.id} className="w-full bg-[#E5F4FA] text-brand relative border border-effect p-3 flex gap-3 h-28">
                    <Link href={itemHref} className="relative w-20 h-20 shrink-0 border border-brand/20">
                      <Image src={review.item_cover || "/hero-image.jpg"} alt={review.item_title} fill className="object-cover" />
                    </Link>
                    <div className="flex flex-col justify-between grow min-w-0">
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <Link href={itemHref} className="font-orbitron font-bold text-[14px] underline decoration-brand underline-offset-2 truncate block hover:text-mark">
                            {review.item_title}
                          </Link>
                          <p className="font-orbit text-[10px] truncate">
                            {review.item_type === "song" && review.item_album ? `from ${review.item_album}` : "Album"}
                          </p>
                        </div>
                        <p className="font-orbit text-[10px] text-right shrink-0 max-w-25 truncate">
                          by {review.item_artist}
                        </p>
                      </div>

                      {review.review_text && (
                        <p className="font-orbitron text-[13px] text-center italic mt-1 truncate">
                          &quot;{review.review_text}&quot;
                        </p>
                      )}

                      <div className="flex justify-between items-end mt-auto">
                        <Link href={`/profile/${authorName}`} className="flex items-center gap-1 hover:text-mark">
                          <div className="relative w-4 h-4 rounded-full overflow-hidden">
                            <Image src={review.profiles?.avatar_url || "/avatar.jpg"} alt={authorName} fill className="object-cover" />
                          </div>
                          <span className="font-orbitron font-semibold text-[10px]">{authorName}</span>
                        </Link>
                        <StarRating rating={review.rating} />
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="font-orbit text-[14px] text-text/60">
                No reviews from followed users yet. Use the search bar above to find people.
              </p>
            )}
          </div>
        )}

        {activeTab === "following" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {following.length > 0 ? (
              following.map((followedUser) => (
                <Link
                  key={followedUser.id}
                  href={`/profile/${followedUser.username}`}
                  className="flex items-center gap-4 p-4 bg-effect/5 border border-effect/30 hover:border-effect transition-colors"
                >
                  <div className="relative w-12 h-12 rounded-full overflow-hidden border border-effect shrink-0">
                    <Image src={followedUser.avatar_url || "/avatar.jpg"} alt={followedUser.username} fill className="object-cover" />
                  </div>
                  <span className="font-orbitron font-bold text-[15px] text-text truncate">{followedUser.username}</span>
                </Link>
              ))
            ) : (
              <p className="font-orbit text-[14px] text-text/60">You are not following anyone yet.</p>
            )}
          </div>
        )}

        {activeTab === "followers" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {followers.length > 0 ? (
              followers.map((followerUser) => (
                <Link
                  key={followerUser.id}
                  href={`/profile/${followerUser.username}`}
                  className="flex items-center gap-4 p-4 bg-effect/5 border border-effect/30 hover:border-effect transition-colors"
                >
                  <div className="relative w-12 h-12 rounded-full overflow-hidden border border-effect shrink-0">
                    <Image src={followerUser.avatar_url || "/avatar.jpg"} alt={followerUser.username} fill className="object-cover" />
                  </div>
                  <span className="font-orbitron font-bold text-[15px] text-text truncate">{followerUser.username}</span>
                </Link>
              ))
            ) : (
              <p className="font-orbit text-[14px] text-text/60">No followers yet.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
    

    