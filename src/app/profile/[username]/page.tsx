"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

interface PublicProfile {
  id: string;
  username: string;
  avatar_url: string | null;
  created_at: string;
}

interface ProfileReview {
  id: string;
  item_id: string;
  item_type: "song" | "album";
  rating: number;
  review_text: string | null;
  item_title: string;
  item_artist: string;
  item_cover: string | null;
  item_album: string | null;
  created_at: string;
}

const StarRating = ({ rating }: { rating: number }) => (
  <div className="flex gap-1 text-effect">
    {[...Array(5)].map((_, i) => (
      <svg
        key={i}
        xmlns="http://www.w3.org/2000/svg"
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill={i < rating ? "currentColor" : "transparent"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon>
      </svg>
    ))}
  </div>
);

export default function PublicProfilePage() {
  const params = useParams<{ username: string }>();
  const targetUsername = decodeURIComponent(params.username);

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [reviews, setReviews] = useState<ProfileReview[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isFollowing, setIsFollowing] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [followBusy, setFollowBusy] = useState(false);

  useEffect(() => {
    async function loadPublicProfile() {
      const { data: { user } } = await supabase.auth.getUser();
      setCurrentUserId(user?.id ?? null);

      const { data: foundProfile } = await supabase
        .from("profiles")
        .select("id, username, avatar_url, created_at")
        .eq("username", targetUsername)
        .single();

      if (!foundProfile) {
        setLoading(false);
        return;
      }

      setProfile(foundProfile);

      const [reviewsRes, followersRes, followingRes] = await Promise.all([
        supabase
          .from("reviews")
          .select("*")
          .eq("user_id", foundProfile.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("follows")
          .select("follower_id", { count: "exact", head: true })
          .eq("following_id", foundProfile.id),
        supabase
          .from("follows")
          .select("following_id", { count: "exact", head: true })
          .eq("follower_id", foundProfile.id),
      ]);

      setReviews((reviewsRes.data as ProfileReview[]) ?? []);
      setFollowersCount(followersRes.count ?? 0);
      setFollowingCount(followingRes.count ?? 0);

      if (user && user.id !== foundProfile.id) {
        const { data: followRow } = await supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", user.id)
          .eq("following_id", foundProfile.id)
          .maybeSingle();

        setIsFollowing(Boolean(followRow));
      }

      setLoading(false);
    }

    loadPublicProfile();
  }, [targetUsername]);

  const toggleFollow = async () => {
    if (!currentUserId || !profile || followBusy) return;
    setFollowBusy(true);

    if (isFollowing) {
      const { error } = await supabase
        .from("follows")
        .delete()
        .eq("follower_id", currentUserId)
        .eq("following_id", profile.id);

      if (!error) {
        setIsFollowing(false);
        setFollowersCount((prev) => prev - 1);
      }
    } else {
      const { error } = await supabase
        .from("follows")
        .insert({ follower_id: currentUserId, following_id: profile.id });

      if (!error) {
        setIsFollowing(true);
        setFollowersCount((prev) => prev + 1);
      }
    }

    setFollowBusy(false);
  };

  if (loading) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center font-orbit text-text">
        Loading profile...
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="w-full min-h-screen flex items-center justify-center font-orbit text-text">
        User not found.
      </div>
    );
  }

  const joined = new Date(profile.created_at);
  const joinDate = `${joined.getDate().toString().padStart(2, "0")}.${(joined.getMonth() + 1).toString().padStart(2, "0")}.${joined.getFullYear()}`;
  const avatarSrc = profile.avatar_url || "/avatar.jpg";

  const songReviews = reviews.filter((r) => r.item_type === "song");
  const albumReviews = reviews.filter((r) => r.item_type === "album");

  const topAlbums = [...albumReviews].sort((a, b) => b.rating - a.rating).slice(0, 5);
  const topTracks = [...songReviews].sort((a, b) => b.rating - a.rating).slice(0, 10);

  const artistStats = reviews
    .filter((r) => r.rating >= 4)
    .reduce<Record<string, { name: string; count: number; totalScore: number; cover: string }>>(
      (acc, review) => {
        const artistName = review.item_artist;
        if (!acc[artistName]) {
          acc[artistName] = {
            name: artistName,
            count: 0,
            totalScore: 0,
            cover: review.item_cover || "/hero-image.jpg",
          };
        }
        acc[artistName].count += 1;
        acc[artistName].totalScore += review.rating;
        return acc;
      },
      {}
    );

  const topArtists = Object.values(artistStats)
    .sort((a, b) => b.count - a.count || b.totalScore - a.totalScore)
    .slice(0, 5);

  const isOwnProfile = currentUserId === profile.id;

  return (
    <div className="w-full flex flex-col items-center pb-20">
      <div className="w-full max-w-360 flex flex-col items-center">
        <div className="w-full h-40 md:h-64 relative overflow-hidden">
          <Image src="/hero-image.jpg" alt="Profile Banner" fill className="object-cover" />
          <div className="absolute inset-0 bg-brand/30"></div>
        </div>

        <div className="w-full max-w-266.25 flex flex-wrap items-end justify-between gap-4 px-4 md:px-0 -mt-12 md:-mt-16 relative z-10 mb-12">
          <div className="flex items-end">
            <div className="w-24 h-24 md:w-32 md:h-32 rounded-full border-4 border-brand overflow-hidden relative bg-brand">
              <Image src={avatarSrc} alt={profile.username} fill className="object-cover" />
            </div>
            <div className="ml-5 pb-2">
              <h1 className="font-orbitron font-bold text-[24px] md:text-[32px] text-text leading-none">
                {profile.username}
              </h1>
              <p className="font-orbit text-[12px] md:text-[14px] text-text/70 mt-1">
                Joined: {joinDate} · {followersCount} Followers · {followingCount} Following
              </p>
            </div>
          </div>

          {currentUserId && !isOwnProfile && (
            <button
              onClick={toggleFollow}
              disabled={followBusy}
              className={`h-10 px-6 font-orbitron font-bold text-[13px] uppercase rounded-sm transition-all cursor-pointer mb-2 ${
                isFollowing
                  ? "bg-transparent border border-effect text-text hover:bg-effect/15"
                  : "bg-mark hover:bg-effect text-white"
              }`}
            >
              {isFollowing ? "Following" : "Follow"}
            </button>
          )}
        </div>
      </div>

      <div className="w-full max-w-266.25 flex flex-col gap-12 px-4 md:px-0">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="flex flex-col w-full">
            <div className="w-full mb-4">
              <h2 className="font-orbitron font-bold text-[16px] text-text uppercase mb-1">
                RECENTLY RATED SONGS
              </h2>
              <div className="w-full h-px bg-text/50"></div>
            </div>

            <div className="flex flex-col gap-3">
              {songReviews.length > 0 ? (
                songReviews.slice(0, 3).map((review) => (
                  <Link
                    key={review.id}
                    href={`/songs/${review.item_id}`}
                    className="w-full bg-[#E5F4FA] text-brand relative border border-effect p-3 flex gap-3 h-28 hover:brightness-95 transition-all"
                  >
                    <div className="relative w-20 h-20 shrink-0 border border-brand/20">
                      <Image src={review.item_cover || "/hero-image.jpg"} alt={review.item_title} fill className="object-cover" />
                    </div>
                    <div className="flex flex-col justify-between grow min-w-0">
                      <div className="flex justify-between items-start gap-2">
                        <div className="min-w-0">
                          <h3 className="font-orbitron font-bold text-[14px] underline decoration-brand underline-offset-2 truncate">
                            {review.item_title}
                          </h3>
                          {review.item_album && (
                            <p className="font-orbit text-[10px] truncate">from {review.item_album}</p>
                          )}
                        </div>
                        <p className="font-orbit text-[10px] text-right shrink-0 max-w-25 truncate">
                          by {review.item_artist}
                        </p>
                      </div>

                      {review.review_text && (
                        <p className="font-orbitron text-[14px] text-center italic mt-1 truncate">
                          &quot;{review.review_text}&quot;
                        </p>
                      )}

                      <div className="flex justify-between items-end mt-auto">
                        <div className="flex items-center gap-1">
                          <div className="relative w-4 h-4 rounded-full overflow-hidden">
                            <Image src={avatarSrc} alt={profile.username} fill className="object-cover" />
                          </div>
                          <span className="font-orbitron font-semibold text-[10px]">{profile.username}</span>
                        </div>
                        <StarRating rating={review.rating} />
                      </div>
                    </div>
                  </Link>
                ))
              ) : (
                <p className="font-orbit text-[12px] text-text/50">No songs rated yet.</p>
              )}
            </div>
          </div>

          <div className="flex flex-col w-full">
            <div className="w-full mb-4">
              <h2 className="font-orbitron font-bold text-[16px] text-text uppercase mb-1">
                RECENTLY RATED ALBUMS
              </h2>
              <div className="w-full h-px bg-text/50"></div>
            </div>

            <div className="flex flex-col gap-3">
              {albumReviews.length > 0 ? (
                albumReviews.slice(0, 3).map((review) => (
                  <Link
                    key={review.id}
                    href={`/albums/${review.item_id}`}
                    className="w-full bg-[#E5F4FA] text-brand relative border border-effect p-3 flex gap-3 h-28 hover:brightness-95 transition-all"
                  >
                    <div className="relative w-20 h-20 shrink-0 border border-brand/20">
                      <Image src={review.item_cover || "/hero-image.jpg"} alt={review.item_title} fill className="object-cover" />
                    </div>
                    <div className="flex flex-col justify-between grow min-w-0">
                      <div className="flex justify-between items-start gap-2">
                        <h3 className="font-orbitron font-bold text-[14px] underline decoration-brand underline-offset-2 truncate">
                          {review.item_title}
                        </h3>
                        <p className="font-orbit text-[10px] text-right shrink-0 max-w-25 truncate">
                          by {review.item_artist}
                        </p>
                      </div>

                      {review.review_text && (
                        <p className="font-orbitron text-[14px] text-center italic mt-1 truncate">
                          &quot;{review.review_text}&quot;
                        </p>
                      )}

                      <div className="flex justify-between items-end mt-auto">
                        <div className="flex items-center gap-1">
                          <div className="relative w-4 h-4 rounded-full overflow-hidden">
                            <Image src={avatarSrc} alt={profile.username} fill className="object-cover" />
                          </div>
                          <span className="font-orbitron font-semibold text-[10px]">{profile.username}</span>
                        </div>
                        <StarRating rating={review.rating} />
                      </div>
                    </div>
                  </Link>
                ))
              ) : (
                <p className="font-orbit text-[12px] text-text/50">No albums rated yet.</p>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col w-full">
          <div className="w-full mb-4">
            <h2 className="font-orbitron font-bold text-[16px] text-text uppercase mb-1">TOP ALBUMS</h2>
            <div className="w-full h-px bg-text/50"></div>
          </div>
          {topAlbums.length > 0 ? (
            <div className="flex flex-wrap gap-4">
              {topAlbums.map((album) => (
                <Link
                  key={album.id}
                  href={`/albums/${album.item_id}`}
                  className="relative w-40 h-40 border border-effect overflow-hidden group"
                >
                  <Image
                    src={album.item_cover || "/hero-image.jpg"}
                    alt={album.item_title}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-brand/85 px-2 py-1 translate-y-full group-hover:translate-y-0 transition-transform">
                    <p className="font-orbitron text-[10px] text-text truncate">{album.item_title}</p>
                    <p className="font-orbit text-[10px] text-effect">★ {album.rating}/5</p>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="font-orbit text-[12px] text-text/50">No rated albums yet.</p>
          )}
        </div>

        <div className="flex flex-col w-full">
          <div className="w-full mb-4">
            <h2 className="font-orbitron font-bold text-[16px] text-text uppercase mb-1">TOP ARTISTS</h2>
            <div className="w-full h-px bg-text/50"></div>
          </div>
          {topArtists.length > 0 ? (
            <div className="flex flex-wrap gap-4">
              {topArtists.map((artist) => (
                <div key={artist.name} className="relative w-40 h-40 border border-effect overflow-hidden group">
                  <Image
                    src={artist.cover}
                    alt={artist.name}
                    fill
                    className="object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-brand/85 p-2 border-t border-effect/30">
                    <p className="font-orbitron font-bold text-[11px] text-text truncate">{artist.name}</p>
                    <p className="font-orbit text-[10px] text-effect">
                      {artist.count} positive {artist.count === 1 ? "rating" : "ratings"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="font-orbit text-[12px] text-text/50">No top artists yet.</p>
          )}
        </div>

        <div className="flex flex-col w-full">
          <div className="w-full mb-4">
            <h2 className="font-orbitron font-bold text-[16px] text-text uppercase mb-1">TOP TRACKS</h2>
            <div className="w-full h-px bg-text/50"></div>
          </div>
          {topTracks.length > 0 ? (
            <div className="flex flex-col gap-2 bg-[#E5F4FA] p-4 text-brand">
              {topTracks.map((track, index) => (
                <Link
                  key={track.id}
                  href={`/songs/${track.item_id}`}
                  className="flex justify-between items-center border-b border-brand/20 pb-2 mb-2 last:border-0 last:mb-0 last:pb-0 hover:bg-effect/10 transition-colors px-1"
                >
                  <p className="font-orbitron text-[12px] truncate pr-4">
                    <span className="font-bold">{index + 1}</span> &nbsp; {track.item_title}{" "}
                    <span className="font-orbit text-[10px]">by {track.item_artist}</span>
                  </p>
                  <div className="flex items-center gap-4 shrink-0">
                    {track.item_album && (
                      <p className="font-orbit text-[10px] hidden sm:block">
                        Album: <span className="font-bold">{track.item_album}</span>
                      </p>
                    )}
                    <span className="font-orbitron font-bold text-[11px] text-mark">★ {track.rating}</span>
                    <div className="relative w-6 h-6 border border-brand/50 shrink-0">
                      <Image src={track.item_cover || "/hero-image.jpg"} alt={track.item_title} fill className="object-cover" />
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="font-orbit text-[12px] text-text/50">No rated tracks yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}