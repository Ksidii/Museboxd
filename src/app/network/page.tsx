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

interface RecommendedArtist {
  id: string;
  name: string;
  picture: string;
}

interface RecommendedAlbum {
  id: string;
  title: string;
  artist: string;
  cover: string;
}

interface RecommendationSeed {
  title: string;
  artist: string;
}

interface RecommendationContext {
  topAlbums: RecommendationSeed[];
  topTracks: RecommendationSeed[];
}

interface RecommendationsPayload {
  artists: RecommendedArtist[];
  albums: RecommendedAlbum[];
}

type NetworkTab = "feed" | "recommendations";

export default function NetworkPage() {
  const [activeTab, setActiveTab] = useState<NetworkTab>("feed");
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [friendReviews, setFriendReviews] = useState<FriendReview[]>([]);
  const [recommendations, setRecommendations] = useState<RecommendationsPayload | null>(null);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [recContext, setRecContext] = useState<RecommendationContext>({
  topAlbums: [],
  topTracks: [],
});

  useEffect(() => {
    async function loadNetwork() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setLoading(false);
        return;
      }

      setCurrentUserId(user.id);

      const { data: followRows } = await supabase
        .from("follows")
        .select("following_id")
        .eq("follower_id", user.id);

      const followingIds = (followRows ?? []).map((row) => row.following_id);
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

  const loadRecommendations = async () => {
    if (!currentUserId || recommendations || loadingRecs) return;
    setLoadingRecs(true);

    const { data: userReviews } = await supabase
      .from("reviews")
      .select("item_id, item_type, item_title, item_artist, rating")
      .eq("user_id", currentUserId)
      .order("rating", { ascending: false });

    const reviewsList = userReviews ?? [];
    const highRated = reviewsList.filter((review) => review.rating >= 4);

    const topAlbums = highRated
      .filter((review) => review.item_type === "album")
      .slice(0, 3)
      .map((review) => ({ title: review.item_title, artist: review.item_artist }));

    const topTracks = highRated
      .filter((review) => review.item_type === "song")
      .slice(0, 2)
      .map((review) => ({ title: review.item_title, artist: review.item_artist }));

    setRecContext({ topAlbums, topTracks });

    const artistScores = highRated.reduce<Record<string, number>>((acc, review) => {
      acc[review.item_artist] = (acc[review.item_artist] ?? 0) + review.rating;
      return acc;
    }, {});

    const topArtists = Object.entries(artistScores)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([artistName]) => artistName);

    if (topArtists.length === 0) {
      setRecommendations({ artists: [], albums: [] });
      setLoadingRecs(false);
      return;
    }

    const reviewedArtists = Array.from(
      new Set(reviewsList.map((review) => review.item_artist))
    ).join(",");
    const reviewedIds = reviewsList.map((review) => review.item_id).join(",");
    const params = new URLSearchParams({
      userId: currentUserId,
      artists: topArtists.join(","),
      exclude: reviewedIds,
      excludeArtists: reviewedArtists,
    });

    const response = await fetch(`/api/recommendations?${params.toString()}`);
    if (response.ok) {
      const payload = (await response.json()) as RecommendationsPayload;
      setRecommendations(payload);
    }

    setLoadingRecs(false);
  };

  const handleTabClick = (tab: NetworkTab) => {
    setActiveTab(tab);
    if (tab === "recommendations") {
      loadRecommendations();
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-[60vh]">
        <p className="font-orbit text-[16px] text-text/70">Loading...</p>
      </div>
    );
  }

  if (!currentUserId) {
    return (
      <div className="flex flex-col justify-center items-center h-[60vh] px-4 text-center">
        <p className="font-orbit text-[18px] text-text">
          <Link href="/register" className="underline underline-offset-4 hover:text-effect transition-colors">
            Sign in
          </Link>
          {" / "}
          <Link href="/login" className="underline underline-offset-4 hover:text-effect transition-colors">
            Log in
          </Link>
          {" "}to start expanding your network.
        </p>
      </div>
    );
  }

  const hasAnyRecommendations =
    recommendations &&
    (recommendations.artists.length > 0 ||
      recommendations.albums.length > 0);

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
                  className="flex items-center gap-3 px-4 py-3 hover:bg-effect/15 transition-colors border-b border-effect/20 last:border-0"
                >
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
              { id: "recommendations", label: "Recommendations" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => handleTabClick(tab.id)}
              className={`font-orbitron font-bold text-[14px] md:text-[16px] uppercase py-3 border-b-2 transition-colors cursor-pointer ${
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

       {activeTab === "recommendations" && (
          <div className="flex flex-col gap-10">
            {loadingRecs ? (
              <p className="font-orbit text-[14px] text-text/60">Finding music based on your taste...</p>
            ) : !hasAnyRecommendations ? (
              <p className="font-orbit text-[14px] text-text/60">
                Rate some songs or albums with 4 or 5 stars first so we can generate recommendations for you.
              </p>
            ) : (
              <>
                {recommendations.artists.length > 0 && (
                  <section className="flex flex-col gap-4">
                    <div>
                      <h2 className="font-orbitron font-bold text-[16px] text-text uppercase mb-1">
                        RECOMMENDED ARTISTS
                      </h2>
                      <div className="w-full h-px bg-text/50"></div>
                    </div>

                    <p className="font-orbit text-[14px] text-text/80 leading-relaxed">
                      You gave high ratings to{" "}
                      {recContext.topTracks.length > 0 && (
                        <>
                          tracks like{" "}
                          <span className="text-effect">
                            {recContext.topTracks
                              .map((track) => `"${track.title}" by ${track.artist}`)
                              .join(", ")}
                          </span>
                        </>
                      )}
                      {recContext.topTracks.length > 0 && recContext.topAlbums.length > 0 && " and "}
                      {recContext.topAlbums.length > 0 && (
                        <>
                          albums like{" "}
                          <span className="text-effect">
                            {recContext.topAlbums
                              .slice(0, 2)
                              .map((album) => `"${album.title}" by ${album.artist}`)
                              .join(", ")}
                          </span>
                        </>
                      )}
                      . Based on your taste, we suggest checking out these artists:
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
                      {recommendations.artists.map((artist) => (
                        <Link key={artist.id} href={`/artists/${artist.id}`} className="flex flex-col group">
                          <div className="relative w-full aspect-square border border-effect/50 group-hover:border-effect group-hover:shadow-md group-hover:shadow-effect/40 transition-all mb-2 overflow-hidden">
                            <Image src={artist.picture} alt={artist.name} fill unoptimized className="object-cover" />
                          </div>
                          <p className="font-orbit text-text group-hover:text-effect transition-colors text-[14px] text-center truncate">
                            {artist.name}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {recommendations.albums.length > 0 && (
                  <section className="flex flex-col gap-4">
                    <div>
                      <h2 className="font-orbitron font-bold text-[16px] text-text uppercase mb-1">
                        RECOMMENDED ALBUMS
                      </h2>
                      <div className="w-full h-px bg-text/50"></div>
                    </div>

                    <p className="font-orbit text-[14px] text-text/80 leading-relaxed">
                      {recContext.topAlbums.length > 0 ? (
                        <>
                          You gave high ratings to albums like{" "}
                          <span className="text-effect">
                            {recContext.topAlbums
                              .map((album) => `"${album.title}"`)
                              .join(", ")}
                          </span>
                          . Based on them, we recommend checking out:
                        </>
                      ) : (
                        "Based on your highest-rated artists, here are some albums you might enjoy:"
                      )}
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
                      {recommendations.albums.map((album) => (
                        <Link key={album.id} href={`/albums/${album.id}`} className="flex flex-col group">
                          <div className="relative w-full aspect-square border border-effect/50 group-hover:border-effect group-hover:shadow-md group-hover:shadow-effect/40 transition-all mb-2 overflow-hidden">
                            <Image src={album.cover} alt={album.title} fill unoptimized className="object-cover" />
                          </div>
                          <p className="font-orbit text-text group-hover:text-effect transition-colors text-[14px] text-center line-clamp-1">
                            {album.title}
                          </p>
                          <p className="font-orbit text-text/60 text-[12px] text-center truncate">
                            {album.artist}
                          </p>
                        </Link>
                      ))}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
    

    