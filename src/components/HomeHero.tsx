"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";

export default function HomeHero() {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  if (user === undefined) {
    return <div className="h-24" />;
  }

  if (user) {
    const username = user.user_metadata?.username || "User";

    return (
      <section className="flex flex-col items-center w-full max-w-266.25 py-6">
        <p className="font-orbit text-text text-[20px] md:text-[22px] text-center leading-relaxed max-w-225">
          Welcome back,{" "}
          <Link href="/profile" className="underline underline-offset-4 hover:text-effect transition-colors">
            {username}
          </Link>
          . Start exploring, add new{" "}
          <Link href="/songs" className="underline underline-offset-4 hover:text-effect transition-colors">
            songs
          </Link>{" "}
          or{" "}
          <Link href="/albums" className="underline underline-offset-4 hover:text-effect transition-colors">
            albums
          </Link>{" "}
          to your profile or check out your{" "}
          <Link href="/network" className="underline underline-offset-4 hover:text-effect transition-colors">
            friends&apos; profiles
          </Link>
          .
        </p>
      </section>
    );
  }

  return (
    <section className="flex flex-col items-center w-full max-w-266.25">
      <div className="relative w-full h-150 rounded-[65px] overflow-hidden mb-8">
        <Image src="/hero-image.jpg" alt="Hero" fill priority className="object-cover" />
        <div className="absolute inset-0 bg-linear-to-t from-brand via-brand/20 to-transparent opacity-90 pointer-events-none" />
      </div>
      <p className="font-orbit text-text text-[22px] md:text-[24px] text-center leading-8.75 max-w-225 mb-8">
        Keep track of your favorite songs, albums and artists and rate them.<br />
        Check out your friends&apos; music taste.
      </p>
      <Link
        href="/register"
        className="flex items-center justify-center w-73.75 h-16.75 bg-mark hover:bg-mark/80 text-white font-orbitron font-bold text-[20px] rounded-[15px] transition-all mb-4"
      >
        GET STARTED
      </Link>
      <p className="font-orbit text-text text-[16px]">
        Join the music lovers community.
      </p>
    </section>
  );
}