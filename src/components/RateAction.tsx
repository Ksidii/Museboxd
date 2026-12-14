"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import ReviewModal, { ReviewItem } from "./ReviewModal";

export default function RateAction({ item }: { item: ReviewItem }) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [existingRating, setExistingRating] = useState<number | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function checkReview() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        if (!cancelled) setChecking(false);
        return;
      }

      const { data } = await supabase
        .from("reviews")
        .select("rating")
        .eq("user_id", user.id)
        .eq("item_id", item.id.toString())
        .eq("item_type", item.type)
        .maybeSingle();

      if (!cancelled) {
        setExistingRating(data ? data.rating : null);
        setChecking(false);
      }
    }

    checkReview();
    return () => {
      cancelled = true;
    };
  }, [item.id, item.type]);

  if (checking) {
    return (
      <div className="h-12 px-8 bg-brand/50 text-text/50 font-orbitron font-bold text-[14px] uppercase rounded-sm border border-effect/20 inline-flex items-center">
        Checking...
      </div>
    );
  }

  if (existingRating !== null) {
    return (
      <div className="flex flex-col select-none">
        <span className="font-orbitron font-bold text-[15px] text-effect uppercase">
          Already rated
        </span>
        <span className="font-orbit font-bold text-[14px] text-text/80 mt-0.5">
          {existingRating}/5
        </span>
      </div>
    );
  }

  return (
    <>
      <button
        onClick={() => setIsModalOpen(true)}
        className="h-12 px-8 bg-brand hover:text-effect text-white font-orbitron font-bold text-[16px] uppercase rounded-sm border border-effect/40 hover:border-effect transition-all duration-200 cursor-pointer hover:scale-[1.02] active:scale-95"
      >
        Rate & Review
      </button>

      <ReviewModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        item={item}
        onReviewSaved={(savedRating) => setExistingRating(savedRating)}
      />
    </>
  );
}