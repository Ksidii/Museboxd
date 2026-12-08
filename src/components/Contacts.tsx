"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { supabase } from "@/lib/supabase";

interface UserSummary {
  id: string;
  username: string;
  avatar_url: string | null;
}

interface ContactsProps {
  userId: string;
  activeTab: "following" | "followers";
}

export default function Contacts({ userId, activeTab }: ContactsProps) {
  const [following, setFollowing] = useState<UserSummary[]>([]);
  const [followers, setFollowers] = useState<UserSummary[]>([]);

  useEffect(() => {
    async function loadConnections() {
      const [followingRes, followersRes] = await Promise.all([
        supabase
          .from("follows")
          .select("following:profiles!follows_following_id_fkey(id, username, avatar_url)")
          .eq("follower_id", userId),
        supabase
          .from("follows")
          .select("follower:profiles!follows_follower_id_fkey(id, username, avatar_url)")
          .eq("following_id", userId),
      ]);

      setFollowing(
        (followingRes.data ?? [])
          .map((row) => (row as unknown as { following: UserSummary }).following)
          .filter(Boolean)
      );
      setFollowers(
        (followersRes.data ?? [])
          .map((row) => (row as unknown as { follower: UserSummary }).follower)
          .filter(Boolean)
      );
    }

    loadConnections();
  }, [userId]);

  const activeList = activeTab === "following" ? following : followers;

  if (activeList.length === 0) {
    return (
      <p className="font-orbit text-[14px] text-text/50">
        {activeTab === "following" ? "You are not following anyone yet." : "No followers yet."}
      </p>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
      {activeList.map((connection) => (
        <Link
          key={connection.id}
          href={`/profile/${connection.username}`}
          className="flex items-center gap-4 p-4 bg-effect/5 border border-effect/30 hover:border-effect transition-colors"
        >
          <div className="relative w-12 h-12 rounded-full overflow-hidden border border-effect shrink-0">
            <Image src={connection.avatar_url || "/avatar.jpg"} alt={connection.username} fill className="object-cover" />
          </div>
          <span className="font-orbitron font-bold text-[15px] text-text truncate">
            {connection.username}
          </span>
        </Link>
      ))}
    </div>
  );
}